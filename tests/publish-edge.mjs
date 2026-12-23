// The real Edge handler and Supabase client, with local-only Auth and RPC.
import {runInNewContext} from 'node:vm';
import {seededProduct,illustrationJPEG} from '../supabase/functions/drink-barcode/seed.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {stripTypeScriptTypes,createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
const config={SUPABASE_URL:'https://mock.test',SUPABASE_ANON_KEY:'test',SUPABASE_SERVICE_ROLE_KEY:'server'};
const origin='https://nigthunter666-max.github.io',endpoint='https://mock.test/functions/v1/publish-rating';
let handler,answer;
const writes=[],files=new Map(),id='1'.repeat(36);
let bucket=false,visible=false,alternate;
globalThis.Deno={env:{get:k=>config[k]},serve:callback=>handler=callback};
const reply=(data,status=200)=>Response.json(data,{status});
globalThis.fetch=async (url,options)=>{
 const req=new Request(url,options),path=new URL(req.url).pathname,who=req.headers.get('authorization');
 if(path==='/auth/v1/user')return who==='Bearer reader'?reply({id:'reader'}):reply({message:'expired'},401);
 if(path.startsWith('/storage/v1/')){
  assert.equal(who,'Bearer server');
  if(path.includes('/udtl-drink-codes-v1/alternates/')){
   assert(path.endsWith('/alternates/'+(record.udtl||record.off.padStart(14,'0'))+'/'+record.sha+'.json'));
   return alternate?reply(alternate):reply({},404)
  }
  if(path.endsWith('/udtl-drink-codes-v1/codes/'+(record.udtl||record.off.padStart(14,'0'))+'.json'))return reply(record);
  if(path==='/storage/v1/object/list/udtl-community-v1')return reply([{name:'3.json'}]);
  if(path.endsWith('/udtl-community-v1/categories/3.json'))return reply({requests:[{name:'Ласси',status:'approved'},{name:'Фреш',status:'pending'}]});
  if(path==='/storage/v1/bucket/udtl-rating-photos-v1')return bucket?reply({public:false}):reply({message:'Bucket not found',statusCode:'404'},400);
  if(path==='/storage/v1/bucket'){assert.equal((await req.json()).public,false);bucket=true;return reply({})}
  if(path==='/storage/v1/object/udtl-rating-photos-v1'&&req.method==='DELETE'){
   for(const key of (await req.json()).prefixes)files.delete(key);
   return reply([])
  }
  const key=path.split('udtl-rating-photos-v1/')[1];
  if(req.method==='GET')return files.has(key)?new Response(files.get(key)):reply({},404);
  assert.equal(req.headers.get('x-upsert'),'false');
  const bytes=Buffer.from(await req.arrayBuffer());
  if(files.has(key))return reply({error:'Already exists'},409);
  files.set(key,bytes);return reply({Key:key})
 }
 assert.equal(who,'Bearer reader');
 const call=await req.json();
 if(path==='/rest/v1/rpc/udtl_xp57')assert.equal(call.catalog_photo,true);
 else assert.equal(path,'/rest/v1/rpc/udtl_tiers21');
 if(call.op==='receipt'||call.op==='edit_existing')return reply({message:'exact_edit_required',code:'P0001'},400);
 if(call.op==='get')return reply({entries20:visible?[{image:id,author:'self'}]:[]});
 if(call.op==='photo')return reply(writes.at(-1).args.image);
 writes.push(call);
 return answer?.()||reply({entries20:[{author:'self'}],...(call.args.request?{committed:{request:call.args.request,code:call.args.code}}:{})})
};
const moduleUrl=new URL('../supabase/functions/publish-rating/index.ts',import.meta.url);
const sdk=pathToFileURL(createRequire(import.meta.url).resolve('@supabase/supabase-js')).href;
const source=readFileSync(moduleUrl,'utf8').replace('npm:@supabase/supabase-js@2.120.0',sdk)
 .replace('../drink-barcode/product.mjs',new URL('../drink-barcode/product.mjs',moduleUrl).href)
 .replace('../drink-duplicates/reports.mjs',new URL('../drink-duplicates/reports.mjs',moduleUrl).href);
