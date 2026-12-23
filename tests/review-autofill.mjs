// Node VM exercises the checkout's handlers. No browser, network, storage or account.
import assert from 'node:assert/strict';
import {Script,runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {read} from '../scanner/v2/reader.mjs';
import {exactCodes} from '../scanner/catalogue.mjs';
const file=s=>new URL('../'+s,import.meta.url);
const html=readFileSync(file('index.html'),'utf8');
new Script(html.split('<script>').pop().split('</script>')[0]);
function part(a,b){
 const i=html.indexOf(a),j=html.indexOf(b,i);
 assert(i>=0&&j>i,a);return html.slice(i,j)
}
const source=part('function barcodeValue(','async function barcodeRequest(')+
 part('const proposalCode=','const proposalReady=')+
 part('function photoPreview(','// Resize and re-encode')+
 part('function proposalLabel(','async function reviewMisses(')+
 part('const classicPacks=','function checkScanSnapshot(')+
 part('async function resolveDrink(','let decoder;')+
 part('function editorMarkup(','function form(product,');
const code='4006381333931',row={code,name:'Тест Лайм 330 мл',cat:'Лимонады'};
const blank={value:'',isConnected:true,replaceChildren(){},scrollIntoViewIfNeeded(){},scrollIntoView(){},addEventListener(){}};
function open({resume,id=code,known,scanned,reason='no_photo'}={}){
 const nodes={},el=k=>nodes[k]??={...blank};
 const input={...blank,hasAttribute:()=>false},dialog={open:true,classList:{contains:()=>false},querySelector:el,addEventListener(){}};
 Object.assign(el('#package-request'),{querySelector:el,querySelectorAll:()=>[input],dataset:{}});
 const img=el('img');
 Object.assign(img,{getAttribute:()=>img.src,removeAttribute:()=>img.src='',after(){},naturalWidth:600,naturalHeight:300,
  async decode(){if(img.src.endsWith('broken'))throw Error('decode')}});
 el('.photo-light').querySelector=()=>el('toggle');
 const account={accountId:88},saved=[],posts=[],result=Promise.withResolvers();
 const ctx={appData:account,me:'mine',lifetime:new AbortController(),keyboardAction:false,
  decoder:Promise.resolve({read}),esc:v=>v??'',cameraIcon:'',galleryIcon:'',photoLightControl:'',letters:'SAB',tones:[],
  categories:['Лимонады','Энергетики','Молоко'],approvedNames:new Set(),packageName:n=>n,
  canonical:(cat,name)=>({cat,name}),proposalDrafts:new Map(),saveProposal:d=>saved.push(d),
  document:{createElement:()=>({setAttribute(){}})},photoQuality:()=>'',publicationKey:()=>1,checkWebsiteCodes:()=>result.promise,
  key:s=>s,clearTimeout,showCandidates(){},candidateLabels:()=>[],setTimeout(){},
  submitProposal:async d=>{posts.push(d);return {status:'pending'}},$:()=>null,
  drinkById:(groups,cat,id)=>groups[id],retainedXP:()=>new Set(),drinkKey:(c,i)=>c+i,
  drafts:new Map(),artworkTag:()=>null,isIllustration:()=>false,picture:()=>'',chevron:'',glyph:()=>'',barsIcon:'',
  state:{},xpRates:{},gradePoints:()=>0,forecast:()=>'',editorRemoval:()=>'',back:()=>'',ratingTime:()=>1};
 runInNewContext(source,ctx);
 let preview;const actual=ctx.photoPreview;ctx.photoPreview=root=>preview=actual(root);
 ctx.preparePhoto=async (f,signal,o)=>{assert(o.inspectCode);return {original:f.image,code:await ctx.proposalPhotoCode(f.ctx)}};
 ctx.requestDrink(dialog,id,{},()=>assert.fail('unexpected lookup'),reason,resume,known,scanned);
 const pick=async (pixels,image='jpg')=>{
  input.files=[{type:'image/png',image,ctx:{canvas:pixels,getImageData:()=>pixels}}];await input.onchange()
 };
 return {ctx,el,dialog,account,preview,pick,saved,posts,
  answer:async (hit=row,note)=>{result.resolve({matches:[hit],note});await new Promise(setImmediate)},
  title:el('[name=suggestion]'),cat:el('select'),body:el('textarea'),send:el('button.primary'),status:el('[role=status]')}
}
for(const action of ['manual','clear','category','switch','close','abort','detach','draft','late']){
 const t=open({resume:action==='draft'?{body:'Сохранён',cat:'Молоко'}:undefined});
 if(action==='manual'||action==='clear'){
  t.title.value='Zero';t.title.oninput();
  if(action==='clear'){t.title.value='';t.title.oninput()}
 }
 if(action==='category'){t.cat.value='Молоко';t.cat.onchange()}
 if(action==='switch')t.account.accountId++;
 if(action==='close')t.dialog.open=false;
 if(action==='abort')t.ctx.lifetime.abort();
 if(action==='detach')t.send.isConnected=false;
 if(action==='late'){t.body.value='Сохранить текст';t.body.oninput()}
 await t.answer();
 assert.equal(t.title.value,action==='manual'?'Zero':action==='late'?row.name:'',action);
 assert.equal(t.cat.value,['category','draft'].includes(action)?'Молоко':action==='late'?row.cat:'',action);
 if(action==='late')assert.equal(t.saved.at(-1).body,'Сохранить текст');
 assert.equal(t.posts.length,0)
}
for(const r of [null,{...row,code:'4600494223013'}, {...row,code:'4006381333932'}, {...row,cat:'?'},{...row,name:'<b>'}]){
 const t=open();await t.answer(r);assert(!t.title.value&&!t.cat.value)
}
const noRow=open({scanned:{name:row.name,cat:row.cat}});await noRow.answer(null);
assert.equal(noRow.title.value,row.name);assert.match(noRow.el('.proposal-source').textContent,/Неподтверждённая/);
for(const reason of ['category','excluded','not_found','unverified']){
 const held=open({reason,known:row});assert(!held.title.value&&!held.cat.value)
}
const stale=open();let choose;
stale.ctx.showCandidates=(_,hits,fn)=>{choose=fn};
stale.title.value='Название';stale.title.oninput();
const before=stale.saved.length;stale.account.accountId++;
choose({label:'Чужой',group:row.cat});stale.body.oninput();stale.title.oninput();
assert.equal(stale.saved.length,before);assert.equal(stale.title.value,'Название');
const dry=open();await dry.answer(row,'Сухая смесь');assert(!dry.title.value);
const catalogue=JSON.parse(readFileSync(file('supabase/functions/drink-barcode/catalogue.json')));
const [original,zero,cream,conflict]=await exactCodes(catalogue,['4600494223013','4600494699481','4650069362715','4600494663260']);
assert(original&&zero&&original.name!==zero.name);assert.equal(cream,null);assert.equal(conflict,null);
assert.equal(zero.name,'Adrenaline Rush Zero Sugar');
const conflictCheck=open().ctx;
assert.equal(conflictCheck.proposalLabel(original.code,original,zero),null);
assert.equal(conflictCheck.proposalLabel(original.code,original,{...original,cat:'Молоко'}),null);
assert.equal(conflictCheck.proposalLabel(original.code,original,original).name,original.name);
for(const r of [original,zero]){
 const t=open({id:r.code,known:r});assert.equal(t.title.value,r.name);assert.equal(t.cat.value,r.cat);
 assert(!t.saved.length);assert(!t.posts.length)
}
const t=open();await t.answer();
assert.equal(t.title.value,row.name);assert.equal(t.cat.value,row.cat);
assert(t.el('details').open);assert.equal(t.saved.length,0);
const legacy={cat:'Энергетики',name:'Adrenaline Rush Оригинальный.',id:'adrenalinerushоригинальный',ratings:[{author:'mine',image:'',grade:'A',body:'Отзыв'}]};
const record={id:'adrenalinerush',cat:legacy.cat,name:'Adrenaline Rush'};
assert.equal(t.ctx.routeKnown(original.code,record,{[legacy.id]:legacy},{}),legacy);
const own=t.ctx.editorMarkup({...legacy,d:legacy},1).html;
assert(own.includes(legacy.name)&&own.includes('Изменить оценку'));
Object.assign(t.ctx,{all:{},save:async op=>{assert.equal(op,'get');return {}},shell:{isConnected:true},
 readSnapshot:s=>s,applySnapshot:()=>true,myRating:()=>null,barcodeRequest:async id=>({...record,udtl:id.padStart(14,'0'),off:''})});
await assert.rejects(t.ctx.resolveDrink(original.code,{}),e=>e.message==='no_photo'&&e.scannedLabel.name===record.name);
t.ctx.all={[legacy.id]:legacy};
const routed=await t.ctx.resolveDrink(original.code,{});
assert.equal(routed.name,legacy.name);assert.equal(routed.d,legacy);
const immutable=t.ctx.editorMarkup({...record,code:original.code},2).html;
assert(immutable.includes('<h2>Adrenaline Rush</h2>')&&immutable.includes('Энергетики')&&!immutable.includes('name="suggestion"'));
console.log('PASS editable exact suggestion, stale actor/draft/manual guards, own raw title and fixed card, no automatic post');
// Pause decode after src has changed. The detached handler must neither
// commit the candidate nor start work when another old change event arrives.
for(const mode of ['actor','abort','close']){
 const ui=open({known:null}),img=ui.el('img');
 await ui.preview.replace({original:'old',corrected:'old-light'},()=>true);
 const before=img.src,entered=Promise.withResolvers(),release=Promise.withResolvers();
 let prepared=0,decoded=0;
 ui.ctx.preparePhoto=async()=>{prepared++;return {original:'new'}};
 img.decode=async()=>{decoded++;entered.resolve();await release.promise};
 const pending=ui.pick(null);
 await entered.promise;
 assert.notEqual(img.src,before);assert.equal(ui.preview.value,'old-light');
 if(mode==='actor')ui.account.accountId++;
 if(mode==='abort')ui.ctx.lifetime.abort();
 if(mode==='close')ui.dialog.open=false;
 release.resolve();await pending;
 assert.equal(img.src,before);assert.equal(ui.preview.value,'old-light');
 assert.equal(ui.preview.toggle.checked,true);
 ui.preview.toggle.checked=false;assert.equal(ui.preview.value,'old');
 await ui.pick(null);
 assert.equal(prepared,1);assert.equal(decoded,1);
 assert.equal(ui.posts.length+ui.saved.length,0)
}
console.log('PASS actor/abort/close while decoding, original and corrected pair restored, no stale preparation');
if(process.argv.includes('--pixels')){
 // Optional ImageMagick fixture unpacking only. ZXing runs on actual pixels.
 function pixels(name){
  const f=fileURLToPath(file('tests/fixtures/'+name+'.png'));
  const [width,height]=execFileSync('identify',['-format','%w %h',f]).toString().split(' ').map(Number);
  const data=new Uint8ClampedArray(execFileSync('convert',[f,'-depth','8','rgba:-'],{maxBuffer:10000000}));
  return {width,height,data}
 }
 for(const n of ['ean13','qr-gs1-prefix','matrix-gs1-marking']){
  await t.pick(pixels(n),n);
  assert.match(t.status.textContent,/совпадает/,n);
  assert.equal(t.saved.at(-1).code,code);assert.equal(t.saved.at(-1).image,n)
 }
 const count=t.saved.length;
 await t.pick(pixels('4600494223013'),'other');
 assert.match(t.status.textContent,/другой код/);assert.equal(t.preview.value,'matrix-gs1-marking');assert.equal(t.saved.length,count);
 for(const p of [pixels('qr-gs1-conflict'),pixels('matrix-gs1-conflict'),{width:64,height:64,data:new Uint8ClampedArray(16384).fill(255)}]){
  const u=open({known:null});await u.pick(p);
  assert.match(u.status.textContent,/Проверь/);assert(!u.title.value&&!u.cat.value);assert(!u.posts.length)
 }
 assert.equal(t.posts.length,0);
 t.title.value='Ручная правка';t.title.oninput();
 const prior=t.saved.at(-1),src=t.el('img').src;
 await t.pick(pixels('ean13'),'broken');
 assert.match(t.status.textContent,/Прежнее фото сохранено/);
 assert.equal(t.el('img').src,src);assert.equal(t.saved.at(-1),prior);assert.equal(t.preview.value,prior.image);
 t.ctx.preparePhoto=async()=>{throw Error('size')};await t.pick(null);
 assert.equal(t.el('img').src,src);assert.equal(t.saved.at(-1),prior);
 t.body.value='Дописан отзыв';t.body.oninput();
 assert.equal(t.saved.at(-1).name,'Ручная правка');assert.equal(t.saved.at(-1).code,code);assert.equal(t.saved.at(-1).image,prior.image);
 for(const pair of [[original,zero],[zero,original]]){
  const data=new Uint8ClampedArray(execFileSync('convert',[
   ...pair.flatMap(r=>['(',fileURLToPath(file('tests/fixtures/'+r.code+'.png')),'-resize','300x294!',')']),
   '+append','-depth','8','rgba:-'].map(s=>s.trim())));
  assert.equal(data.length,600*294*4);
  const u=open({id:zero.code,known:zero});
  await u.pick({width:600,height:294,data});
  assert.match(u.status.textContent,/упаковку проверит модератор|Не удалось однозначно прочитать код|другой код/);
  assert.equal(u.title.value,zero.name);assert.equal(u.posts.length,0);
  console.log(pair.map(r=>r.code),u.status.textContent)
 }
 console.log('PASS failure before preview and failed decode preserve photo, fields and code');
 console.log('PASS EAN-13 / GS1 QR / DataMatrix, wrong replacement, conflicting identifiers and blank image')
}
