// Disposable CLI injection only. Real publisher performs auth.getUser before connecting.
import {publisher74} from '../publish-rating/core.ts';
import {sealBoundary,fingerprint74} from './bridge74.mjs';
import {createClient} from 'npm:@supabase/supabase-js@2.120.0';

const origin='https://nigthunter666-max.github.io';
const base=Deno.env.get('SUPABASE_URL');
if(base!=='http://kong:8000')throw Error('local CLI only');
const admin=createClient(base,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
 {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const requireOk=(ok:unknown)=>{if(!ok)throw Error('hold')};
const digest=async(bytes:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
 v=>v.toString(16).padStart(2,'0')).join('');
const headers={origin,'access-control-request-method':'POST','access-control-request-headers':'authorization,apikey,content-type'};
// In-worker self-test independent of Kong's own OPTIONS handling.
async function cors(){
 const handler=sealBoundary(publisher74());
 for(const [method,from,body,status] of [
   ['OPTIONS',origin,null,204],['OPTIONS','https://invalid.example',null,403],
   ['POST','https://invalid.example','{}',403],['POST',origin,'{}',426],
   ['POST',origin,'{',400],['POST',origin,' '.repeat(16385),413]
 ] as const){
   const r=await handler(new Request('http://kong:8000/local',{method,headers:{...headers,origin:from,'content-type':'application/json'},body}));
   requireOk(r.status===status && r.headers.get('access-control-allow-origin')===(from===origin?origin:null));
   if(status===204)requireOk(['authorization','apikey','content-type'].every(v=>
     r.headers.get('access-control-allow-headers')?.toLowerCase().split(/,\s*/).includes(v))&&
     r.headers.get('access-control-allow-methods')?.includes('POST'));
 }
}
const ready=cors();
Deno.serve(async req=>{
 try{
  await ready;
  const seal=new URL(req.url).pathname.endsWith('/seal');
  const copy=seal?req:req.clone();
  const recovery:{clean?:()=>Promise<void>}={};
  async function connect(actor:string,client:any){
   // Only entered after getUser(token). Reject a session from a different subject.
   const part=copy.headers.get('authorization')!.split('.')[1].replaceAll('-','+').replaceAll('_','/');
   const jwt=JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,'=')));
   requireOk(jwt.sub===actor&&jwt.role==='authenticated'&&jwt.session_id&&Number.isSafeInteger(jwt.exp));
   let photo:string|null=null,capability:string|null=null,attempt=false;
   if(copy.headers.get('content-type')?.startsWith('multipart/form-data')){
     requireOk(!seal);
     const form=await copy.formData();
     const file=form.get('photo') as Blob;
     attempt=JSON.parse(String(form.get('entry'))).op==='put';
     photo=await digest(new Uint8Array(await file.arrayBuffer()));
   }
   async function sql(action:string,c?:any,obj:string|null=null){
    if(c){
      requireOk(c.actor===actor&&c.epoch===session.epoch);
      const x=c.change;
      const textFp=await fingerprint74(actor,x);
      requireOk(photo!==null||textFp===c.fingerprint);
      if(seal)requireOk(x.body.trim()!==x.body&&photo===null);
      else if(action!=='receipt')requireOk(x.body.trim()===x.body);
    }
    const {data,error}=await admin.rpc('fixture_gate74',{u:actor,s:jwt.session_id,expiry:jwt.exp,
      action,capability,x:c?.change??null,fp:c?.fingerprint??null,photo,obj});
    requireOk(!error);
    return data
   }
   const session=await sql('auth');
   requireOk(session.actor===actor);
   capability=session.capability;
   const storage=client.storage.from('seal74');
   const name=(c:any)=>actor+'/'+c.change.request+'/'+c.fingerprint+'.jpg';
   async function clean(c:any){
     const prior=await sql('receipt',c);
     requireOk(prior?.terminal==='stale_map'&&prior.fingerprint===c.fingerprint);
     // SQL RLS permits only the original terminal lease. No delete on unknown outcome.
     const dir=actor+'/'+c.change.request;
     const present=async()=>{
       const found=await storage.list(dir,{limit:2});
       requireOk(!found.error);
       return found.data.some((f:any)=>f.name===c.fingerprint+'.jpg')
     };
     if(await present()){
       const r=await storage.remove([name(c)]);
       requireOk(!r.error&&!await present())
     }
     const checked=await sql('auth');
     requireOk(checked.epoch===session.epoch&&checked.capability===capability)
   }
   return {subject:actor,epoch:session.epoch,capability:session.capability,until:jwt.exp*1000,
    ready:{direct:true,membership:true,family:true,moderation:true,receipt:true,storage:true},
    reauthorize:async()=>{
      const a=await sql('auth');
      return a.actor===actor&&a.epoch===session.epoch&&a.capability===capability
    },
    receipt:async(c:any)=>{
      const prior=await sql('receipt',c);
      if(attempt&&prior?.terminal==='stale_map'&&prior.fingerprint===c.fingerprint)
        recovery.clean=()=>clean(c);
      return prior
    },
    cancel:(c:any)=>sql(seal?'seal':'cancel',c),
    prepare:async(c:any,bytes:Uint8Array|null)=>{
      requireOk(!seal&&bytes&&await digest(bytes)===photo);
      const reserved=await sql('reserve',c);
      requireOk(reserved?.reserved===true);
      const key=name(c);
      const put=await storage.upload(key,bytes,{contentType:'image/jpeg',upsert:false});
      if(put.error)requireOk(String(put.error.statusCode)==='409'||put.error.error==='Duplicate');
      const file=await storage.download(key);
      requireOk(!file.error&&await digest(new Uint8Array(await file.data.arrayBuffer()))===photo);
      const info=await storage.info(key);
      requireOk(!info.error&&info.data?.id);
      return {lease:info.data.id,created:true}
    },
    commit:(c:any,stage:any)=>sql('finish',c,stage.lease),
    reconcile:(c:any)=>clean(c)
   }
  }
  const handle=publisher74(connect);
  if(seal)return await sealBoundary(handle)(req);
  if(req.headers.get('origin')!==origin)return new Response(null,{status:403});
  if(req.method==='POST'&&req.headers.get('content-type')?.startsWith('application/json')){
    if(!['capabilities','put','receipt','cancel'].includes((await req.clone().json()).op))return new Response(null,{status:400})
  }
  const response=await handle(req);
  if(response.status===409&&recovery.clean){
    const proof=await response.clone().json();
    if(proof.state==='final-rejected'&&proof.reason==='stale_map')await recovery.clean()
  }
  return response
 }catch{return Response.json({error:'unconfirmed'},{status:503,headers:req.headers.get('origin')===origin?
    {'Access-Control-Allow-Origin':origin,'Cache-Control':'no-store','Vary':'Origin'}:{}})}
});