const {publisher}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const fields={name:'Мандарин',cat:'Лимонады',grade:'C',body:'Очень быстро приедается.\nВторую не возьму.',
 taste:{sweetness:3,acidity:2,intensity:5,finish:1}};
const jpeg=Buffer.alloc(4567,39);
jpeg.set([255,216,255]);
const record={cat:fields.cat,name:fields.name,off:'4006381333931',sha:createHash('sha256').update(jpeg).digest('hex')};
let serial=100;
async function send(entry=fields,file=jpeg,who='reader',site=origin){
 const form=new FormData();
 form.append('photo',new Blob([file],{type:'image/jpeg'}),'drink.jpg');
 if(entry.request)form.append('preview',new Blob([jpeg.subarray(0,4567)],{type:'image/jpeg'}),'preview.jpg');
 form.append('entry',JSON.stringify({code:record.off,request:String(serial++).padStart(32,'0'),account:'reader',...entry}));
 return handler(new Request(endpoint,{method:'POST',headers:{origin:site,authorization:'Bearer '+who},body:form}))
}
assert.equal((await handler(new Request(endpoint,{method:'OPTIONS',headers:{origin}}))).status,204);
assert.equal((await send(fields,jpeg,'expired')).status,401);
assert.equal((await send(fields,jpeg,'reader','https://other.test')).status,403);
assert.equal((await send({...fields,grade:'E'})).status,400);
for(const bad of [null,{},[],{...fields.taste,finish:0},{...fields.taste,acidity:6},
 {...fields.taste,intensity:'4'},{...fields.taste,extra:3},{...fields.taste,sweetness:1.5}]){
 assert.equal((await send({...fields,taste:bad})).status,400)
}
assert.equal((await send(fields,Buffer.alloc(16))).status,400);
assert.equal((await send(fields,Buffer.alloc(517501))).status,413);
assert.equal((await send(fields,Buffer.alloc(665001))).status,413);
assert.equal(writes.length,0);
for(const change of [{code:''},{name:'Подмена'},{cat:'Энергетики'},{account:'other'}])
 assert.equal((await send({...fields,...change})).status,403);
const edited=Buffer.from(jpeg);edited[100]=42;
assert.equal((await send(fields,edited)).status,403);
assert.equal(writes.length,0);
const ok=await send({...fields,op:'hide',author:'other'});
assert.equal(ok.status,200);
assert.deepEqual(await ok.json(),{data:{entries20:[{author:'self'}]}});
const marked=Buffer.from(writes[0].args.image,'base64');
assert.equal(marked.subarray(6,13).toString(),'UDTL59:');
assert.equal(marked.subarray(77,95).toString(),':OFF:'+record.off);
assert.deepEqual(marked.subarray(-(jpeg.length-2)),jpeg.subarray(2));
assert.deepEqual(writes,[{op:'save',args:{...fields,code:'04006381333931',image:marked.toString('base64')}}]);
const reasons=['bad_entry','invalid_category','invalid_taste','scan_required','invalid_catalogue','unconfirmed'];
for(const [message,label] of [...reasons.map(m=>[m,m]),['private data in exception','rejected'],['invalid_taste: private row','rejected']]){
 answer=()=>reply({message,code:'P0001',details:'private row'},400);
 assert.deepEqual(await (await send()).json(),{status:400,error:{code:'P0001',message:label}})
}
answer=()=>{throw Error('offline')};
const failed=await (await send()).json();
assert.equal(failed.status,0);
assert.equal(writes.length,4+reasons.length);
const baseline=writes.length;
console.log('PASS publish-rating auth, size, JPEG byte identity, caller permissions, redaction and no write retries');

