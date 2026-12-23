// Real handler and SDK. In-process fixture ports only. No HTTP leaves this process.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes,createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const url=new URL('../supabase/functions/publish-rating/index.ts',import.meta.url);
const source=readFileSync(url,'utf8').replace('npm:@supabase/supabase-js@2.120.0',
 pathToFileURL(createRequire(import.meta.url).resolve('@supabase/supabase-js')).href)
 .replace('../drink-barcode/product.mjs',new URL('../drink-barcode/product.mjs',url).href)
 .replace('../drink-duplicates/reports.mjs',new URL('../drink-duplicates/reports.mjs',url).href);
const origin='https://nigthunter666-max.github.io',endpoint='https://fixture.invalid';
const users={a:'account-a',b:'account-b',rotated:'account-a'};
let off,bad=0;
globalThis.Deno={serve:f=>off=f,env:{get:k=>({SUPABASE_URL:endpoint,SUPABASE_ANON_KEY:'fixture'})[k]}};
let session;
globalThis.fetch=async(u,i)=>{
 const r=new Request(u,i);
 if(r.url!==endpoint+'/auth/v1/user'){bad++;throw Error('unexpected network')}
 session=r.headers.get('authorization').slice(7);
 return users[session]?Response.json({id:users[session]}):Response.json({message:'expired'},{status:401})
};
const {publisher74}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const call=async(status,data,photo=null,who='a',fn=on)=>{
 const headers={origin,authorization:'Bearer '+who};
 let body;
 if(photo){
  body=new FormData();
  body.append('entry',JSON.stringify(data));
  body.append('photo',new Blob([photo],{type:'image/jpeg'}),'a.jpg')
 }else{headers['content-type']='application/json';body=JSON.stringify(data)}
 const r=await fn(new Request(endpoint,{method:'POST',headers,body}));
 const j=await r.json();
 assert.equal(r.status,status,JSON.stringify(j));
 return j
};
const entry='10000000-0000-4000-8000-000000000001',log=[],receipts=new Map();
let mode='lost',available=true,override={},created=true;
const key=c=>c.actor+':'+c.change.request;
const ready={direct:true,membership:true,family:true,moderation:true,receipt:true,storage:true};
const on=publisher74(async actor=>({
 epoch:1,subject:actor,until:Date.now()+60000,ready,
 capability:({a:'a',b:'b',rotated:'c'})[session].repeat(64),
 receipt:async c=>{log.push('read');return receipts.get(key(c))??null},
 prepare:async(c,b)=>{
  log.push('prepare');
  if(!available)throw Error('revoked');
  return b?{created,lease:c.fingerprint}:null
 },
 commit:async(c,stage)=>{
  log.push('commit');
  if(mode==='terminal')return {terminal:'fixed-refusal'};
  if(mode==='timeout')throw Error('timeout');
  const x=c.change;
  const proof={actor:c.actor,request:x.request,fingerprint:c.fingerprint,
   entry,code:'04600494223013',revision:1,scanRevision:x.revision,first:11};
  assert(!receipts.has(key(c)));receipts.set(key(c),proof);
  if(mode==='lost')throw Error('lost');
  return proof
 },
 reconcile:async(c,s,t)=>{
  assert.equal(s.lease,c.fingerprint);assert.equal(t,'fixed-refusal');log.push('check')
 },...override
}));
const cap={op:'capabilities',protocol:1},jpeg=Buffer.from([255,216,255,0,255,217]);
const legacy={grade:'B',name:'Drink',cat:'Вода',body:'test'};
await call(409,cap,null,'a',off);
await call(426,legacy,jpeg);
await call(401,cap,null,'expired');
await call(426,{...cap,protocol:2});
for(const k of Object.keys(ready)){
 override={ready:{...ready,[k]:false}};
 await call(503,cap)
}
override={subject:users.b};await call(503,cap);
override={until:1};await call(503,cap);override={};
const {capability}=await call(200,cap);
const change={request:'1'.repeat(32),pack:'04600494223013',version:2,revision:1,
 expected:null,bodyVersion:0,grade:'A',body:'Текст'};
const put={...cap,op:'put',capability,change},read={...put,op:'receipt'};
await call(409,{...put,...legacy},jpeg,'a',off);
await call(403,put,jpeg,'b');await call(403,put,jpeg,'rotated');
await call(403,{...put,capability:null});
await call(403,{...put,role:'service_role'});
for(const patch of [{first:null},{revision:null},{account:users.b},{bodyVersion:2},{expected:entry},{pack:'04600494223014'},{taste:{}}])
 await call(400,{...put,change:{...change,...patch}});
assert.deepEqual(log,[]);
console.log('PASS off + upgrade, expired/foreign/rotated session, incomplete gates and payloads');
await call(503,put,jpeg);
assert.deepEqual(log.splice(0),['read','prepare','commit']);
available=false;
const proof=(await call(200,read,jpeg)).committed;
assert.deepEqual(proof,{request:change.request,entry,code:change.pack,revision:1,scanRevision:1,first:11});
assert.deepEqual((await call(200,put,jpeg)).committed,proof);
const foreign={...read,capability:(await call(200,cap,null,'b')).capability};
assert.deepEqual(await call(404,foreign,jpeg,'b'),await call(404,{...read,change:{...change,request:'0'.repeat(32)}},jpeg));
for(const patch of [{body:'другой'},{grade:'B'},{pack:'04600494694202'},{revision:2},{version:3},{expected:entry,bodyVersion:1}])
 await call(409,{...put,change:{...change,...patch}},jpeg);
await call(409,put,Buffer.concat([jpeg,Buffer.from('x')]));
await call(409,put);
assert.deepEqual(log.splice(0),Array(12).fill('read'));
assert.equal(receipts.size,1);
console.log('PASS lost reply + revoked pin, read-only replay, 8 conflicts, foreign indistinguishable from missing');
const edit={...put,change:{...change,pack:'04600494694202',expected:entry,bodyVersion:1,revision:2,request:'2'.repeat(32)}};
await call(503,edit);assert.deepEqual(log.splice(0),['read','prepare']);
available=true;
for(const [m,ours] of [['timeout',true],['terminal',false],['terminal',true]]){
 mode=m;created=ours;
 await call(m==='timeout'?503:409,{...edit,change:{...edit.change,request:crypto.randomUUID().replaceAll('-','')}},jpeg);
 assert.deepEqual(log.splice(0),['read','prepare','commit',...(m==='terminal'&&ours?['check']:[])])
}
mode='ok';
assert.deepEqual((await call(200,edit)).committed,{request:edit.change.request,entry,code:change.pack,revision:1,scanRevision:2,first:11});
const prior=receipts.get('account-a:'+edit.change.request);
for(const patch of [{first:null},{revision:null},{revision:0},{scanRevision:1},{actor:users.b},{entry:null}]){
 override={receipt:async()=>({...prior,...patch})};
 await call(503,edit)
}
assert.equal(bad,0);
console.log('PASS unknown result and shared lease retained, reconciliation only on owned terminal refusal, exact edit');
