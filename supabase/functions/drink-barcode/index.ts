import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import jpeg from 'npm:jpeg-js@0.4.4';
import {seededProduct,missingPage,resolveCode,trackMisses,catalogueRevision} from './registry.mjs';
import {notifyOwner,hub,activityAction} from '../_shared/moderation.mjs';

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
    async countPending(){
      await ensureBucket();
      let total=0;
      for(let offset=0;;offset+=100){
        const {data,error}=await objects.list('pending',{limit:100,offset,sortBy:{column:'name',order:'asc'}});
        if(error)throw error;
        total+=data.filter(file=>/^\d{14}\.json$/.test(file.name)).length;
        if(data.length<100)return total
      }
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
      if(data?.mod!==true)return false;
      if(['queue','approve','reject'].includes(input?.op))return (await hub(service,actor,'role',{})).owner===true;
      return true
    }
    const uuid=(id:unknown)=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
    const activity=(op:string,args:object)=>hub(service,actor,op,args);
    const reviews=async(action:string,args:object)=>{
      const {data,error}=await service.rpc('udtl_product_review',{actor,action,args});
      if(error||!data)throw Error('product_review');
      return data
    };
    if(input?.op==='missing_photos'){
      return response(200,await missingPage(input.cursor??0,async(codes:string[])=>(await activity('missing',{codes})).codes,input.term))
    }
    if(['feed','settings','history','undo','issues','resolve_issue'].includes(input?.op)){
      const args=activityAction(input);
      if(!args)return response(400,{error:'request'});
      const data=await activity(input.op==='resolve_issue'?'audit':input.op,args);
      if(input.op==='history'||input.op==='feed')for(const row of data.items||[]){
        if(row.kind==='photo'&&row.code)row.name=(await seededProduct(row.code))?.name||row.code
      }
      return response(200,data)
    }
    if(input?.op==='moderation_counts'){
      if(!await isModerator())return response(200,{error:'forbidden'});
      const [products,photos]=await Promise.all([
        store.files.countPending().catch(()=>null),service.rpc('udtl_photo_count',{reviewer:actor})
      ]);
      const issues=photos.data==null?null:await activity('issues',{});
      return response(200,{products,issues:issues?.count,photos:photos.error?null:photos.data})
    }
    if(input?.op==='photo_notices'){
      const ids=input.seen??[];
      if(!Array.isArray(ids)||ids.length>30||!ids.every(uuid))return response(400,{error:'request'});
      const {data,error}=await client.rpc('udtl_photo_events',{seen_ids:ids});
      if(error)throw error;
      for(const row of data.items)row.name=(await seededProduct(row.code))?.name;
      return response(200,data)
    }
    if(input?.op==='published_covers'){
      if(!await isModerator())return response(200,{error:'forbidden'});
      const after=input.after??'';
      if(typeof after!=='string'||(after&&!/^\d{14}$/.test(after)))return response(400,{error:'request'});
      const {data,error}=await service.rpc('udtl_published_covers',{reviewer:actor,after_code:after});
      if(error)throw error;
      if(data.error)return response(200,data);
      const items=data.items.slice(0,6);
      for(const row of items)row.name=(await seededProduct(row.code))?.name;
      return response(200,{items,more:data.items.length>items.length})
    }
    if(input?.op==='cover_queue'||input?.op==='approve_cover'||input?.op==='reject_cover'){
      if(!await isModerator())return response(200,{error:'forbidden'});
      const decision=input.op==='cover_queue'?'queue':input.op==='approve_cover'?'approve':'reject';
      const id=decision==='queue'?null:input.id;
      if(decision!=='queue'&&!uuid(id))
        return response(400,{error:'request'});
      const args={reviewer:actor,decision,request_id:id};
      const {data,error}=decision==='queue'&&uuid(input.ticket)?
        {data:await activity('requested_photo',{ticket:input.ticket}),error:null}:
        decision==='queue'?await service.rpc('udtl_review_cover',args):
        await service.rpc('udtl_decide_cover',{...args,reason:decision==='reject'?input.reason??'other':null});
      if(error)throw error;
      if(decision==='queue'&&!data.error){
        for(const row of data.items){
          const drink=await seededProduct(row.code);
          row.name=drink?.name;row.cat=drink?.cat
        }
      }
      return response(200,data)
    }
    if(input?.op==='submit_cover'||input?.op==='contribute'||input?.op==='replace_cover'){
      const {code,photo}=input;
      const replacing=input.op==='replace_cover';
      if(replacing&&!await isModerator())return response(200,{error:'forbidden'});
      if(replacing&&(typeof input.revision!=='string'||!/^[a-f0-9]{64}$/.test(input.revision)))
        return response(400,{error:'request'});
      if(typeof code!=='string'||!/^\d{14}$/.test(code)||!(await seededProduct(code))?.art)
        return response(400,{error:'ineligible'});
      let clean;
      try{
        if(typeof photo!=='string'||!photo.startsWith('/9j/')||photo.length>145000)throw Error();
        const raw=atob(photo);
        if(raw.includes('UDTL-ART:')||raw.includes('UDTL-TMP:')||raw.includes('UDTL59:'))throw Error();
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
      const args={actor,gtin:code,photo:clean};
      const {data,error}=replacing?await service.rpc('udtl_replace_cover',{...args,expected:input.revision})
        :await service.rpc('udtl_submit_cover',args);
      if(error)throw error;
      if(data?.status==='replaced')await activity('audit',{kind:'photo',code,outcome:'replaced'});
      if(data?.status==='published'){
        const digest=await crypto.subtle.digest('SHA-256',Uint8Array.from(atob(clean),c=>c.charCodeAt(0)));
        data.revision=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
      }
      return response(200,data)
    }
    // Deployments may overlap the migration. Queue outages must leave scans usable.
    const defer=typeof EdgeRuntime!=='undefined'?(task:Promise<unknown>)=>EdgeRuntime.waitUntil(task):undefined;
    if(defer&&input?.op==='lookup')defer(misses.recheck().catch(()=>{}));
    // Validate untrusted CDN bytes before pinning them for every user.
    const validatePhoto=(image:string)=>{
      try{
        const raw=atob(image);
        if(/UDTL-(ART|TMP):|UDTL59:/.test(raw))return false;
        jpeg.decode(Uint8Array.from(raw,c=>c.charCodeAt(0)),{
          useTArray:true,maxResolutionInMP:1,maxMemoryUsageInMB:48,tolerantDecoding:false
        });
        return true
      }catch{return false}
    };
    const notify=(ticket:string)=>notifyOwner(service,'product',ticket);
    const result=await resolveCode(input,store,{misses,defer,actor,isModerator,activity,validatePhoto,reviews,notify});
    return response(200,result);
  } catch {
    return response(503,{error:'unavailable'});
  }
});
