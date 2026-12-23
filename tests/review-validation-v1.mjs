// Exact-source VM, synthetic trusted transport and serial IDB-shaped double.
// No real browser/IDB/account/service; sealV1 is an injected test-only adapter.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
import {createHash,webcrypto} from 'node:crypto';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
new Script(html.split('<script>').pop().split('</script>')[0]);
const a=html.indexOf('const mappedReviews=null;'),b=html.indexOf('async function rpc(op',a);
const tests=readFileSync(new URL('./review-operation-journal.mjs',import.meta.url),'utf8');
const memory=tests.slice(tests.indexOf('function memory(){'),tests.indexOf('const signed='));
const ctx={assert,console,structuredClone,TextEncoder,crypto:webcrypto,queueMicrotask,
 hash:x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),
 publicationKey:(()=>{let n=0;return ()=> (++n).toString(16).padStart(32,'0')})()};
await runInNewContext(html.slice(a,b)+memory+`
const account='synthetic-A',key='Вода:тест',pack='04600494223013',entry='12345678-1234-4234-8234-123456789012';
const own={author:'self',cat:'Вода',name:'Тест',grade:'B',body:'Старый',image:entry,at:10,xpMeta:{first:11}};
const bind={key,pack,original:pack,version:1,revision:1,own:entry,bodyVersion:1};
const data={entries20:[own],reviewMap:{actor:account,protocol:1,bindings:[bind]}};
const base=reviewBase(data,account,key,own,pack),body='е\\u0308 🍋\\nТекст';
const fields={pack,version:1,revision:1,expected:entry,bodyVersion:1,grade:'A',body};
assert.equal(mappedFields(fields).body,body);
assert.notEqual(body,body.normalize('NFC'));
assert.equal(mappedFields({...fields,version:2147483647,revision:2147483647,bodyVersion:Number.MAX_SAFE_INTEGER}).body,body);
assert.equal(mappedFields({...fields,body:'🍋'.repeat(600)}).body.length,1200);
for(const patch of [
 {body:' '+body+'\\u00a0'}, {body:' '},{body:''},{body:'a\\0b'},{body:'\\ud800'},{body:'\\udc00'},{body:'🍋'.repeat(601)},
 {pack:'04600494223014'},{pack:'00000000000000'},{pack:'4600494223013'},
 {version:0},{version:2147483648},{version:1.5},{revision:0},{revision:2147483648},
 {expected:null,bodyVersion:1},{expected:entry,bodyVersion:0},{expected:'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA'},
 {bodyVersion:Number.MAX_SAFE_INTEGER+1},{grade:'a'},{grade:'E'},{extra:true}
])assert.throws(()=>mappedFields({...fields,...patch}),/review_/);
assert.throws(()=>mappedRequest('X'.repeat(32)),/review_/);
let puts=0,reads=0,capChecks=0,seals=0,latest=data,active=true,mode='unknown',sealed;
const mem=memory(),journal=mappedJournal(mem.db,()=>active,account);
const trusted=Symbol('fixture trusted outcome');
function fp(op){const x=op.fields;return hash([1,account,op.request,x.pack,x.version,x.revision,x.expected,x.bodyVersion,x.grade,x.body,null])}
const transport={protocol:1,ensureProtocol:async()=>{capChecks++;return 1},read:async()=>latest,
 fingerprint:async op=>fp(op),
 verifyReceipt:async(op,r)=>r?.[trusted]?r:null,
 receipt:async payload=>{
  reads++;if(sealed){
   assert.deepEqual(payload,{request:sealed.op.request,...sealed.op.fields});
   return mode==='sealed'?{[trusted]:true,kind:'terminal',reason:'cancelled',account,request:sealed.op.request,fingerprint:fp(sealed.op),fields:sealed.op.fields}:null
  }
  return null
 },cancel:async()=>{throw Error('ordinary cancel must not be used for padded legacy')},
 put:async payload=>{puts++;const op=await journal.read();assert.equal(op.request,payload.request);assert.deepEqual(payload,{request:op.request,...op.fields});
  const row={...own,body:payload.body,grade:payload.grade,at:12};
  latest={entries20:[row],reviewMap:{...data.reviewMap,bindings:[{...bind,bodyVersion:2}]}};
  return {[trusted]:true,kind:'committed',account,request:op.request,fingerprint:fp(op),fields:op.fields,
   committed:{request:op.request,entry,code:pack,revision:1,scanRevision:1,first:11}}
 }};
;(async()=>{
 // Invalid new input stops before protocol check, journal or send.
 await assert.rejects(mappedSave(transport,()=>active,data,base,own,{grade:'A',body:'  '+body+'\\u00a0'},journal),/review_padding/);
 await assert.rejects(journal.begin(base,{...fields,version:2147483648}),/review_/);
 assert.equal(capChecks,0);assert.equal(mem.rows().length,0);assert.equal(puts,0);
 await assert.rejects(mappedSave({...transport,ensureProtocol:async()=>2},()=>active,data,base,own,{grade:'A',body},journal),/legacy_protocol/);
 assert.equal(mem.rows().length,0);assert.equal(puts,0);
 // Seed exact old v1 record containing padding; no mutation or key replacement
 // when the standard wire lacks the separate seal capability.
 const old={request:'a'.repeat(32),base,fields:{...fields,body:'  '+body+'\\u00a0'},status:'pending'};
 mem.force({id:'operation74:account',data:old});
 const prior=structuredClone(await journal.read());
 await assert.rejects(mappedReceipt(transport,()=>active,old,journal,null),/review_hold/);
 await assert.rejects(mappedCancel(transport,()=>active,journal,old),/legacy_seal_unavailable/);
 await assert.rejects(mappedSave(transport,()=>active,data,base,own,{grade:'A',body},journal),/review_hold/);
 assert.deepEqual(await journal.read(),prior);assert.equal(puts,0);assert.equal(seals,0);
 // Only a separately injected trusted seal adapter can attempt exact cancel.
 transport.sealV1=async payload=>{
  seals++;assert.deepEqual(payload,{request:old.request,...old.fields});
  const op=await journal.read();assert.equal(op.cancelRequested,true);assert.equal(op.cancelFingerprint,fp(old));
  sealed={op:old};throw Error('cancel reply lost')
 };
 await assert.rejects(mappedCancel(transport,()=>active,journal,old),/review_hold/);
 const lost=await journal.read();assert.equal(lost.request,old.request);assert.equal(lost.fields.body,old.fields.body);assert.equal(lost.cancelFingerprint,fp(old));assert.equal(lost.status,'pending');
 mode='sealed';const cold=mappedJournal(mem.db,()=>active,account);
 await mappedReconcile(transport,[],()=>active,cold,account);
 const terminal=await cold.read();assert.equal(terminal.status,'final-rejected');assert.equal(terminal.reason,'cancelled');assert.equal(terminal.request,old.request);
 assert.equal(terminal.fields.body,old.fields.body);assert.equal(terminal.fingerprint,fp(old));assert.equal(seals,1);
 // Fresh explicit valid payload may now use a new key only. Old sealed proof
 // never gets rewritten; corrected body was not substituted under old key.
 const next=await mappedSave(transport,()=>active,data,base,own,{grade:'A',body},cold);
 const fresh=await cold.read();assert.notEqual(fresh.request,old.request);assert.equal(fresh.protocol,1);
 assert.equal(fresh.fields.body,body);assert.equal(next.entries20[0].body,body);assert.equal(puts,1);
 console.log('PASS exact v1 UTF16/trim/checksum/version validation; unavailable seal holds; crash and raw legacy terminal receipt; corrected NEW-key only');
 // Unknown explicit versions, malformed Unicode and non-padded invalid GTIN
 // are not treated as v1 and cannot reach any recovery wire endpoint.
 for(const bad of [{...old,protocol:2},{...old,fields:{...fields,body:'\\ud800'}},{...old,fields:{...fields,pack:'04600494223014'}}]){
  const m=memory(),j=mappedJournal(m.db,()=>true,account);m.force({id:'operation74:account',data:bad});
  const before=reads+puts+seals;
  await assert.rejects(mappedReceipt(transport,()=>true,bad,j,null),/review_|legacy_protocol/);
  await assert.rejects(mappedCancel(transport,()=>true,j,bad),/review_|legacy_protocol/);
  assert.equal(JSON.stringify(await j.read()),JSON.stringify(bad));assert.equal(reads+puts+seals,before)
 }
 // Default v1 constructor cannot guess seal endpoint; padded receipt remains
 // exact while ordinary put/cancel rejects before even acquiring capability.
 let wireCalls=[];
 const wire=mappedWireTransport({actor:account,currentActor:()=>account,currentSession:()=> 'generation-1',read:async()=>data,
  send:async x=>{wireCalls.push(structuredClone(x));return x.op==='capabilities'?{status:200,body:{protocol:1,capability:'c'.repeat(64),until:Date.now()+10000}}:{status:404,body:{error:'missing'}}}});
 assert.equal(wire.sealV1,undefined);
 const padded={request:old.request,...old.fields};
 await assert.rejects(wire.put(padded),/review_padding/);await assert.rejects(wire.cancel(padded),/review_padding/);
 assert.deepEqual(wireCalls,[]);
 await wire.receipt(padded);assert.equal(JSON.stringify(wireCalls[1].change),JSON.stringify(padded));
 assert.equal(await wire.fingerprint(old),fp(old));
 console.log('PASS unsupported legacy quarantined; no guessed seal endpoint; original raw v1 receipt/fingerprint unchanged')
})()`,ctx);
