// Exercise the deployed entry point without reading credentials or opening sockets.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {transformSync}=require('esbuild');
async function run(){
 const cron='c'.repeat(48),hook='h'.repeat(48),requests=[],checked=[];
 const tokens={udtl_notification_key:cron,udtl_webhook_secret:hook};
 const sql=async(parts,name,hash)=>{
  checked.push(name);
  if(name==='udtl_notification_key'&&offline)throw Error('offline');
  assert.match(parts.join('?'),/vault\.decrypted_secrets/);
  assert.match(parts.join('?'),/sha256\(convert_to\(decrypted_secret,'UTF8'\)\)/);
  assert.match(hash,/^[a-f0-9]{64}$/);
  return [{valid:createHash('sha256').update(tokens[name]).digest('hex')===hash}]
 };
 let handle,offline=false;
 const deps={
  'npm:postgres@3.4.7':()=>sql,
  'npm:@supabase/supabase-js@2.120.0':{createClient:()=>({rpc:async(_,q)=>{requests.push(q.action);return {data:{}}}})},
  '../drink-barcode/seed.mjs':{},
  './worker.mjs':{...await import('../supabase/functions/udtl-notifications/worker.mjs'),
   api:()=>async()=>{throw Error('unexpected delivery')},callback:async()=>requests.push('callback')}
 };
 const file=readFileSync('supabase/functions/udtl-notifications/index.ts','utf8');
 runInNewContext(transformSync(file,{loader:'ts',format:'cjs',target:'es2022'}).code,{
  crypto,TextEncoder,Response,require:id=>{assert(Object.hasOwn(deps,id));return deps[id]},
  Deno:{env:{get:()=>undefined},serve:f=>{handle=f}}
 });
 const call=(headers={},method='POST')=>handle(new Request('https://example.invalid/',{headers,method,body:method==='POST'?'{}':undefined}));
 const c='x-udtl-cron',w='x-telegram-bot-api-secret-token';
 assert.equal((await call({},'GET')).status,405);
 for(const headers of [{},{[c]:'small'},{[w]:'x'.repeat(513)},{[c]:cron,[w]:hook}])
  assert.equal((await call(headers)).status,403);
 assert.deepEqual(checked,[]);
 for(const headers of [{[c]:hook},{[w]:cron},{[c]:'x'.repeat(40)}])
  assert.equal((await call(headers)).status,403);
 offline=true;assert.equal((await call({[c]:cron})).status,503);offline=false;
 assert.deepEqual(requests,[]);
 assert.equal((await call({[w]:hook})).status,200);
 assert.deepEqual(requests,['callback']);
 const result=await call({[c]:cron});
 assert.equal(result.status,200);assert.deepEqual(await result.json(),{failed:0});
 assert.deepEqual(requests.slice(1).sort(),['owner','personal']);
 console.log('PASS Vault scheduler and webhook isolation, rejected keys, storage outage and no external sends');
}
run().catch(e=>{console.error(e);process.exitCode=1});