answer=null;files.clear();
const pending={...fields,account:'reader',request:'1'.repeat(32)};
assert.equal((await send({...pending,account:'outsider'})).status,403);
const concurrent=await Promise.all([send(pending),send(pending)]);
assert(concurrent.every(r=>r.status===200));
assert.equal(files.size,1);assert.equal(writes.length,baseline+1);
assert(writes.at(-1).args.image.length<10000);
assert.equal(Buffer.from(writes.at(-1).args.image,'base64').subarray(6,13).toString(),'UDTL59:');
const view=()=>handler(new Request(endpoint,{method:'POST',headers:{origin,authorization:'Bearer reader','Content-Type':'application/json'},body:JSON.stringify({id,op:'original',path:'forged'})}));
assert.equal((await view()).status,404);
visible=true;
assert.deepEqual(Buffer.from(await (await view()).arrayBuffer()),jpeg);
assert.equal((await (await send(pending)).json()).replay,true);
assert.equal(writes.length,baseline+1);
answer=()=>reply({message:'bad_category',code:'P0001'},400);
await send({...pending,request:'2'.repeat(32)});
assert.equal(files.size,1);
answer=()=>{throw Error('offline')};
const lost={...pending,request:'3'.repeat(32)};
await send(lost);await send(lost);
assert.equal(writes.length,baseline+3);
assert.equal(files.size,2);
console.log('PASS private originals, thumbnails, concurrent submissions, lost replies, refusals and hidden photos')

answer=null;
const extra={...pending,cat:'Вода',name:'[UDTL2:Фреш] Апельсин',request:'4'.repeat(32)};
Object.assign(record,{cat:'Фреш',name:'Апельсин'});
assert.equal((await (await send(extra)).json()).error.message,'bad_category');
assert.equal(writes.length,baseline+3);
Object.assign(record,{cat:'Ласси',name:'Манго'});
assert.equal((await send({...extra,name:'[UDTL2:Ласси] Манго'})).status,200);
assert.equal(writes.length,baseline+4);
console.log('PASS approved dynamic category and rejection before upload for unapproved category')
Object.assign(record,{cat:'Газированные напитки',name:'Милкис'});
assert.equal((await send({...fields,name:'[UDTL1:G] Милкис'})).status,200);
assert.equal(writes.at(-1).args.name,'[UDTL1:G] Милкис');
console.log('PASS required GTIN, names, categories, catalogue image digest, storage category aliases')
assert.equal((await send({...fields,cat:record.cat,name:record.name,xp:true})).status,200);
assert.equal(writes.at(-1).catalog_photo,true);
console.log('PASS imported images keep their source and do not award personal photo XP')
Object.assign(record,{cat:'Лимонады',name:'Черноголовка Газированный напиток &quot;Мандарин&quot;',off:'4602441021116'});
const corrected={...fields,cat:'Лимонады',name:'[UDTL1:G] Черноголовка «Мандарин»'};
assert.equal((await send({...corrected,name:'[UDTL1:G] Черноголовка «Вишня»'})).status,403);
assert.equal((await send(corrected)).status,200);
assert.equal(writes.at(-1).args.name,corrected.name);
const previous=record.name;
Object.assign(record,{cat:'Газированные напитки',name:'Черноголовка «Мандарин»'});
assert.equal((await send({...fields,name:previous,xp:true})).status,200);
assert.equal(writes.at(-1).args.name,previous);
assert.equal(writes.at(-1).args.code,'04602441021116');
assert.deepEqual(writes.at(-1).args.taste,fields.taste);
console.log('PASS publishing a corrected label against the original pinned product without relaxing flavour validation')
delete record.off;
record.udtl='04006381333931';
assert.equal((await send({...corrected,code:record.udtl},edited)).status,403);
assert.equal((await send({...corrected,code:record.udtl,xp:true})).status,200);
const comment=Buffer.from(writes.at(-1).args.image,'base64').subarray(77,97).toString();
assert.equal(comment,':UDTL:'+record.udtl);
assert.equal(writes.at(-1).catalog_photo,true);
console.log('PASS approved UDTL JPEG pin and correct attribution')
const legacy={...corrected,code:record.udtl,xp:true};
delete legacy.taste;
assert.equal((await send(legacy)).status,200);
assert.deepEqual(Object.keys(writes.at(-1).args).sort(),['body','cat','grade','image','name']);
assert.equal(writes.at(-1).catalog_photo,true);
console.log('PASS previous client keeps the original catalogue arguments during rollout')
assert.equal((await send({...legacy,tasteOptional:true})).status,200);
assert.deepEqual(Object.keys(writes.at(-1).args).sort(),['body','cat','code','grade','image','name']);
assert.equal(writes.at(-1).args.code,record.udtl);
assert.equal((await send({...legacy,tasteOptional:true,taste:{finish:3}})).status,400);
console.log('PASS verified GTIN without scores, no partial scores or capability flags sent to the RPC')

