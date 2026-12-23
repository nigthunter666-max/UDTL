// Pipe transport is injected only in this VM. No real session or network.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createInterface} from 'node:readline';
import {runInNewContext,Script} from 'node:vm';
import {read} from '../scanner/v2/reader.mjs';
import {resolveCode} from '../supabase/functions/drink-barcode/registry.mjs';
import '../experience.js';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
new Script(html.split('<script>').pop().split('</script>')[0]);
function part(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,a);return html.slice(i,j)}
const lines=createInterface({input:process.stdin})[Symbol.asyncIterator]();
async function send(arg){
 console.log(JSON.stringify(arg));
 const reply=JSON.parse((await lines.next()).value);
 if(reply.error)throw Error(reply.error);
 return reply
}
const cat='Энергетики',name='Adrenaline Rush',X='4600494223013',Y='4600494694202',Z='4600494699481';
const codes=[X,Y,Z].map(code=>{
 const f=new URL('./fixtures/'+code+'.png',import.meta.url).pathname;
 const [width,height]=execFileSync('identify',['-format','%w %h',f]).toString().split(' ').map(Number);
 const data=new Uint8ClampedArray(execFileSync('convert',[f,'-depth','8','rgba:-'],{maxBuffer:10000000}));
 const result=read({width,height,data});assert.equal(result,code);return result
});
// In-process IndexedDB-shaped double. Records survive replacing the journal object.
const slots=new Map();
function memoryDB(){
 return {transaction(name,mode,opts){
  assert.equal(name,'drafts');assert.equal(mode,'readwrite');assert.equal(opts.durability,'strict');
  let aborted=false;
  const tx={abort(){aborted=true},objectStore(){return {
   getAll(){
    const r={result:structuredClone([...slots.values()])};
    queueMicrotask(()=>{r.onsuccess();aborted?tx.onabort():tx.oncomplete()});
    return r
   },
   put(item){slots.set(item.id,structuredClone(item))},
   delete(id){slots.delete(id)}
  }}};
  return tx
 }}
}
let puts=0,reads=0;const backups=[],trusted=new WeakSet();
// The local pipe is a synthetic authenticated receipt adapter, not production
// verification. Only replies received from this exact test pipe are trusted.
const api={protocol:1,ensureProtocol:async()=>1,read:()=>send('read'),verifyReceipt:async(op,reply)=>trusted.has(reply)&&reply?.committed?
 {kind:'committed',account:op.base.account,request:op.request,fields:op.fields,
  fingerprint:createHash('sha256').update(JSON.stringify([op.base.account,op.request,op.fields])).digest('hex'),
  committed:reply.committed,snapshot:reply.snapshot}:null,put:async payload=>{
 assert.equal([...slots.values()][0]?.data.request,payload.request);
 puts++;backups.push(structuredClone([...slots.values()][0]));
 await send(payload);
 throw Error('response_lost')
},receipt:async payload=>{
 reads++;
 const op=[...slots.values()][0]?.data;
 assert.equal(op.request,payload.request);
 assert.deepEqual(structuredClone(payload),{request:op.request,...op.fields});
 const reply=await send({receipt:payload});trusted.add(reply);return reply
}};

globalThis.fetch=()=>{throw Error('network')};
const client={functions:{async invoke(fn,{body}){
 assert.equal(fn,'drink-barcode');
 return {data:await resolveCode(body,{read:async p=>{
 const code=body.code.padStart(14,'0');assert.equal(p,'codes/'+code+'.json');
 return {udtl:code,cat,name:code==='0'+Z?name+' Zero Sugar':code==='0'+X?name+' Оригинальный.':name}
 }},{offline:true})}
}}};
const pieces=part('const mappedReviews=null;','// Separate databases')+
 part('function storageLabel(row)','function categoryRejected(')+part('const key=x=>x.toLowerCase()','const categoryAliases=')+
 part('const aliases=new Map();\nconst brandPrefixes','if(appData.decisions)')+part('function packageName(label)','const decimalFormat=')+
 part('function barcodeValue(value)','let decoder;')+part('let lastBoard;','let all=readSnapshot')+
 part('function sameSnapshot(','let fetching=')+part('function completeProgress(','function applySnapshot(')+
 part('function myRating(groups','// A native keyboard')+part('function retainedXP(','function retainLegacyXP(')+
 part('async function saveRating(','// A queue item')+
 part('async function commit(change,done)','function draftPanel(')+
 part('function saveDrinkDraft(','function saveCommentDraft(');
