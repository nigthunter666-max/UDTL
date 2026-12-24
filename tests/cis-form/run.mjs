import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolveCode} from '../../supabase/functions/drink-barcode/registry.mjs';
import {exactCodes,preparationMatches} from '../../scanner/catalogue.mjs';
import file from '../../supabase/functions/drink-barcode/catalogue.json' with {type:'json'};
import rows from '../cis74/drafts.json' with {type:'json'};
import {overlay} from './overlay.mjs';
const base=readFileSync(process.argv[2],'utf8');
assert.equal(overlay(base),base);
assert.throws(()=>overlay(base+' ',true));
const on=overlay(base,true);
globalThis.fetch=()=>assert.fail('network');
const xp=readFileSync('experience.js','utf8');
function source(html){
 const part=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,a);return html.slice(i,j)};
 return [xp,part('function storageLabel(row)','function categoryRejected('),
 part('const key=x=>x.toLowerCase()', 'function installCategories('),
 part('const aliases=new Map();','// Old bookmarks'),
 "const drinkKey=(cat,id)=>cat+':'+id;const alternateIds=new Map();",
 part('function packageName(label)','const gradePoints='),
 part('function myRating(groups,','// A native keyboard'),
 part('function barcodeValue(value)','let decoder;'),
 part('function checkWebsiteCodes(','function packageVolume('),
 part('const proposalCode=','function forgetProposal('),
 part('function candidateLabels(','async function reviewMisses('),
 part('function photoPreview(root)','// Resize and re-encode'),
 part('function oneTypo(','function gradeMeaning('),
 part('let stream,tick,serial=0,controller;', "$('scan-copy').onclick"),
 part(' function stop(){\n  ++serial;', ' function pause(){'),
 part(' async function lookup(code){',' async function start(){')].join('\n')
}
const scripts=[base,on].map(h=>new vm.Script(source(h)));
function el(){
 const elements=new Map();
 return {value:'',dataset:{},isConnected:true,open:true,classList:{contains:()=>false,remove(){},add(){}},
 querySelector(key){if(!elements.has(key))elements.set(key,el());return elements.get(key)},
 querySelectorAll(){return [this.querySelector('file')]},addEventListener(k,f){this['event'+k]=f},
 set innerHTML(v){elements.clear()},setAttribute(){},getAttribute(k){return this[k]},removeAttribute(k){delete this[k]},
 hasAttribute:()=>false,after(e){this.next=e},remove(){this.isConnected=false},replaceChildren(){elements.clear()},
 click(){return this.onclick()},scrollIntoView(){},async decode(){this.naturalWidth=this.naturalHeight=600},close(){this.open=false}}
}
async function scan(code,opt={}){
 const dialog=el(),panel=dialog.querySelector('#package-request'),calls=[],submitted=[],opened=[],errors=[];
 const c={dialog,panel,calls,submitted,opened,errors,latestScans:[],state:{},all:[],redirects:new Map(),
  appData:{accountId:'actor'},me:'actor',shell:el(),proposalDrafts:new Map(opt.resume?[[opt.resume.code.padStart(14,'0'),structuredClone(opt.resume)]]:[]),drafts:new Map(),
  proposalPrefix:null,AbortController,lifetime:new AbortController(),navigator:{onLine:true},
  document:{createElement:el,createDocumentFragment:el},clearTimeout,setTimeout:(fn,ms)=>ms===230?setTimeout(fn,0):undefined,takeIndex:()=>({postMessage({id}){this.onmessage({data:{id,items:[]}})},terminate(){}}),
  selection:null,draftId:null,expected:null,proposal:false,lookupCode:true,catalogue:null,onLabel:null,
  origin:{},keyboardAction:false,cameraIcon:'',barsIcon:'',galleryIcon:'',photoLightControl:'',
  letters:'FDCBAS',tones:[],categoryStill:()=>'',esc:String,$:()=>null,publicationKey:()=> 'a'.repeat(32),
  submitProposal:async d=>{submitted.push(d);return {status:'sent'}},
  detail:(cat,id)=>opened.push([cat,id]),form:()=>assert.fail('unexpected creation'),
  preparePhoto:async f=>f.pair,identityMessage:'hold',
  catalogueWorker:()=>({terminate(){},async postMessage({codes}){
   if(opt.timeout)return this.onerror();
   const matches=await exactCodes(file,codes);
   const note=preparationMatches(file,{query:codes[0]})[0]?.name;
   if(opt.switch)c.appData.accountId='other';
   this.onmessage({data:{matches,revision:file.revision,note,...opt.web}})
  }}),
  client:{functions:{async invoke(fn,{body}){
   calls.push(body.op);
   if(!['lookup','product'].includes(body.op)||fn!=='drink-barcode')errors.push('bad route');
   if(opt.reject&&body.op==='product')return {data:{error:opt.reject}};
   return {data:await resolveCode(body,{read:async()=>opt.known||null},{offline:true})}
  }}}
 };
 for(const k of 'view camera video action recent suggest privacy info result digits caption'.split(' '))c[k]=el();
 if(opt.known)c.all=[{name:'Вода',items:[{cat:'Вода',name:'Источник',id:'источник',ratings:[{author:'actor'}]}]}];
 if(opt.alias)c.redirects.set('Вода:chortoqгазированнаялимон',{name:'Другой',cat:'Вода',id:'другой'});
 scripts[opt.off?0:1].runInNewContext(c);
 if(opt.directResume)c.requestDrink(dialog,code,c.info,c.lookup,'not_found',opt.resume);
 else{await c.lookup(code);if(!c.suggest.hidden)c.suggest.click()}
 assert.deepEqual(errors,[]);
 for(const [name,selector] of Object.entries({name:'[name=suggestion]',cat:'select',source:'.proposal-source',send:'button.primary',body:'textarea',grade:'input[name="proposal-grade"]:checked',input:'file'}))c[name]=panel.querySelector(selector);
 c.apply=c.source.next;
 c.photo=async (id,original)=>{c.input.files=[{type:'image/jpeg',pair:{code:id,original}}];await c.input.onchange()};
 return c
}
for(const r of rows){
 for(const code of [r.code,r.code.slice(1)]){
  const c=await scan(code);
  assert.deepEqual(c.calls,['lookup','product']);
  assert(c.apply,r.name);assert.match(c.source.textContent,/Не подтверждено/);
  assert(c.source.textContent.includes(r.size.replace('.',',')));
  assert.equal(c.name.value+c.cat.value,'');assert.equal(c.proposalDrafts.size,0);
  c.apply.click();assert.equal(c.name.value,r.name);assert.equal(c.cat.value,r.cat);
  c.body.value='Тест';c.grade.value='A';c.body.oninput();await c.send.click();
  assert(c.send.disabled);assert.equal(c.submitted.length,0);
  await c.photo(code,'/9j/test');assert(!c.send.disabled);
  await c.photo(code===rows[0].code?rows[1].code:code===rows[0].code.slice(1)?rows[1].code:rows[0].code,'/9j/wrong');
  assert.equal(c.proposalDrafts.get(r.code).image,'/9j/test');assert.equal(c.submitted.length,0);
  await c.send.click();assert.equal(c.submitted.length,1);
  const d=c.submitted[0];assert.equal(d.code,code);assert.equal(d.name,r.name);assert.equal(d.cat,r.cat);
  assert.equal(d.image,'/9j/test');assert(!d.scan&&!d.udtl&&!d.alias&&!d.volume);
 }
 console.log('PASS EAN/GTIN14 explicit proposal, own photo required, mismatch retained, submit intercepted',r.code,r.size)
}
const can='4780051070127';
for(const code of ['4810014020750','4780051070400','4810093012271','4660128251140','4650069362715','4789999999996']){
 const c=await scan(code);
 assert(!c.apply&&c.name.value===''&&c.cat.value===''&&!c.submitted.length&&!c.proposalDrafts.size);
 assert(!c.suggest.hidden||c.panel.hidden===false);
 console.log('PASS manual only',code)
}
for(const opt of [{off:true},{alias:true},{timeout:true},{switch:true},{reject:'category'},{reject:'pending'},
 {reject:'unavailable'},{web:{matches:[{cat:'Вода',name:'Есть в каталоге',code:can}]}},
 {web:{revision:'old'}},{web:{note:'Смесь'}}]){
 const c=await scan(can,opt);
 assert(!c.apply&&!c.proposalDrafts.size&&!c.submitted.length);
 assert.equal(c.cat.value+c.name.value,'');
 if(opt.web?.matches)assert.match(c.info.textContent,/В каталоге есть/);
 console.log('PASS no suggestion',JSON.stringify(opt))
}
const known=await scan(can,{known:{cat:'Вода',name:'Источник',udtl:'0'+can}});
assert.deepEqual(known.calls,['lookup']);assert.deepEqual(known.opened,[['Вода','источник']]);assert(!known.apply);
console.log('PASS existing own card priority via lookup + routeKnown + detail boundary');
for(const race of ['actor','alias','manual','stop','otherCode']){
 const c=await scan(can);
 if(race==='actor')c.appData.accountId='second';
 if(race==='alias')c.redirects.set('Вода:chortoqгазированнаялимон',{name:'Другой',cat:'Вода',id:'другой'});
 if(race==='manual'){c.name.value='Свой ввод';c.name.oninput()}
 if(race==='stop')c.stop();
 if(race==='otherCode'){
  c.apply.click();await c.photo(can,'/9j/fixture');c.body.value='Своё';c.body.oninput();
  await c.lookup('4780051070400');c.suggest.click();
  for(const field of ['textarea','[name=suggestion]','select'])assert.equal(c.panel.querySelector(field).value,'');
  assert.equal(c.panel.querySelector('img').src,undefined);assert(!c.panel.querySelector('.proposal-source').next);
  assert.equal(c.proposalDrafts.get('0'+can).body,'Своё');
 }else{
  c.apply.click();
  assert.equal(c.name.value,race==='manual'?'Свой ввод':'');
  assert.equal(c.proposalDrafts.size,race==='manual'?1:0)
 }
 assert.equal(c.submitted.length,0);
 console.log('PASS late guard',race)
}
const pending=await scan(can);
await pending.photo(can,'/9j/own');
pending.grade.value='B';pending.body.value='Мой отзыв';pending.body.oninput();
await pending.send.click();assert(pending.send.disabled);assert.equal(pending.submitted.length,0);
pending.name.value='Вручную';pending.name.oninput();assert(pending.send.disabled);
pending.cat.value='Вода';pending.cat.onchange();assert(!pending.send.disabled);
await pending.send.click();assert.equal(pending.submitted.length,1);assert.equal(pending.submitted[0].name,'Вручную');
console.log('PASS empty metadata held even with photo + grade + body, manual completion without automatic submit');

