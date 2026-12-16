// Read only. Use public Pages assets and an empty CORS preflight, never a
// product lookup, user token or database call.
import {readFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
const root=new URL('../../',import.meta.url);
const site=new URL('https://nigthunter666-max.github.io/UDTL/');
const edge='https://vrfhuwssmcwadduwbxpf.supabase.co/functions/v1/drink-barcode';
const start=JSON.parse(readFileSync(new URL('manifest.webmanifest',root))).start_url;
const version=new URL(start,site).searchParams.get('v');
const worker='scanner/catalogue.mjs?v='+version;
const json='supabase/functions/drink-barcode/catalogue.json';
const snapshot=readFileSync(new URL(json,root));
const {revision,stats}=JSON.parse(snapshot);
if(!/^\d+\.\d+\.\d+$/.test(version)||!/^[a-f0-9]{64}$/.test(revision))throw Error('Missing local version or revision');

export async function verifyCatalogue(request=fetch){
 async function read(url,options={},status=200){
  const res=await request(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),...options});
  if(res.status!==status)throw Error('HTTP '+res.status);
  return res
 }
 async function pages(){
  const page=await (await read(new URL(start,site))).text();
  if(!page.includes('name="udtl-version" content="'+version+'"')||!page.includes(worker))
   throw Error('expected app and worker '+version);
  for(const [path,expected] of [[worker,readFileSync(new URL(worker,root))],[json+'?v='+version,snapshot]]){
   const file=await read(new URL(path,site));
   if(!expected.equals(Buffer.from(await file.arrayBuffer())))throw Error('different file '+path)
  }
 }
 async function scanner(){
  const response=await read(edge,{method:'OPTIONS',headers:{
   Origin:site.origin,'Access-Control-Request-Method':'POST',
   'Access-Control-Request-Headers':'apikey,authorization,content-type,x-client-info'
  }},204);
  const remote=response.headers.get('x-udtl-catalogue');
  if(!remote)throw Error('no catalogue revision returned');
  if(remote!==revision)throw Error('different catalogue revision')
 }
 const checks=await Promise.allSettled([pages(),scanner()]);
 const failures=checks.flatMap((check,i)=>check.status==='rejected'?
  [['Pages','drink-barcode'][i]+' — '+check.reason.message]:[]);
 if(failures.length)throw Error(failures.join(' / '))
}

if(import.meta.main){
 console.log('UDTL',version,stats.codes,'GTIN',revision);
 // Pages and the separately approved Edge deployment can finish in either order.
 const deadline=Date.now()+(process.argv.includes('--wait')?10*60_000:0);
 for(;;){
  try{
   await verifyCatalogue();
   console.log('PASS Pages and drink-barcode match this release');
   break
  }catch(error){
   console.error(error.message);
   if(Date.now()>=deadline){process.exitCode=1;break}
   await delay(30_000)
  }
 }
}