const scope={draftDB:memoryDB(),memoryDB,slots,backups,clearTimeout,structuredClone,client,api,assert,udtlXP,crypto,me:'self',appData:{accountId:'account-4'},sessionUser:'account-4',codes,
 publicationKey:()=>crypto.randomUUID().replaceAll('-',''),shell:{isConnected:true},lifetime:{signal:{aborted:false}},
 localCredits:[],letters:'FDCBAS',categories:[cat],state:await api.read(),legacyCategories:new Map(),approvedNames:new Set(),
 decisions:{version:2,links:{'Энергетики:adrenalinerushоригинальный':{cat,name}}}};
await runInNewContext(pieces.replace('const mappedReviews=null;','const mappedReviews=api;')+`
;
 const save=rpc;
 let busy=false,retrying=false,delayed=null;
 const nav={},main={},drafts=new Map(),disk=new Map(),error={scrollIntoView(){}},$=id=>id==='error'?error:null;
 const persistDraft=(id,data)=>disk.set(id,structuredClone(data)),refreshTransfers=()=>{};
 const beforeRating=async()=>readSnapshot(delayed||await save('get',{}));
 const myProgress=()=>({level:1}),progressVotes=()=>[],xpRatingTime=()=>0,xpClock=()=>Date.now();
 const checkTasteVersion=(_,taste)=>assert(!taste),sameTaste=(a,b)=>a===b,reportFault141=()=>{},appendDiagnostic=()=>{};
 const refreshDirectory=()=>{},confirmPulse=()=>{},celebrateProgress=()=>{};
 async function throughCommit(view,body,grade,stale=false){
  const {p,own,base,data}=view,draftId='drink:'+base.key;
  const change={entry:{cat:p.cat,name:p.name,grade,body},draftId,reviewId:p.id,expected:own,
    code:own?undefined:p.code,catalogPhoto:!own,reviewBase:base};
  saveDrinkDraft(draftId,{body,grade,reviewBase:base});
  if(stale)delayed=data;
  let ok=false;
  await commit(change,()=>{ok=true;saveDrinkDraft(draftId,null)});
  delayed=null;
  assert.equal(busy,false);assert.equal(ok,!stale,error.textContent);
  if(stale){
   assert.match(error.textContent,/Черновик/);
   assert.equal(disk.get(draftId).body,body);assert.equal(drafts.get(draftId).reviewBase.bodyVersion,base.bodyVersion)
  }else{assert.equal(disk.get(draftId).body,body);assert.equal(drafts.get(draftId).reviewBase.bodyVersion,base.bodyVersion)}
  return state
 }
 installDecisions(decisions);
 let all=readSnapshot(state).groups;
 function applySnapshot(s){state=s.data;all=s.groups;return true}
 async function open(i){
  const p=await resolveDrink(codes[i],{}),d=p.d;
  assert(d);const own=myRating(all,p.cat,p.id);
  const base=reviewBase(state,sessionUser,drinkKey(d.cat,d.id),own,p.code);
  return {p,own,base,data:state}
 }
 async function submit(view,body,grade){
  const {p,own,base,data}=view;
  return saveRating({cat:p.cat,name:p.name,body,grade,image:null},own,!own,data,null,
    {entry:p,draftId:'drink:'+p.id,reviewId:p.id,expected:own,reviewBase:base})
 }
 ;(async()=>{
 const first=await open(0);assert(!first.own);
 checkScanSnapshot(first.p.code,first.p,readSnapshot(first.data));
 await assert.rejects(submit(first,'Нет подтверждения','A'),/review_hold/);
 assert.throws(()=>reviewBase({...first.data,reviewMap:{...first.data.reviewMap,protocol:2}},sessionUser,first.base.key,null,codes[0]),/review_hold/);
 const fields={pack:first.base.pack,version:first.base.version,revision:first.base.revision,expected:first.base.own,bodyVersion:first.base.bodyVersion,body:'test',grade:'S'};
 const pending=await mappedJournal(memoryDB(),()=>true,sessionUser).begin(first.base,fields);
 const reload=mappedJournal(memoryDB(),()=>true,sessionUser);
 assert.equal((await reload.begin(first.base,fields)).request,pending.request);
 await assert.rejects(reload.begin(first.base,{...fields,body:'changed'}),/review_hold/);
 await assert.rejects(reload.settle({kind:'terminal',operation:pending}),/review_hold/);
 await assert.rejects(mappedJournal(null,()=>true,sessionUser).begin(first.base,fields),/review_hold/);
 assert.equal(slots.size,1);
 // Clear only the artificial standalone journal test, not an actual send.
 slots.clear();
 const next=await throughCommit(first,'Новый отзыв','B');
 assert.equal(next.entries20.filter(e=>e.author==='self').length,1);
 assert.equal(slots.size,1);assert.equal([...slots.values()][0].data.status,'confirmed');
 // Restore the persisted pre-ack record to model a crash before the receipt was read.
 slots.set(backups[0].id,backups[0]);
 const reopened=mappedJournal(memoryDB(),()=>true,sessionUser);
 await mappedReconcile(api,slots,()=>true,reopened,'another');
 assert.equal(slots.size,1);
 await mappedReconcile(api,slots,()=>true,reopened,sessionUser);
 assert.equal(slots.size,1);assert.equal([...slots.values()][0].data.status,'confirmed');
 const second=await open(1);
 assert.equal(second.p.id,first.p.id);assert.equal(second.own.body,'Новый отзыв');
 assert.equal(second.base.original,'0'+codes[0]);assert.equal(second.base.pack,'0'+codes[1]);
 const zero=await open(2);assert.notEqual(zero.p.id,first.p.id);assert(!zero.own);
 const updated=await throughCommit(second,'Правка через вторую упаковку','A');
 assert.equal(updated.entries20.find(e=>e.author==='self').image,second.own.image);
 assert.equal(slots.size,1);assert.equal([...slots.values()][0].data.status,'confirmed');
 await throughCommit(second,'Старый текст','C',true);
 await assert.rejects(submit({...second,data:updated},'Откат','D'),/changed_review/);
 await assert.rejects(submit({...second,base:null},'Без версии','C'),/review_hold/);
 await assert.rejects(rpc('save',{}),/review_hold/);
 const valid=await open(0);
 const args={grade:'A',body:'Проверка'};
 for(const bad of [{},{committed:{request:'invalid'},snapshot:updated}]){
  await assert.rejects(mappedSave({put:async()=>bad},()=>true,valid.data,valid.base,valid.own,args,async(base,fields)=>({base,fields,request:publicationKey()})),/review_hold/)
 }
 await assert.rejects(mappedSave({put:async()=>{throw Error('lost')}},()=>true,valid.data,valid.base,valid.own,args,async(base,fields)=>({base,fields,request:publicationKey()})),/review_hold/);
 assert.throws(()=>reviewReader(updated,'another'),/review_hold/);
 let active=true;
 await assert.rejects(mappedSave({put:async()=>{active=false;return {}}},()=>active,valid.data,valid.base,valid.own,args,async(base,fields)=>({base,fields,request:publicationKey()})),/review_hold/);
 sessionUser='another';
 await assert.rejects(submit(valid,'Смена','B'),/review_hold/);
})()`,scope);
assert.equal(puts,3);assert.equal(reads,6);
console.error('PASS journal double reopen + same key, altered body and wrong acknowledgement held, 2 lost replies recovered via receipts');
let writes=0;
await runInNewContext(pieces+`
saveRating({body:'Текст'}, {cat:'Вода',name:'Старое имя'},false,{}).then(r=>assert.equal(r.name,'Старое имя'))
`,{...scope,save:(op,args)=>{writes++;assert.equal(op,'save');return args}});
assert.equal(writes,1);
console.error('PASS pixels + mapped reader/writer + unchanged disabled edit');
lines.return();process.stdin.destroy();
