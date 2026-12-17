import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import jpeg from 'npm:jpeg-js@0.4.4';
import {seededProduct,resolveCode,trackMisses,catalogueRevision} from './registry.mjs';

const origin = 'https://nigthunter666-max.github.io';
const url = Deno.env.get('SUPABASE_URL')!;
const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
const auth = {persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
const service = createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth});
const storage = service.storage;
const misses=trackMisses(async(op:string,args:object)=>{
  const {data,error}=await service.rpc('udtl_barcode_misses',{op,args});
  if(error)throw Error('misses');
  return data
});
declare const EdgeRuntime:{waitUntil:(task:Promise<unknown>)=>void};
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Cache-Control':'no-store', 'Vary':'Origin'
};
const response = (status:number,data:object)=>Response.json(data,{headers,status});
function missing(error:{message:string,status?:number,statusCode?:string|number}) {
  return ['NoSuchKey','NoSuchBucket','404'].includes(String(error.statusCode)) || error.status===404 || /^(?:Bucket |Object |The resource was )?not found\.?$/i.test(error.message);
}
function privateFiles(bucket:string,fileSizeLimit:number){
  const objects=storage.from(bucket);
  let ready=false;
  async function ensureBucket(){
    if(ready)return;
    const {data,error}=await storage.getBucket(bucket);
    if(error&&!missing(error))throw error;
    if(!data){
      await storage.createBucket(bucket,{public:false,fileSizeLimit,allowedMimeTypes:['application/json']});
      const result=await storage.getBucket(bucket);
      if(!result.data||result.data.public)throw Error('storage');
    }else if(data.public)throw Error('storage');
    ready=true
  }
  async function read(path:string){
    const {data,error}=await objects.download(path,{}, {cache:'no-store'});
    if(error){if(missing(error))return null;throw error}
    return JSON.parse(await data.text())
  }
  return {
    read,
    async insert(path:string,value:object){
      await ensureBucket();
      const {error}=await objects.upload(path,JSON.stringify(value),{
        contentType:'application/json',cacheControl:'0',upsert:false
      });
      if(!error)return value;
      const winner=await read(path);
      if(!winner)throw error;
      return winner
    },
    async pending(){
      await ensureBucket();
      const {data,error}=await objects.list('pending',{limit:5,sortBy:{column:'created_at',order:'asc'}});
      if(error)throw error;
      return data.map(file=>file.name)
    },
    async remove(path:string){
      const {error}=await objects.remove([path]);
      if(error)throw error
    }
  }
}
const store={...privateFiles('udtl-drink-codes-v1',2048),files:privateFiles('udtl-catalogue-v1',160000)};

Deno.serve(async req=>{
  if(req.headers.get('origin')!==origin)return response(403,{error:'origin'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'X-UDTL-Catalogue':catalogueRevision}});
  if(req.method!=='POST')return response(405,{error:'method'});
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return response(401,{error:'auth'});
  if(!req.headers.get('content-type')?.startsWith('application/json')||
    Number(req.headers.get('content-length'))>160000)return response(400,{error:'request'});
  try {
    const client=createClient(url,anon,{auth,global:{headers:{Authorization:'Bearer '+token}}});
    const session=await client.auth.getUser(token);
    if(!session.data.user||session.error)return response(401,{error:'auth'});
    const reader=req.body?.getReader();
    if(!reader)return response(400,{error:'request'});
    const bytes=new Uint8Array(160000);
    let used=0;
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      if(used+value.length>bytes.length){await reader.cancel();return response(413,{error:'request'})}
      bytes.set(value,used);used+=value.length
    }
    let input;
    try{input=JSON.parse(new TextDecoder().decode(bytes.subarray(0,used)))}catch{return response(400,{error:'request'})}
    const actor=session.data.user.id;
    async function isModerator(){
      // Always use the caller's JWT, never the Storage service key.
      const {data,error}=await client.rpc('udtl_tiers21',{op:'get',args:{}});
      if(error)throw error;
      return data?.mod===true
    }
    if(input?.op==='cover_queue'||input?.op==='approve_cover'||input?.op==='reject_cover'){
      if(!await isModerator())return response(200,{error:'forbidden'});
      const decision=input.op==='cover_queue'?'queue':input.op==='approve_cover'?'approve':'reject';
      const id=decision==='queue'?null:input.id;
      if(decision!=='queue'&&(typeof id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)))
        return response(400,{error:'request'});
      const {data,error}=await service.rpc('udtl_review_cover',{reviewer:actor,decision,request_id:id});
      if(error)throw error;
      if(decision==='queue'&&!data.error){
        for(const row of data.items){
          const drink=await seededProduct(row.code);
          row.name=drink?.name;row.cat=drink?.cat
        }
      }
      return response(200,data)
    }
    if(input?.op==='submit_cover'||input?.op==='contribute'){
      const {code,photo}=input;
      if(typeof code!=='string'||!/^\d{14}$/.test(code)||!(await seededProduct(code))?.art)
        return response(400,{error:'ineligible'});
      let clean;
      try{
        if(typeof photo!=='string'||!photo.startsWith('/9j/')||photo.length>145000)throw Error();
        const raw=atob(photo);
        if(raw.includes('UDTL-ART:')||raw.includes('UDTL59:'))throw Error();
        const decoded=jpeg.decode(Uint8Array.from(raw,c=>c.charCodeAt(0)),{
          useTArray:true,maxResolutionInMP:1,maxMemoryUsageInMB:48,tolerantDecoding:false
        });
        if(Math.min(decoded.width,decoded.height)<96||Math.max(decoded.width,decoded.height)>640)throw Error();
        const bytes=jpeg.encode(decoded,75).data;
        let binary='';
        for(const byte of bytes)binary+=String.fromCharCode(byte);
        clean=btoa(binary);
        if(clean.length>145000)throw Error()
      }catch{return response(400,{error:'photo'})}
      const {data,error}=await service.rpc('udtl_submit_cover',{actor,gtin:code,photo:clean});
      if(error)throw error;
      return response(200,data)
    }
    // Deployments may overlap the migration. Queue outages must leave scans usable.
    const defer=typeof EdgeRuntime!=='undefined'?(task:Promise<unknown>)=>EdgeRuntime.waitUntil(task):undefined;
    if(defer&&input?.op==='lookup')defer(misses.recheck().catch(()=>{}));
    const result=await resolveCode(input,store,{misses,defer,actor,isModerator});
    return response(200,result);
  } catch {
    return response(503,{error:'unavailable'});
  }
});
