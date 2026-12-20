import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import {levelSummaries,publicProfile} from './levels.mjs';
import {community} from './community.mjs';
import {notifyOwner,hub} from '../_shared/moderation.mjs';

const origin = 'https://nigthunter666-max.github.io';
const url = Deno.env.get('SUPABASE_URL')!;
const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
const auth = {persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
const service = createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth});
const storage = service.storage;
const bucket = 'udtl-community-v1';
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
  async latest(path:string){
    await ensureBucket();
    const {data,error}=await objects.list(path,{sortBy:{column:'name',order:'desc'},limit:1});
    if(error)throw error;
    if(!data.length)return null;
    const file=await objects.download(path+'/'+data[0].name,{},{cache:'no-store'});
    if(file.error)throw file.error;
    const value=JSON.parse(await file.data.text());
    if(!Number.isSafeInteger(value.version))throw Error('version');
    return value;
  },
  async insert(path:string,state:{version?:number}){
    const version=(state.version||0)+1;
    const filename=(n:number)=>path+'/'+String(n).padStart(12,'0')+'.json';
    // Immutable numbered writes act as compare-and-swap between devices.
    const {error}=await objects.upload(filename(version),JSON.stringify({...state,version}),
      {contentType:'application/json',cacheControl:'0',upsert:false});
    if(error){
      if(error.status===409||['409','Duplicate','ResourceAlreadyExists'].includes(String(error.statusCode)))return false;
      throw error
    }
    // Only prune older snapshots created by this function, never the current two.
    if(version>2)await objects.remove([filename(version-2)]).catch(()=>{});
    return true
  }
};
// The private ranking query needs the same approved redirects as the profile.
// Mirror only catalogue labels, never requests, owner information or review data.
let mirrored=0;
async function decisions(){
  const bucket=storage.from('udtl-drink-duplicates-v1');
  const latest=await bucket.list('decisions',{sortBy:{column:'name',order:'desc'},limit:1});
  if(latest.error){if(missing(latest.error))return {};throw Error('decisions')}
  if(!latest.data.length)return {};
  const name=latest.data[0].name;
  const file=await bucket.download('decisions/'+name,{},{cache:'no-store'});
  if(file.error)throw Error('decisions');
  const {version,links}=JSON.parse(await file.data.text());
  if(!links||typeof links!=='object'||Array.isArray(links))throw Error('decisions');
  if(Number.isSafeInteger(version)&&version>mirrored&&name===String(version).padStart(12,'0')+'.json'){
    const safe=Object.fromEntries(Object.entries(links as Record<string,{cat:string,name:string}>)
      .map(([k,v])=>[k,{cat:v.cat,name:v.name}]));
    // An unavailable mirror must never prevent access to a profile.
    try{
      const result=await service.rpc('udtl_catalogue_rules1105',{revision:version,links:safe});
      if(!result.error)mirrored=Math.max(mirrored,version)
    }catch{/* retry on next read */}
  }
  return links;
}
// Prime the private cache once on worker start. No external input is used.
const runtime=(globalThis as typeof globalThis & {EdgeRuntime?:{waitUntil:(job:Promise<unknown>)=>void}}).EdgeRuntime;
runtime?.waitUntil(decisions().catch(()=>{}));

Deno.serve(async req=>{
  if(req.headers.get('origin')!==origin)return response(403,{error:'origin'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return response(405,{error:'method'});
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return response(401,{error:'auth'});
  if(!req.headers.get('content-type')?.startsWith('application/json')||
    Number(req.headers.get('content-length'))>180000)return response(400,{error:'request'});
  try{
    const client=createClient(url,anon,{auth,global:{headers:{Authorization:'Bearer '+token}}});
    const {data,error}=await client.auth.getUser(token);
    if(error||!data.user)return response(401,{error:'auth'});
    const input=await req.json().catch(()=>null);
    if(input?.op==='levels'){
      const summaries=await levelSummaries(input.targets,async(targets:string[])=>{
        const result=await service.rpc('udtl_level_inputs186',{actor:data.user.id,targets});
        if(result.error)throw Error('levels');
        return result.data;
      },decisions);
      return response(200,summaries);
    }
    const catalog=async()=>{
      const snapshot=await client.rpc('udtl_tiers21',{op:'get',args:{}});
      if(snapshot.error||!Array.isArray(snapshot.data?.entries20))throw Error('catalogue');
      return snapshot.data;
    };
    const social=async(op:string,target:string|null=null)=>{
      const result=await client.rpc('udtl_social35',{op,target,token:null});
      if(result.error||!result.data)throw Error('directory');
      return result.data;
    };
    const actor=data.user.id;
    if(input?.op==='profile'){
      const {target}=input;
      if(typeof target!=='string'||!/^[1-9][0-9]{8}$/.test(target))return response(200,{error:'bad_id'});
      // Keep the caller's own directory checks, exact ID lookup and quota.
      const card=await social('view',target);
      if(card.error)return response(200,{error:card.error});
      if(card.id!==target)return response(200,{error:'unknown'});
      if(card.status==='friend')return response(200,card);
      if(!['none','incoming','outgoing'].includes(card.status))return response(200,{error:'unknown'});
      const style=async()=>{
        const file=await storage.from('udtl-profile-style-v1').download('profiles/'+target+'.json',{},{cache:'no-store'});
        return file.data?JSON.parse(await file.data.text()):null;
      };
      const [result,links,look]=await Promise.all([
        service.rpc('udtl_profile_inputs1103',{actor,target}),decisions(),style().catch(()=>null)
      ]);
      if(result.error)throw Error('profile');
      return response(200,publicProfile(card,result.data,links,look));
    }
    const authorId=async(photo:string,reply:number|null)=>{
      if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(photo))return null;
      const result=await service.rpc('udtl_profile_author1103',{actor,photo,reply});
      if(result.error)throw Error('author');
      return result.data;
    };
    if(input?.op==='reopen'&&!(await hub(service,actor,'role')).owner)return response(200,{error:'forbidden'});
    const result=await community(input,{actor,store,catalog,social,authorId});
    if(input?.op==='suggest'&&result.requests?.[0]?.id&&!result.error)
      {
       const ticket=result.requests[0].id;
       await hub(service,actor,'track',{kind:'category',ticket});
       await notifyOwner(service,'category',ticket)
      }
    if(result.decision){
     await hub(service,actor,'audit',{kind:'category',...result.decision});
     delete result.decision
    }
    return response(200,result)
  }catch{return response(503,{error:'offline'})}
});
