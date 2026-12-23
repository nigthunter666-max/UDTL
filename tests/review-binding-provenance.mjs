// Test-only VM of exact source slices. No browser, external transport, or real writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script,runInNewContext} from 'node:vm';
const h=readFileSync(new URL('../index.html',import.meta.url),'utf8');
new Script(h.split('<script>').pop().split('</script>')[0]);
function part(a,b,from=0){const i=h.indexOf(a,from),j=h.indexOf(b,i);assert(i>=0&&j>i,a);return h.slice(i,j)}
const core=part('const mappedReviews=null;','async function rpc(op');
const scanner=part('   if(product.d&&product.d.id!==product.id){','   if(!lookupCode)rememberScan');
const form=part(' let editBase=null;',' const image=d?',h.indexOf('function form(product,draftId,origin=null)'));
const matches=part('function matchesScan(d,scan){','function openRating(');
const barcode=part('function barcodeValue(value){','async function barcodeRequest(');
const rescue=part('function rescueDraft(id,value){','readRescue();');
const restore=part('function restoreDrafts(){','restoreDrafts();');
const before='04600494223013',alternative='04600494694202',unrelated='04600494699481';
const canonical='Энергетики:adrenalinerush',legacy='Энергетики:adrenalinerushоригинальный',account='test-account',entry='12345678-1234-1234-1234-123456789012';
const own={author:'self',cat:'Энергетики',name:'Adrenaline Rush Оригинальный.',grade:'B',body:'Старый текст',at:10.125,xpMeta:{first:11,originalAt:10.125},image:entry};
const bindings=[before,alternative].map((pack,i)=>({key:canonical,pack,original:before,version:1,revision:i+1,own:entry,bodyVersion:1}));
const data={entries20:[own],reviewMap:{actor:account,protocol:1,bindings}};
const ctx={data,account,canonical,legacy,own,before,alternative,unrelated,entry,assert,publicationKey:()=> 'synthetic-request',console};
const scaffolding=`
const cat='Энергетики',d={cat,id:legacy.split(':')[1],ratings:[own]},appData={accountId:account},drinkKey=(cat,id)=>cat+':'+id,me='self';
let state=data;
function openForm(code,origin,draft){`+form+`return editBase}
function route(code){
 const product={id:canonical.split(':')[1],d},origin=null,draftId=null,onLabel=null,visited=[];
 const dialog={close(){visited.push('closed')}},catalogue=null,detail=(cat,id,context)=>visited.push(context);
 const go=()=>{ `+scanner+` };
 go();return visited;
}
`+matches+barcode;
assert.equal(core.split('const mappedReviews=null;').length,2);
runInNewContext(core+scaffolding+`
assert.equal(route(alternative)[1].scan,null);
assert.equal(openForm(undefined,null,null),null)
`,{...ctx});
await runInNewContext(core.replace('const mappedReviews=null;','const mappedReviews={};')+scaffolding+`
const visited=route(alternative);assert.equal(visited[0],'closed');
assert.equal(visited[1].scan.code,alternative);
assert.equal(visited[1].scan.id,d.id);
const fromAlternate=openForm(undefined,visited[1],null);
assert.equal(fromAlternate.key,canonical);
assert.equal(fromAlternate.pack,alternative);
assert.equal(fromAlternate.revision,2);
assert.equal(fromAlternate.originalRevision,1);
assert.deepEqual(openForm(undefined,null,{reviewBase:fromAlternate}),fromAlternate);
assert.equal(openForm(undefined,{scan:{...visited[1].scan,id:'wrong'}},null),null);
assert.equal(openForm(undefined,null,{reviewBase:{...fromAlternate,pack:unrelated}}),null);
assert.equal(openForm(undefined,null,{reviewBase:{...fromAlternate,own:'different'}}),null);
assert.equal(openForm(undefined,null,{}),null);
const originalMap=state.reviewMap;
state={...state,reviewMap:{...originalMap,bindings:originalMap.bindings.map(p=>({...p,bodyVersion:2}))}};
assert.equal(openForm(undefined,null,{reviewBase:fromAlternate}),null);
state={...state,reviewMap:{...originalMap,bindings:originalMap.bindings.filter(p=>p.pack===alternative)}};
assert.throws(()=>route(alternative),/identity_conflict/);
state=data;
const {drafts,storage}=(()=>{
 const store=new Map(),records=new Map(),drafts=new Map(),commentDrafts=new Map(),localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const rescueKey='synthetic-rescue',categories=[cat],publicCategory=x=>x,catalogueEntry=x=>x,letters='FDCBAS',requiresTaste=()=>false;
 let rescued='',profileDraft;
 `+rescue+restore+`
 rescueDraft('drink:'+legacy,{stamp:'s',originalCat:cat,cat,item:d.id,postName:own.name,name:own.name,body:'Черновик',grade:'A',reviewBase:fromAlternate});
 readRescue();restoreDrafts();
 return {drafts,storage:store}
})();
const saved=drafts.get('drink:'+legacy);
assert.equal(saved.body,'Черновик');
assert.deepEqual(saved.reviewBase,fromAlternate);
assert.deepEqual(openForm(undefined,null,saved),fromAlternate);
console.log('PASS actual legacy-route/form/base/rescue/restore source: alternate pack reopens, stale, wrong binding/actor and missing original fail closed');
const row={...own,at:12.25,body:'Новый текст',grade:'A'};
const next={entries20:[row],reviewMap:{...data.reviewMap,bindings:data.reviewMap.bindings.map(p=>({...p,bodyVersion:2}))}};
const proof={request:'synthetic-request',code:before,entry,revision:1,scanRevision:2,first:11};
const args={body:row.body,grade:row.grade};
;(async()=>{
 const call=async(snapshot,committed=proof)=>mappedConfirm(()=>true,{base:fromAlternate,fields:args,request:proof.request},{committed,snapshot},own);
 await call(next);
 await assert.rejects(call({...next,entries20:[{...row,at:999,xpMeta:{...row.xpMeta,first:999}}]}),/review_hold/);
 await assert.rejects(call({...next,entries20:[{...row,xpMeta:{...row.xpMeta,originalAt:999}}]}),/review_hold/);
 await assert.rejects(call(next,{...proof,first:12}),/review_hold/);
 await assert.rejects(call(next,{...proof,scanRevision:1}),/review_hold/);
 await assert.rejects(call(next,{...proof,revision:null}),/review_hold/);
 await assert.rejects(call(next,{...proof,revision:2}),/review_hold/);
 await assert.rejects(call(next,{...proof,entry:'22345678-1234-1234-1234-123456789012'}),/review_hold/);
 await assert.rejects(call({...next,reviewMap:{...next.reviewMap,bindings:next.reviewMap.bindings.map(p=>p.pack===before?{...p,revision:3}:p)}}),/review_hold/);
 assert.throws(()=>mappedEditorBase({...data,reviewMap:{...data.reviewMap,actor:'wrong'}},account,legacy,own,alternative,null),/review_hold/);
 console.log('PASS distinct scanned/original pin revisions, same UUID/immutable earned first enforced; mutable edit timestamp allowed, malformed receipts held');
})()`,{...ctx});
