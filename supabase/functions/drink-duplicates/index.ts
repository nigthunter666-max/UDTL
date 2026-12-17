import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import {reports} from './reports.mjs';
import {notifyOwner,hub} from '../_shared/moderation.mjs';

const origin = 'https://nigthunter666-max.github.io';
const url = Deno.env.get('SUPABASE_URL')!;
const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
const auth = {persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
const service = createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth});
const storage = service.storage;
const bucket = 'udtl-drink-duplicates-v1';
const objects = storage.from(bucket);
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
let ready=false;
async function ensureBucket() {
  if(ready)return;
  const {data,error}=await storage.getBucket(bucket);
  if(error&&!missing(error))throw error;
  if(!data){
    await storage.createBucket(bucket,{public:false,fileSizeLimit:5242880,allowedMimeTypes:['application/json']});
    const result=await storage.getBucket(bucket);
    if(!result.data||result.data.public)throw Error('storage');
  } else if(data.public)throw Error('storage');
  ready=true;
}

const store={
  async approvedCategory(name:string){
    const registry=storage.from('udtl-community-v1');
    const {data,error}=await registry.list('categories',{sortBy:{column:'name',order:'desc'},limit:1});
    if(error||!data.length)return false;
    const file=await registry.download('categories/'+data[0].name,{},{cache:'no-store'});
    if(file.error)return false;
    const {requests}=JSON.parse(await file.data.text());
    return requests.some((r:{status:string,name:string})=>r.status==='approved'&&r.name===name)
  },
  async read(path:string){
    const {data,error}=await objects.download(path,{},{cache:'no-store'});
    if(error){if(missing(error))return null;throw error}
    return JSON.parse(await data.text());
  },
  async insert(path:string,value:object){
    await ensureBucket();
    const {error}=await objects.upload(path,JSON.stringify(value),{
      contentType:'application/json',cacheControl:'0',upsert:false
    });
    if(!error)return true;
    if(error.status===409||['409','Duplicate','ResourceAlreadyExists','KeyAlreadyExists'].includes(String(error.statusCode)))return false;
    throw error
  },
  async latest(){
    const {data,error}=await objects.list('decisions',{sortBy:{column:'name',order:'desc'},limit:1});
    if(error){if(missing(error))return null;throw error}
    if(!data.length)return null;
    const value=await store.read('decisions/'+data[0].name);
    if(!value?.version)throw Error('version');
    return value
  },
  async *batches(){
    for(let offset=0;;offset+=100){
      const {data,error}=await objects.list('reports',{offset,limit:100,sortBy:{column:'created_at',order:'asc'}});
      if(error){if(missing(error))return;throw error}
      yield data.map(row=>row.name.replace(/\.json$/,''));
      if(data.length<100)return
    }
  },
  async reserve(folder:string,id:string){
    await ensureBucket();
    const {data,error}=await objects.list(folder,{limit:12});
    if(error)throw error;
    for(let n=data.length;n<12;n++){
      if(await store.insert(folder+'/'+n+'.json',{id}))return true;
      if((await store.read(folder+'/'+n+'.json'))?.id===id)return true
    }
    return false
  }
};
Deno.serve(async req=>{
  if(req.headers.get('origin')!==origin)return response(403,{error:'origin'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return response(405,{error:'method'});
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return response(401,{error:'auth'});
  if(!req.headers.get('content-type')?.startsWith('application/json')||
    Number(req.headers.get('content-length'))>4096)return response(400,{error:'request'});
  try {
    const client=createClient(url,anon,{auth,global:{headers:{Authorization:'Bearer '+token}}});
    const session=await client.auth.getUser(token);
    if(!session.data.user||session.error)return response(401,{error:'auth'});
    const input=await req.json().catch(()=>null);
    const actor=session.data.user.id;
    const result=await reports(input,{...store,isOwner:async()=>(await hub(service,actor,'role')).owner},actor,async()=>{
      // Use the caller's own session for catalogue operations, never a service role.
      // The optional XP wrapper supplies a server-recorded creation flag for
      // some older shared posts. The legacy catalogue cannot infer that flag.
      if(input?.op==='pin'||input?.op==='correct'){
        const snapshot=await client.rpc('udtl_xp57',{op:'get',args:{},catalog_photo:false});
        if(!snapshot.error)return snapshot.data;
        if(snapshot.error.code!=='PGRST202')throw snapshot.error;
      }
      const {data,error}=await client.rpc('udtl_tiers21',{op:'get',args:{}});
      if(error||!Array.isArray(data?.entries20))throw Error('catalog');
      return data;
    });
    if(input?.op==='report'&&result.status==='sent')await notifyOwner(service,'duplicate',crypto.randomUUID());
    if(result.issue){
     const answer=await hub(service,actor,'report',result.issue);
     return response(200,answer)
    }
    if(['edited','merged','rejected','reopened'].includes(result.status)){
     const name=result.title||(await store.latest())?.restore?.name;
     await hub(service,actor,'audit',{kind:['merge','reject'].includes(input.op)?'duplicate':'card',name,outcome:result.status,version:result.version})
    }
    return response(200,result);
  } catch {
    return response(503,{error:'unavailable'});
  }
});
