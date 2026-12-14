import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import {resolveCode} from './registry.mjs';

const origin = 'https://nigthunter666-max.github.io';
const url = Deno.env.get('SUPABASE_URL')!;
const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
const auth = {persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
const storage = createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth}).storage;
const bucket = 'udtl-drink-codes-v1';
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
    await storage.createBucket(bucket,{public:false,fileSizeLimit:2048,allowedMimeTypes:['application/json']});
    const result=await storage.getBucket(bucket);
    if(!result.data||result.data.public)throw Error('storage');
  } else if(data.public)throw Error('storage');
  ready=true;
}
const store = {
  async read(path:string) {
    const {data,error}=await objects.download(path,{}, {cache:'no-store'});
    if(error){if(missing(error))return null;throw error}
    return JSON.parse(await data.text());
  },
  async insert(path:string,value:object) {
    await ensureBucket();
    const {error}=await objects.upload(path,JSON.stringify(value),{
      contentType:'application/json',cacheControl:'0',upsert:false
    });
    if(!error)return value;
    const winner=await store.read(path);
    if(!winner)throw error;
    return winner;
  }
};

Deno.serve(async req=>{
  if(req.headers.get('origin')!==origin)return response(403,{error:'origin'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return response(405,{error:'method'});
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return response(401,{error:'auth'});
  if(!req.headers.get('content-type')?.startsWith('application/json')||
    Number(req.headers.get('content-length'))>1024)return response(400,{error:'request'});
  try {
    const client=createClient(url,anon,{auth,global:{headers:{Authorization:'Bearer '+token}}});
    const session=await client.auth.getUser(token);
    if(!session.data.user||session.error)return response(401,{error:'auth'});
    const input=await req.json().catch(()=>null);
    const result=await resolveCode(input,store,async()=>{
      // Use the caller's own session for catalogue operations, never a service role.
      const {data,error}=await client.rpc('udtl_tiers21',{op:'get',args:{}});
      if(error||!Array.isArray(data?.entries20))throw Error('catalog');
      return data.entries20;
    });
    return response(200,result);
  } catch {
    return response(503,{error:'unavailable'});
  }
});
