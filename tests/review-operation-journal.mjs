// Exact-source VM and serial transaction-shaped test double. Not real IndexedDB.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
import {createHash} from 'node:crypto';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
new Script(html.split('<script>').pop().split('</script>')[0]);
const a=html.indexOf('const mappedReviews=null;'),b=html.indexOf('async function rpc(op',a);
assert(a>=0&&b>a);const core=html.slice(a,b);
let n=0;
const fixture={assert,console,structuredClone,queueMicrotask,hash:x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),
 publicationKey:()=> (++n).toString(16).padStart(32,'0')};
await runInNewContext(core+`
const account='synthetic-A',key='Вода:тест',pack='04600494223013',entry='12345678-1234-1234-1234-123456789012';
const own={author:'self',cat:'Вода',name:'Тест',grade:'B',body:'Старый',image:entry,at:10,xpMeta:{first:11}};
const bind={key,pack,original:pack,version:1,revision:1,own:entry,bodyVersion:1};
const data={entries20:[own],reviewMap:{actor:account,protocol:1,bindings:[bind]}};
const base=reviewBase(data,account,key,own,pack),args={grade:'A',body:'Новый'};
function fields(base,args){return {pack:base.pack,version:base.version,revision:base.revision,expected:base.own,bodyVersion:base.bodyVersion,...args}}
function memory(){
 let slots=new Map(),tail=Promise.resolve();
 const db={transaction(name,mode,options){
  assert.equal(name,'drafts');assert.equal(mode,'readwrite');assert.equal(options.durability,'strict');
  let done,aborted=false,working;
  const previous=tail;tail=new Promise(resolve=>done=resolve);
  const tx={abort(){aborted=true},objectStore(){return {
   getAll(){
    const read={};previous.then(()=>{
     working=new Map([...slots].map(([k,v])=>[k,structuredClone(v)]));read.result=[...working.values()];
     read.onsuccess();
     if(!aborted)slots=working;
     aborted?tx.onabort():tx.oncomplete();done()
    });return read
   },put(r){working.set(r.id,structuredClone(r))},delete(id){working.delete(id)}
  }}};
  return tx
 }};
 return {db,rows:()=>[...slots.values()],force:r=>slots.set(r.id,structuredClone(r))}
}
const signed=Symbol('fixture verifier only'),proofs=new Map();
let writes=0,reads=0,mode='unknown',active=true,latest=data;
function authentic(op,kind){
 const fingerprint=hash({account:op.base.account,request:op.request,fields:op.fields});
 const row={...own,grade:op.fields.grade,body:op.fields.body,at:12};
 const next={entries20:[row],reviewMap:{...data.reviewMap,bindings:[{...bind,bodyVersion:2}]}};
 return {[signed]:true,kind,account:op.base.account,request:op.request,fields:op.fields,fingerprint,
  ...(kind==='committed'?{committed:{request:op.request,entry,code:pack,revision:1,scanRevision:1,first:11},snapshot:next}:{reason:'stale_body'})}
}
const mem=memory(),journal=mappedJournal(mem.db,()=>active,account);
const transport={protocol:1,ensureProtocol:async()=>1,
 read:async()=>latest,
 verifyReceipt:async(op,reply)=>reply?.[signed]?reply:null,
 put:async payload=>{
  writes++;const op=(await journal.read());assert.equal(op.request,payload.request);
  assert.deepEqual(payload,{request:op.request,...op.fields});
  if(mode==='terminal'){const r=authentic(op,'terminal');proofs.set(op.request,r);return r}
  if(mode==='committed'||mode==='switch'){
   const r=authentic(op,'committed');latest=r.snapshot;proofs.set(op.request,r);
   if(mode==='switch')active=false;
   throw Error('lost response')
  }
  throw Error('offline')
 },
 receipt:async p=>{reads++;return proofs.get(p.request)||{kind:'terminal',account,request:p.request}}
};
;(async()=>{
 // Lost/unverified response: account lock survives reload, alias and local status tampering.
 await assert.rejects(mappedSave(transport,()=>active,data,base,own,args,journal),/review_hold/);
 assert.equal(writes,1);const pending=await journal.read();assert.equal(pending.status,'pending');
 mem.force({id:'operation74:account',data:{...pending,status:'confirmed'}});
 const renamed={...data,reviewMap:{...data.reviewMap,bindings:[{...bind,key:'Вода:переименован'}]}};
 const renamedBase=reviewBase(renamed,account,'Вода:переименован',own,pack);
 await assert.rejects(mappedSave(transport,()=>active,renamed,renamedBase,own,{...args,body:'Другой'},journal),/review_hold/);
 assert.equal(writes,1);
 // Receipt absent/404 and forged terminal flags are not a release.
 assert.equal((await journal.read()).request,pending.request);
 proofs.set(pending.request,authentic(pending,'terminal'));
 await mappedReconcile(transport,new Map(),()=>active,mappedJournal(mem.db,()=>active,account),account);
 assert.equal((await journal.read()).status,'final-rejected');
 // Previous terminal is revalidated before the next explicit corrected submission.
 assert.equal(writes,1);
 // Explicit changed payload on fresh server state can replace a verified terminal operation.
 mode='committed';const updated=await mappedSave(transport,()=>active,data,base,own,{...args,body:'Исправлен'},journal);
 assert.equal(writes,2);const confirmed=await journal.read();
 assert.equal(confirmed.status,'confirmed');assert.notEqual(confirmed.request,pending.request);
 // Crash after receipt ack but before UI completion: receipt survives and no resend.
 const draft={reviewBase:base,body:'Другая локальная правка',image:'local-photo'};
 const cold=mappedJournal(mem.db,()=>active,account);
 await mappedReconcile(transport,new Map(),()=>active,cold,account);
 const recovered=await mappedRecoverDraft(transport,()=>active,cold,draft);
 assert.equal(recovered.outcome.kind,'committed');assert.deepEqual(recovered.data,updated);
 assert.equal(draft.body,'Другая локальная правка');assert.equal(draft.image,'local-photo');
 assert.equal((await cold.read()).request,confirmed.request);assert.equal(writes,2);
 // A changed draft not associated with the journal must not be rebased.
 await assert.rejects(mappedRecoverDraft(transport,()=>active,cold,{...draft,reviewBase:renamedBase}),/review_hold/);
 console.log('PASS unknown, forged terminal, alias lock, verified terminal, altered payload, lost committed reply, retained cold receipt and draft');
 // Serial IDB double: competing tabs cannot create a separate account slot.
 const m=memory(),left=mappedJournal(m.db,()=>true,account),right=mappedJournal(m.db,()=>true,account);
 const competition=await Promise.allSettled([left.begin(base,fields(base,args)),right.begin(renamedBase,fields(renamedBase,args))]);
 assert.equal(competition.filter(x=>x.status==='fulfilled').length,1);assert.equal(m.rows().length,1);
 await assert.rejects(mappedJournal(m.db,()=>true,'synthetic-B').read(),/review_hold/);
 // Actor change after send: pending record remains, no ack or second write.
 const current=updated.entries20[0],fresh=reviewBase(updated,account,key,current,pack);
 mode='switch';await assert.rejects(mappedSave(transport,()=>active,updated,fresh,current,{grade:'C',body:'Позже'},journal),/review_hold/);
 assert.equal(writes,3);active=true;assert.equal((await journal.read()).status,'pending');
 console.log('PASS serial multi-tab double, foreign account, actor switch leaves unresolved receipt');
})()`,fixture);
// Execute the actual read-only recovery branch. DOM, receipt and storage are
// doubles; the branch must not erase a concurrent draft or call a writer.
const start=html.indexOf(' if(mappedReviews&&(changedElsewhere||!editBase)){',html.indexOf(" $('send').onclick=async()=>",html.indexOf('function form(product,draftId,origin=null)')));
const stop=html.indexOf(' // A save with no changes',start);assert(start>=0&&stop>start);
const recovery=html.slice(start,stop);
await runInNewContext(core.replace('const mappedReviews=null;','const mappedReviews={};')+`
const account='synthetic-A',key='Вода:тест',pack='04600494223013',entry='12345678-1234-1234-1234-123456789012';
const own={author:'self',cat:'Вода',name:'Тест',grade:'B',body:'Старый',image:entry,at:10,xpMeta:{first:11}};
const bind={key,pack,original:pack,version:1,revision:1,own:entry,bodyVersion:1},data={entries20:[own],reviewMap:{actor:account,protocol:1,bindings:[bind]}};
const base=reviewBase(data,account,key,own,pack),row={...own,grade:'A',body:'Сохранённый',at:12};
const next={entries20:[row],reviewMap:{...data.reviewMap,bindings:[{...bind,bodyVersion:2}]}};
const card={cat:'Вода',id:'тест',name:'Тест',ratings:[row],cover:entry};
async function exercise(mode){
 const id='drink:'+key,body='Моя новая правка',grade='C',taste=null,origin=null,changedElsewhere=true,editBase=null,me='self';
 let sessionUser=account,captureScreen={},rendered=0,savedCount=0;
 const appData={accountId:account},shell={isConnected:true},lifetime={signal:{aborted:false}},draftDB={};
 const currentEditor=()=>true,confirm=()=>true,drinkKey=(a,b)=>a+':'+b,ratingTime=r=>r.at;
 const control={disabled:false,isConnected:true},error={textContent:''},$=id=>id==='send'?control:error;
 const local={body,grade,image:'photo-local',reviewBase:base,stamp:'old'},drafts=new Map([[id,local]]),records=new Map();
 const refreshTransfers=()=>{},mappedPersistRebase=async(db,active,id,prior,next,outcome)=>{savedCount++;return {id,data:next}};
 const saveDrinkDraft=(id,d)=>{savedCount++;drafts.set(id,d)},captureDraft=()=>{};
 const mappedRecoverDraft=async()=>{
  if(mode==='changed')drafts.set(id,{...local,body:'Другой черновик'});
  if(mode==='actor')sessionUser='other';
  return {outcome:{kind:'committed',entry},data:next,op:{base}}
 };
 const readSnapshot=data=>({data,groups:[{items:[card]}]}),applySnapshot=()=>true,
 form=()=>{rendered++};
 const click=async()=>{`+recovery+`};
 await click();
 if(mode==='ok'){
  assert.equal(rendered,1);assert.equal(savedCount,1);
  assert.equal(drafts.get(id).body,body);assert.equal(drafts.get(id).image,'photo-local');
  assert.equal(drafts.get(id).reviewBase.bodyVersion,2);
  assert.match(error.textContent,/ничего не отправлено/);
 }else{
  assert.equal(rendered,0);assert.equal(savedCount,0);
  assert.equal(drafts.get(id).body,mode==='changed'?'Другой черновик':body)
 }
}
;(async()=>{await exercise('ok');await exercise('changed');await exercise('actor');
 console.log('PASS actual stale form recovery branch preserves text/photo, rebases only after receipt, concurrent edit/actor switch hold')})()
`,{...fixture});