const white=readFileSync(new URL('./fixtures/catalogue/4600494666612.jpg',import.meta.url));
Object.assign(record,{name:'Adrenaline Rush Zero Sugar',cat:'Энергетики',udtl:'04600494699481',label:'4600494666612',
 sha:createHash('sha256').update(white).digest('hex')});
const zero={...fields,cat:record.cat,name:record.name,code:'4600494699481',xp:true};
assert.equal((await send({...zero,name:'Adrenaline Rush'},white)).status,403);
assert.equal((await send(zero,jpeg)).status,403);
assert.equal((await send(zero,white)).status,200);
assert.equal(Buffer.from(writes.at(-1).args.image,'base64').subarray(77,97).toString(),':UDTL:'+record.udtl);
assert.equal(writes.at(-1).catalog_photo,true);
console.log('PASS Zero alternative GTIN, verified white can, rejection of a classic rating and a different photo')

// Exercise the actual browser reader against the JPEG returned by the
// publisher. The local demo normally stores the original, unmarked image.
const page=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const readArt=runInNewContext(page.slice(page.indexOf('function isIllustration('),page.indexOf('async function publishPhoto('))+';isIllustration',{atob});
assert.equal(readArt(writes.at(-1).args.image),false);
const fallback=illustrationJPEG({art:'energy',udtl:record.udtl},true);
assert.equal((await send(zero,fallback)).status,403);
alternate={sha:createHash('sha256').update(fallback).digest('hex')};
assert.equal((await send(zero,fallback)).status,200);
assert.equal(readArt(writes.at(-1).args.image),true);
assert.equal((await send(zero,illustrationJPEG({art:'energy',udtl:'04600494666681'},true))).status,403);
assert.equal((await send(zero,white)).status,200);
alternate=undefined;
console.log('PASS only the exact secondary pin is valid, primary photo still accepted');
const small=await seededProduct('04600494666681');
const illustration=illustrationJPEG(small);
delete record.label;
Object.assign(record,small,{sha:createHash('sha256').update(illustration).digest('hex')});
const code='4600494666681';
assert.equal((await send({...zero,code},white)).status,403);
const another=illustrationJPEG(await seededProduct('04600494521218'));
assert.equal((await send({...zero,code},another)).status,403);
assert.equal((await send({...zero,code},illustration)).status,200);
assert.equal(readArt(Buffer.from(illustration).toString('base64')),true);
assert.equal(readArt(writes.at(-1).args.image),true);
assert.equal(writes.at(-1).catalog_photo,true);
console.log('PASS distinct illustrated GTIN, publisher pin, attribution before and after the JPEG signature')
// An OFF record previously registered as an energy drink must still pass
// all photo, name and GTIN checks under its corrected category.
for(const k of Object.keys(record))delete record[k];
Object.assign(record,{off:'54492653',cat:'Энергетики',name:'Coca-Cola Company Powerade Ледяная буря',
 sha:createHash('sha256').update(jpeg).digest('hex')});