const unfinished=await scan(can);
await unfinished.photo(can,'/9j/original');unfinished.grade.value='A';unfinished.body.value='Черновик без подтверждения';unfinished.body.oninput();
assert(unfinished.send.disabled);assert.equal(unfinished.submitted.length,0);
const before=structuredClone(unfinished.proposalDrafts.get('0'+can));
assert.equal(before.name,'');assert.equal(before.cat,'');
assert.equal(before.metadata74Hold.code,'0'+can);assert.equal(before.metadata74Hold.account,'actor');
for(const directResume of [true,false]){
 const resumed=await scan(can,{resume:before,directResume});
 await new Promise(r=>setImmediate(r));
 // Native radio restoration isn't modeled by the VM DOM stub.
 resumed.grade.value=before.grade;resumed.body.oninput();
 assert.equal(resumed.body.value,before.body);assert.equal(resumed.proposalDrafts.get('0'+can).image,before.image);
 assert.equal(resumed.name.value,'');assert.equal(resumed.cat.value,'');
 assert.match(resumed.apply.textContent,/сверены/);resumed.apply.click();await resumed.send.click();
 assert(resumed.send.disabled);assert.equal(resumed.submitted.length,0);
 resumed.name.value='Своё название';resumed.name.oninput();resumed.cat.value='Вода';resumed.cat.onchange();
 assert(resumed.send.disabled);await resumed.send.click();assert.equal(resumed.submitted.length,0);
 resumed.apply.click();assert(!resumed.send.disabled);
 // Reconfirm the exact pair if either field changes; leave photo/body intact.
 resumed.name.value='Другое название';resumed.name.oninput();assert(resumed.send.disabled);
 resumed.apply.click();assert(!resumed.send.disabled);
 assert.equal(resumed.submitted.length,0);
 await resumed.send.click();assert.equal(resumed.submitted.length,1);assert.equal(resumed.submitted[0].name,'Другое название');
 assert.equal(resumed.submitted[0].body,before.body);assert.equal(resumed.submitted[0].image,before.image);
 console.log('PASS marked incomplete draft resume explicit recheck and pair edits',directResume?'direct':'rescan')
}
const filled=await scan(can);
filled.apply.click();await filled.photo(can,'/9j/confirmed');filled.grade.value='B';filled.body.value='Моя подтвержденная запись';filled.body.oninput();
const savedFilled=structuredClone(filled.proposalDrafts.get('0'+can));
const reloadFilled=await scan(can,{resume:savedFilled,directResume:true});
await new Promise(r=>setImmediate(r));reloadFilled.grade.value=savedFilled.grade;reloadFilled.body.oninput();
assert.equal(reloadFilled.name.value,savedFilled.name);assert.equal(reloadFilled.cat.value,savedFilled.cat);assert(reloadFilled.send.disabled);
reloadFilled.apply.click();assert(!reloadFilled.send.disabled);assert.equal(reloadFilled.submitted.length,0);
const wrongActor=await scan(can,{resume:{...savedFilled,metadata74Hold:{...savedFilled.metadata74Hold,account:'other'}},directResume:true});
const wrongCode=await scan(can,{resume:{...savedFilled,metadata74Hold:{...savedFilled.metadata74Hold,code:'04810014018641'}},directResume:true});
const changedCode=await scan('4810014018658',{resume:savedFilled,directResume:true});
const wrongVersion=await scan(can,{resume:{...savedFilled,metadata74Hold:{...savedFilled.metadata74Hold,revision:'old'}},directResume:true});
const switched=await scan(can,{resume:savedFilled,directResume:true});
for(const r of [wrongActor,wrongCode,changedCode,wrongVersion,switched]){
 await new Promise(resolve=>setImmediate(resolve));r.grade.value=savedFilled.grade;r.body.oninput();
 if(r===switched)r.appData.accountId='other';
 const beforeTry=JSON.stringify([...r.proposalDrafts]);
 r.apply.click();assert(r.send.disabled);await r.send.click();assert.equal(r.submitted.length,0);
 assert.equal(JSON.stringify([...r.proposalDrafts]),beforeTry)
}
const legacy={...before};delete legacy.metadata74Hold;
const normal=await scan(can,{resume:legacy,directResume:true});
await new Promise(r=>setImmediate(r));normal.grade.value=legacy.grade;normal.body.oninput();
assert(!normal.apply);assert(!normal.send.disabled);assert.equal(normal.submitted.length,0);
console.log('PASS marked filled draft retained, wrong actor/code/revision held, unmarked legacy behavior unchanged');
if(process.argv[3])writeFileSync(process.argv[3],on,{flag:'wx'});

