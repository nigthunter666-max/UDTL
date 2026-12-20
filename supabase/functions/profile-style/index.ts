import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import {byLevel,validStyle,canWear,receipts,isExtra,isGame,isFounder,metricsFor,wardrobe} from './styles.mjs';

const origin = 'https://nigthunter666-max.github.io';
const url = Deno.env.get('SUPABASE_URL')!;
const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
const auth = {persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
const service = createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth});
const storage = service.storage;
const bucket = 'udtl-profile-style-v1';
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

async function read(path:string){
  const {data,error}=await objects.download(path,{},{cache:'no-store'});
  if(error){if(missing(error))return null;throw error}
  const look=JSON.parse(await data.text());
  if(!validStyle(look))throw Error('style');
  return byLevel(look);
}
async function currentLinks(){
  const decisions=storage.from('udtl-drink-duplicates-v1');
  const {data,error}=await decisions.list('decisions',{sortBy:{column:'name',order:'desc'},limit:1});
  if(error){if(missing(error))return {};throw error}
  if(!data.length)return {};
  const latest=await decisions.download('decisions/'+data[0].name,{},{cache:'no-store'});
  if(latest.error)throw latest.error;
  const snapshot=JSON.parse(await latest.data.text());
  if(!snapshot?.links)throw Error('snapshot');
  return snapshot.links;
}
Deno.serve(async req=>{
  if(req.headers.get('origin')!==origin)return response(403,{error:'origin'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return response(405,{error:'method'});
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return response(401,{error:'auth'});
  if(!req.headers.get('content-type')?.startsWith('application/json')||
    Number(req.headers.get('content-length'))>2048)return response(400,{error:'request'});
  try {
    const client=createClient(url,anon,{auth,global:{headers:{Authorization:'Bearer '+token}}});
    const session=await client.auth.getUser(token);
    if(!session.data.user||session.error)return response(401,{error:'auth'});
    const input=await req.json().catch(()=>null);
    const op=input?.op,target=input?.target;
    if(!['get','save','collect','wardrobe'].includes(op)||target!==undefined&&
       (op!=='get'||typeof target!=='string'||!/^[1-9][0-9]{8}$/.test(target))||
       op==='save'&&!validStyle(input.style))return response(400,{error:'invalid'});

    // The existing RPC is the only source of account codes and friendships.
    // On older installations without that RPC, owner-only settings use the Auth UUID.
    const directory=(op:string)=>client.rpc('udtl_social35',{op,target:null,token:null});
    let list=await directory('list');
    if(list.data?.error==='sync_required')list=await directory('sync');
    const privateKey='private/'+session.data.user.id+'.json';
    const own=list.data?.id;
    let path=privateKey;
    if(list.error?.code!=='PGRST202'){
      if(list.error||!own||!/^[1-9][0-9]{8}$/.test(own))throw Error('directory');
      path='profiles/'+own+'.json';
    }
    if(target!==undefined){
      if(!list.data?.items?.some((item:{status:string,id:string})=>item.status==='friend'&&item.id===target))
        return response(403,{error:'forbidden'});
      path='profiles/'+target+'.json';
    }
    if(op==='get'){
      const style=await read(path);
      if(!style&&target===undefined&&path!==privateKey)return response(200,{style:await read(privateKey)});
      return response(200,{style});
    }
    const issue=op==='collect',fitting=op==='wardrobe';
    const metrics=op==='save'?metricsFor(input.style):[];
    if(issue||fitting||metrics.length||input.style.badges.length||input.style.pick){
      const needsRecords=fitting||metrics.some((k:string)=>['bestRun','weeks','photos'].includes(k));
      const [snapshot,links,records,passport,games,role,ledger]=await Promise.all([
        client.rpc('udtl_tiers21',{op:'get',args:{}}),currentLinks(),
        issue||needsRecords||input.style.badges.some(isExtra)?client.rpc('udtl_records98'):null,
        issue||!fitting&&input.style.badges.some(isFounder)?client.rpc('udtl_compass100',{op:'brief',payload:{}}):null,
        issue||!fitting&&input.style.badges.some(isGame)?client.rpc('udtl_play99',{op:'list',payload:{}}):null,
        fitting||metrics.includes('owner')?service.rpc('udtl_hub94',{actor:session.data.user.id,action:'role',args:{}}):null,
        fitting||metrics.includes('monster')?client.rpc('udtl_collector110',{op:'read',payload:{}}):null
      ]);
      if(role?.error||role?.data?.error||ledger?.error||ledger?.data?.error||records?.data?.error)throw Error('offline');
      if(passport?.error||games?.error||passport?.data?.error||games?.data?.error||records?.error||snapshot.error||!Array.isArray(snapshot.data?.entries20))throw Error('catalogue');
      const proof={
        serial:passport?.data?.serial,earned:games?.data?.earned,league:games?.data?.league,
        owner:role?.data?.owner===true,receipts:ledger?.data?.owned??[]
      };
      if(fitting)return response(200,{items:wardrobe(snapshot.data.entries20,links,records?.data??{},proof)});
      if(issue){
        if(!records?.data||records.data.error||!games?.data?.earned||!games.data.league||!passport?.data)throw Error('offline');
        const badges=receipts(snapshot.data.entries20,links,records.data,proof);
        const issued=await service.rpc('udtl_issue110',{actor:session.data.user.id,badges});
        if(issued.error)throw Error('ledger');
        const status=await client.rpc('udtl_collector110',{op:'read',payload:{}});
        if(status.error||!status.data?.owned)throw Error('ledger');
        return response(200,{...status.data,fresh:issued.data});
      }
      const eligible=(receipts:string[])=>canWear(input.style,snapshot.data.entries20,links,records?.data??{},Date.now(),{...proof,receipts});
      if(!eligible(proof.receipts)){
        const past=!ledger&&input.style.badges.some((s:string)=>s.startsWith('brand:'))?
          await client.rpc('udtl_collector110',{op:'read',payload:{}}):null;
        if(!past?.data?.owned||!eligible(past.data.owned))return response(200,{error:'locked'});
      }
    }
    const style=byLevel(input.style);
    await ensureBucket();
    const {error}=await objects.upload(path,JSON.stringify(style),{
      contentType:'application/json',cacheControl:'0',upsert:true
    });
    if(error)throw error;
    return response(200,{style});
  } catch {
    return response(503,{error:'unavailable'});
  }
});