const sports={...fields,name:record.name,cat:'Спортивные напитки'};
assert.equal((await send({...sports,cat:'Соки'})).status,403);
assert.equal((await send(sports,another)).status,403);
assert.equal((await send(sports)).status,200);
assert.equal(writes.at(-1).args.cat,sports.cat);
console.log('PASS corrected Powerade binding retains GTIN, photo and category enforcement');

// No live resolver. Real Edge handler and SDK, synthetic authority and HTTP.
const ordinary=handler;
const expected={code:'04006381333931',name:fields.name,cat:fields.cat,photoSha:record.sha,
 revision:4,source:'reviewed_seed',approved:true};
Object.assign(record,{off:'4006381333931',name:fields.name,cat:fields.cat,revision:4,review:true});
const first={...fields,xp:true,bindingRevision:4,revision:999,source:'moderated',approved:true};
answer=undefined;
assert.equal((await send(first)).status,200);
assert(!('revision' in writes.at(-1).args));
let decision=null;
const lookups=[];
handler=publisher(async code=>{lookups.push(code);return decision});
async function blocked(input,tag='product_mismatch'){
 const count=writes.length,size=files.size;
 const res=await send(input);
 assert.equal(res.status,403);
 assert.deepEqual(await res.json(),{error:tag});
 assert.equal(writes.length,count);
 assert.equal(files.size,size)
}
visible=true;
assert.deepEqual(Buffer.from(await (await view()).arrayBuffer()),jpeg);
visible=false;
assert.equal((await view()).status,404);
for(const bindingRevision of [undefined,null,0,-1,4.1,'4',Number.MAX_SAFE_INTEGER+1])
 await blocked({...first,bindingRevision},'scan_required');
await blocked({...first,xp:false},'scan_required');
assert.equal(lookups.length,0);
await blocked(first);
for(const diff of [{source:'off'},{source:'historical'},{approved:false},{revision:5},
 {cat:'Вода'},{name:fields.name+' Zero'},{code:'04600494223013'},{photoSha:'0'.repeat(64)}]){
 decision={...expected,...diff};
 await blocked(first)
}
assert(lookups.length>0&&lookups.every(x=>x===expected.code));
for(const source of ['reviewed_seed','verified_retail','moderated']){
 decision={...expected,source};
 const req={...first,request:String(serial++).padStart(32,'0')};
 if(source==='moderated'){delete req.taste;req.tasteOptional=true}
 const count=writes.length;
 const res=await send(req);
 assert.equal(res.status,200);
 assert((await res.json()).data.entries20);
 assert.equal(writes.at(-1).args.revision,4);
 assert.equal(writes.at(-1).args.code,expected.code);
 assert(!('source' in writes.at(-1).args));
 assert(!('bindingRevision' in writes.at(-1).args));
 const retry=await send(req);
 assert.equal(retry.status,503);
 assert.deepEqual(await retry.json(),{error:'unconfirmed'});
 assert.equal(writes.length,count+1)
}
for(const message of ['revision_required','binding_required','identity_hold','exact_edit_required']){
 const count=writes.length,size=files.size;
 answer=()=>reply({code:'P0001',message,details:'private'},400);
 const res=await send(first);
 assert.equal(res.status,403);
 assert.deepEqual(await res.json(),{error:'product_mismatch'});
 assert.equal(writes.length,count+1);
 assert.equal(files.size,size)
}
const uncertain={...first,request:String(serial++).padStart(32,'0')};
const sent=writes.length,stored=files.size;
answer=()=>reply({code:'P0001',message:'revision_required'},503);
assert.equal((await (await send(uncertain)).json()).status,503);
assert.equal(files.size,stored+1);
assert.equal((await send(uncertain)).status,503);
assert.equal(writes.length,sent+1);
handler=publisher(async()=>{throw Error('unavailable')});
const last=writes.length;
assert.equal((await send(first)).status,503);
assert.equal(writes.length,last);
handler=ordinary;
console.log('PASS opt-in binding CAS transport, unknown origin, digest, old client, replay and RPC refusal');
