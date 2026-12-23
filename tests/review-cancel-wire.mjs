// Exact client source, synthetic authenticated send port and serial IDB-shaped double.
// No real browser, network, Supabase or account.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
import {createHash,webcrypto} from 'node:crypto';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
new Script(html.split('<script>').pop().split('</script>')[0]);
const a=html.indexOf('const mappedReviews=null;'),b=html.indexOf('async function rpc(op',a);
const tests=readFileSync(new URL('./review-operation-journal.mjs',import.meta.url),'utf8');
const memory=tests.slice(tests.indexOf('function memory(){'),tests.indexOf('const signed='));
const ctx={assert,console,structuredClone,TextEncoder,crypto:webcrypto,hash:x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),
 queueMicrotask,publicationKey:(()=>{let n=0;return ()=> (++n).toString(16).padStart(32,'0')})()};
await runInNewContext(html.slice(a,b)+memory+`
const account='synthetic-A',key='Вода:тест',pack='04600494223013',entry='12345678-1234-1234-1234-123456789012';
const own={author:'self',cat:'Вода',name:'Тест',grade:'B',body:'Старый',image:entry,at:10,xpMeta:{first:11}};
const bind={key,pack,original:pack,version:1,revision:1,own:entry,bodyVersion:1};
const data={entries20:[own],reviewMap:{actor:account,protocol:1,bindings:[bind]}};
const base=reviewBase(data,account,key,own,pack),args={grade:'A',body:'Текст «сок» 🍋\\nНовый'};
function fields(base,args){return {pack:base.pack,version:base.version,revision:base.revision,expected:base.own,bodyVersion:base.bodyVersion,...args}}
let actor=account,session='generation-1',now=1000,expiry=2000,latest=data,multi=0;
const cap='c'.repeat(64),decisions=new Map(),calls=[];
let loseCancel=false,expireOnResponse=false,swapActor=false,wrongFingerprint=false;
const fingerprint=x=>hash([1,account,x.request,x.pack,x.version,x.revision,x.expected,x.bodyVersion,x.grade,x.body,null]);
function confirmed(x){
 return {status:200,body:{state:'confirmed',actor:account,request:x.request,fingerprint:fingerprint(x),
   committed:{request:x.request,entry,code:pack,revision:1,scanRevision:1,first:11}}}
}
function terminal(x){
 return {status:409,body:{state:'final-rejected',actor:account,request:x.request,fingerprint:fingerprint(x),error:'review_hold',reason:'cancelled'}}
}
const wire=mappedWireTransport({actor:account,currentActor:()=>actor,currentSession:()=>session,clock:()=>now,read:async()=>latest,send:async request=>{
 calls.push(structuredClone(request));
 if(request.op==='capabilities'){assert.deepEqual(request,{op:'capabilities',protocol:1});return {status:200,body:{protocol:1,capability:cap,until:expiry}}}
 const {op,change:x}=request;
 assert.deepEqual(Object.keys(request).sort(),['capability','change','op','protocol']);assert.equal(request.capability,cap);
 assert.deepEqual(Object.keys(x).sort(),['body','bodyVersion','expected','grade','pack','request','revision','version']);
 let result=decisions.get(x.request);
 if(result&&result.body.fingerprint!==fingerprint(x))return {status:409,body:{error:'request_conflict'}};
 if(!result&&op==='cancel'){result=terminal(x);decisions.set(x.request,result)}
 if(!result&&op==='put'){result=confirmed(x);decisions.set(x.request,result);multi++}
 if(!result)result={status:404,body:{error:'missing'}};
 if(loseCancel&&op==='cancel'){loseCancel=false;throw Error('lost')}
 if(expireOnResponse){expireOnResponse=false;now=expiry}
 if(swapActor){swapActor=false;actor='other'}
 if(wrongFingerprint&&result.body.fingerprint){wrongFingerprint=false;result={...result,body:{...result.body,fingerprint:'0'.repeat(64)}}}
 return result
}});
const active=()=>actor===account;
;(async()=>{
 const mem=memory(),journal=mappedJournal(mem.db,active,account);
 const pending=await journal.begin(base,fields(base,args));
 const draft={reviewBase:base,body:'Мой черновик',image:'local-photo'};
 assert.equal(await wire.verifyReceipt(pending,{kind:'terminal',account,request:pending.request}),null);
 // Missing receipt does not cancel automatically.
 await assert.rejects(mappedReceipt(wire,active,pending,journal,null),/review_hold/);
 assert.equal((await journal.read()).status,'pending');
 assert(!calls.some(x=>x.op==='cancel'));
 // Explicit cancel-before-write, lost cancel response; same ID/fingerprint persists
 // and read-only receipt recovers terminal. No put happened.
 loseCancel=true;
 const cancelled=await mappedCancel(wire,active,journal,await journal.read());
 assert.equal(cancelled.kind,'terminal');assert.equal(cancelled.reason,'cancelled');
 const saved=await journal.read();
 assert.equal(saved.request,pending.request);assert.equal(saved.cancelFingerprint,fingerprint({request:pending.request,...pending.fields}));
 assert.equal(saved.status,'final-rejected');assert.equal(multi,0);
 assert.equal(draft.image,'local-photo');
 assert.equal(calls.filter(x=>x.op==='cancel').length,1);
 // Reload only reads the same receipt, not cancel or put.
 const again=mappedJournal(mem.db,active,account);
 await mappedReconcile(wire,[],active,again,account);
 assert.equal(calls.filter(x=>x.op==='cancel').length,1);assert.equal((await again.read()).reason,'cancelled');
 // A prior put wins: cancellation must report historical committed, not cancelled.
 const mem2=memory(),j2=mappedJournal(mem2.db,active,account),pending2=await j2.begin(base,fields(base,args));
 await wire.put({request:pending2.request,...pending2.fields});assert.equal(multi,1);
 // Projection now has a later edit and canonical merge; old receipt remains exact.
 latest={entries20:[{...own,at:20,grade:'S',body:'Позднее'}],reviewMap:{actor:account,protocol:1,bindings:[{...bind,key:'Вода:объединённый',version:2,bodyVersion:3}]}};
 const won=await mappedCancel(wire,active,j2,await j2.read());
 assert.equal(won.kind,'committed');assert.equal(won.next,undefined);
 const hist=(await j2.read()).historical;
 assert.equal(hist.entry,entry);assert.equal(hist.first,11);assert.equal((await j2.read()).status,'confirmed');
 await assert.rejects(mappedSave(wire,active,data,base,own,args,j2),/review_confirmed/);
 assert.equal(multi,1);
 const recovered=await mappedRecoverDraft(wire,active,j2,draft);
 assert.equal(recovered.outcome.kind,'committed');assert.equal(recovered.data,latest);
 assert.equal(draft.body,'Мой черновик');assert.equal(draft.image,'local-photo');
 // The exact local rebase transaction compares both draft metadata and its
 // separately stored photo against the same verified settled operation.
 const draftId='drink:'+key,{image:photo,...metadata}=draft;
 mem2.force({id:draftId,at:1,data:metadata});
 mem2.force({id:'photo:'+draftId,at:1,data:photo});
 const rebased={...draft,reviewBase:reviewBase(latest,account,'Вода:объединённый',latest.entries20[0],pack)};
 const savedDraft=await mappedPersistRebase(mem2.db,active,draftId,draft,rebased,recovered.outcome);
 assert.equal(savedDraft.data.body,draft.body);
 assert.equal(mem2.rows().find(r=>r.id==='photo:'+draftId).data,photo);
 assert.equal((await j2.read()).status,'confirmed');
 await assert.rejects(mappedPersistRebase(mem2.db,active,draftId,draft,rebased,recovered.outcome),/review_hold/);
 mem2.force({id:'photo:'+draftId,at:2,data:'new-other-photo'});
 await assert.rejects(mappedPersistRebase(mem2.db,active,draftId,rebased,rebased,recovered.outcome),/review_hold/);
 assert.equal(mem2.rows().find(r=>r.id==='photo:'+draftId).data,'new-other-photo');
 // Revoked or missing later binding also cannot erase historical proof.
 latest={...latest,reviewMap:{actor:account,protocol:1,bindings:[]}};
 await mappedReconcile(wire,[],active,j2,account);assert.deepEqual((await j2.read()).historical,hist);
 // An unrecognized or mismatched response remains unknown, even with cancel flag.
 const mem3=memory(),j3=mappedJournal(mem3.db,active,account),pending3=await j3.begin(base,fields(base,args));
 wrongFingerprint=true;
 const token=await wire.receipt({request:pending2.request,...pending2.fields});
 assert.equal(await wire.verifyReceipt(pending2,token),null);
 // Expiry after cancel: no proof consumed; pending cancel request is durable and
 // later session must negotiate a new capability before receipt, not resend.
 expireOnResponse=true;
 await assert.rejects(mappedCancel(wire,active,j3,await j3.read()),/review_hold/);
 const unresolved=await j3.read();assert.equal(unresolved.status,'pending');assert.equal(unresolved.cancelRequested,true);
 assert.equal(unresolved.request,pending3.request);
 now=2100;expiry=3000;session='generation-2';
 await mappedReconcile(wire,[],active,j3,account);
 assert.equal((await j3.read()).status,'final-rejected');
 // Actor switch during cancel must not settle or leak across sessions.
 const mem4=memory(),j4=mappedJournal(mem4.db,active,account);await j4.begin(base,fields(base,args));
 swapActor=true;await assert.rejects(mappedCancel(wire,active,j4,await j4.read()),/review_hold/);
 actor=account;assert.equal((await j4.read()).status,'pending');assert.equal((await j4.read()).cancelRequested,true);
 await mappedReconcile(wire,[],active,j4,account);assert.equal((await j4.read()).status,'final-rejected');
 // A final moderation refusal is not authorization for a new publication.
 const mem5=memory(),j5=mappedJournal(mem5.db,active,account),pending5=await j5.begin(base,fields(base,args));
 const mod=terminal({request:pending5.request,...pending5.fields});mod.body.reason='moderation_rejected';
 decisions.set(pending5.request,mod);
 await mappedReconcile(wire,[],active,j5,account);
 assert.equal((await j5.read()).reason,'moderation_rejected');
 await assert.rejects(mappedSave(wire,active,data,base,own,{...args,body:'Обход'},j5),/review_hold/);
 // First-save historical receipt is sealed locally even if an authenticated
 // transport subsequently contradicts its UUID/date with the same fingerprint.
 const firstData={entries20:[],reviewMap:{actor:account,protocol:1,bindings:[{...bind,own:null,bodyVersion:0}]}};
 const firstBase=reviewBase(firstData,account,key,null,pack);
 const mem6=memory(),j6=mappedJournal(mem6.db,active,account),pending6=await j6.begin(firstBase,fields(firstBase,args));
 const firstX={request:pending6.request,...pending6.fields},firstProof=confirmed(firstX);
 decisions.set(firstX.request,firstProof);
 await mappedReconcile(wire,[],active,j6,account);
 const original=structuredClone(await j6.read());
 decisions.set(firstX.request,{...firstProof,body:{...firstProof.body,committed:{...firstProof.body.committed,
  entry:'22345678-1234-1234-1234-123456789012',first:999}}});
 await mappedReconcile(wire,[],active,j6,account);
 assert.deepEqual(await j6.read(),original);
 const oldReason=structuredClone(await j5.read());
 decisions.set(pending5.request,{...mod,body:{...mod.body,reason:'cancelled'}});
 await mappedReconcile(wire,[],active,j5,account);
 assert.deepEqual(await j5.read(),oldReason);
 // Unknown journal blocks draft deletion; only authenticated final outcome
 // or absence of an operation and exact persisted draft/photo permits it.
 const mem7=memory(),j7=mappedJournal(mem7.db,active,account),pending7=await j7.begin(base,fields(base,args));
 const deleteId='drink:delete-test',deleteDraft={reviewBase:base,grade:'A',body:'Оставить',image:'local-photo'};
 const {image:deletePhoto,...deleteMetadata}=deleteDraft;
 mem7.force({id:deleteId,data:deleteMetadata});mem7.force({id:'photo:'+deleteId,data:deletePhoto});
 await assert.rejects(mappedDiscardState(wire,active,j7),/review_hold/);
 assert.equal(mem7.rows().find(r=>r.id===deleteId).data.body,'Оставить');
 decisions.set(pending7.request,terminal({request:pending7.request,...pending7.fields}));
 const disposable=await mappedDiscardState(wire,active,j7);
 mem7.force({id:'photo:'+deleteId,data:'concurrent-photo'});
 await assert.rejects(mappedDiscardPersisted(mem7.db,active,deleteId,deleteDraft,disposable),/review_hold/);
 assert.equal(mem7.rows().find(r=>r.id===deleteId).data.body,'Оставить');
 mem7.force({id:'photo:'+deleteId,data:deletePhoto});
 await mappedDiscardPersisted(mem7.db,active,deleteId,deleteDraft,disposable);
 assert.equal(mem7.rows().some(r=>r.id===deleteId),false);assert.equal((await j7.read()).status,'final-rejected');
 assert.equal(multi,1);
 console.log('PASS contradictory first-save UUID/date and terminal reason held; unknown draft deletion held; verified terminal deletion is atomic');
 console.log('PASS wire exact actor/session/expiry/fingerprint; cancel before write, write before cancel, lost response, later merge/revocation, reload and actor switch')
})()`,ctx);
const ui=html.slice(html.indexOf('async function mappedAccountRecovery('),html.indexOf('function form(product,draftId,origin=null)'));
assert(ui.length>100);
await runInNewContext(`
const mappedReviews={},id='drink:other',base={account:'synthetic-A'},appData={accountId:base.account},shell={isConnected:true},lifetime={signal:{aborted:false}},draftDB={};
let sessionUser=base.account,accepted=false,busy=false,cancels=0,mode='committed';
const drafts=new Map(),currentEditor=()=>true;
const op={base:{account:base.account,key:'different-base'},fields:{pack:'04600494223013',grade:'A',body:'Old operation'},request:'1'.repeat(32)};
const mappedSameOperation=(a,b)=>a===b;
const mappedJournal=()=>({read:async()=>op}),confirm=()=>accepted;
const mappedCancel=async(t,a,j,expected)=>{assert.equal(expected,op);cancels++;return mode==='committed'?{kind:'committed'}:{kind:'terminal',reason:'cancelled'}};
const mappedReceipt=async()=>({kind:'committed'});
const document={createElement:()=>({dataset:{},disabled:false,isConnected:true,setAttribute(){},remove(){},append(...children){this.children=children}})};
const error={isConnected:true,parentElement:{querySelector:()=>null},after(panel){this.panel=panel}};
`+ui+`
;(async()=>{
 await offerMappedCancel(id,base,error);
 assert(error.panel);const [,note,status,check,cancel]=error.panel.children;
 assert.match(note.textContent,/Old operation/);
 assert.equal(cancels,0);await cancel.onclick();assert.equal(cancels,0);
 accepted=true;await cancel.onclick();assert.equal(cancels,1);assert.match(status.textContent,/был сохранён/);
 mode='terminal';await cancel.onclick();assert.equal(cancels,2);assert.match(status.textContent,/отменена/);
 sessionUser='other';await cancel.onclick();assert.equal(cancels,2);
 console.log('PASS actual account recovery visible with no surviving draft and other base; explicit cancel and actor guard')
})()`,{assert,console});
const saveDraft=html.slice(html.indexOf('function saveDrinkDraft(id,draft){'),html.indexOf('function saveCommentDraft('));
for(const mappedReviews of [null,{}]){
 runInNewContext(`
 const drafts=new Map([['draft',{body:'Keep me'}]]);let persisted=0;
 const persistDraft=()=>persisted++,refreshTransfers=()=>{};
 `+saveDraft+`
 saveDrinkDraft('draft',null);
 assert.equal(drafts.has('draft'),!!mappedReviews);
 assert.equal(persisted,mappedReviews?0:1);
 `,{assert,mappedReviews})
}
console.log('PASS actual saveDrinkDraft automatic deletion disabled in mapped mode only');
