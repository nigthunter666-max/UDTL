// Node 24, @supabase/supabase-js 2.120.0. All requests terminate at the in-memory service below.
import {stripTypeScriptTypes,createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const keys={SUPABASE_URL:'https://mock.test',SUPABASE_ANON_KEY:'test-anon',SUPABASE_SERVICE_ROLE_KEY:'test-service'};
let serve,moderator=false,coverOwner=false;
const storage=new Set(),rpc=[],tasks=[],tracked=[],decisions=[];
let failPin=false,failAlert=false;
const alerts=new Set();
globalThis.EdgeRuntime={waitUntil:promise=>tasks.push(promise)};
async function flush(){await Promise.all(tasks.splice(0))}
globalThis.Deno={env:{get:k=>keys[k]},serve:callback=>{serve=callback}};
const media=new Map(),entry={author:'self',name:'Тест',cat:'Вода',image:'a'.repeat(36)};
const bucket='udtl-drink-codes-v1',catalogue='udtl-catalogue-v1';
const reply=(data,status=200)=>Response.json(data,{status});
globalThis.fetch=async (url,options)=>{
 const req=new Request(url,options),path=new URL(req.url).pathname;
 const token=req.headers.get('authorization');
 if(path==='/rest/v1/rpc/udtl_bot94'||path==='/rest/v1/rpc/udtl_hub94'){
  const {actor,action,args}=await req.json();
  if(action==='track')tracked.push({actor,...args});
  if(action==='enqueue'&&args.topic==='product'){
   alerts.add(args.ticket);
   if(failAlert)return reply({message:'lost response'},400)
  }
  return reply({status:'ok',owner:coverOwner})
 }
 if(path==='/rest/v1/rpc/udtl_product_review'||path==='/rest/v1/rpc/udtl_proposal_inbox'){
  assert.equal(token,'Bearer test-service');
  const {actor,action,args}=await req.json();
  assert.equal(actor,'person');
  const original=decisions.find(d=>d.code===args.code);
  if(action==='lookup')return reply(original?{udtl:args.code,name:original.name,cat:original.cat,sha:original.sha}:{});
  if(action==='catalogue')return reply({items:decisions.map(({code,cat,name})=>({code,cat,name}))});
  if(action==='labels'){assert(coverOwner);return reply({items:{}})}
  assert.equal(action,'decide');assert.equal(args.decision,'approve');
  assert(coverOwner);
  if(!original)decisions.push(args);
  const {cat,name}=original||args;
  return reply({status:'approved',cat,name})
 }
 if(path==='/rest/v1/rpc/udtl_owner_alert')return reply({items:[]});
 if(path==='/rest/v1/rpc/udtl_photo_events'){
  assert.equal(token,'Bearer client');
  assert.deepEqual(await req.json(),{seen_ids:[coverId]});
  return reply({items:[{id:coverId,code:'04680232932629',outcome:'approved',seen:true}]})
 }
 if(path==='/auth/v1/user'&&token==='Bearer client')return reply({id:'person'});
 if(new URL(req.url).hostname==='world.openfoodfacts.org'){
  assert.equal(token,null);
  const code=path.split('/').pop().split('.')[0];
  if(code==='4690363226269')return reply({status:0});
  return reply({status:1,product:{code,product_name:'Тест',categories_tags:['en:waters'],
   image_front_url:'https://images.openfoodfacts.org/images/products/'+code+'/front_ru.24.400.jpg'}})
 }
 if(new URL(req.url).hostname==='images.openfoodfacts.org'){
  assert.equal(token,null);
  const jpeg=readFileSync(new URL('./fixtures/catalogue/4600494223013.jpg',import.meta.url));
  return new Response(jpeg,{headers:{'content-type':'image/jpeg'}})
 }
 if(path==='/rest/v1/rpc/udtl_tiers21'){
  assert.equal(token,'Bearer client');
  return reply({mod:moderator,entries20:[]})
 }
 if(token!=='Bearer test-service')throw Error('wrong session');
 if(path==='/rest/v1/rpc/udtl_published_covers'){
  assert.deepEqual(await req.json(),{reviewer:'person',after_code:''});
  return reply(coverOwner?{items:[{code:'04680232932629',image:shot}]}:{error:'forbidden'})
 }
 if(path==='/rest/v1/rpc/udtl_submit_cover'){
  const body=await req.json();
  assert.deepEqual(Object.keys(body).sort(),['actor','gtin','photo']);
  const {actor,gtin,photo}=body;
  assert.equal(actor,'person');assert.equal(gtin,'04680232932629');
  assert.ok(photo.startsWith('/9j/'));
  return reply(coverOwner?{status:'published',image:photo,points:50,xpBonus:50,photoCount:1}:{status:'pending'})
 }
 if(path==='/rest/v1/rpc/udtl_replace_cover'){
  const {actor,expected,photo}=await req.json();
  assert.equal(actor,'person');assert.equal(expected,'a'.repeat(64));
  return reply({status:'replaced',image:photo,revision:'b'.repeat(64)})
 }
 if(path==='/rest/v1/rpc/udtl_review_cover'||path==='/rest/v1/rpc/udtl_decide_cover'){
  const {reviewer,decision,request_id}=await req.json();
  assert.equal(reviewer,'person');assert.equal(moderator,true);
  if(!coverOwner)return reply({error:'forbidden'});
  if(decision==='queue')return reply({items:[{id:coverId,code:'04680232932629',image:shot}]});
  assert.equal(request_id,coverId);
  return reply({status:decision==='approve'?'approved':'rejected'})
 }
 if(path==='/rest/v1/rpc/udtl_barcode_misses'){
  const {op,args}=await req.json();
  rpc.push({op,args});
  if(op==='list')return reply([{code:'04690363226269',reason:'not_found',hits:1,day:'2026-12-16'}]);
  return reply(op==='next'?[]:{})
 }
 if(path.startsWith('/storage/v1/bucket/'))return storage.has(path.split('/').pop())?reply({public:false}):reply({message:'Bucket not found',statusCode:'404'},400);
 if(path==='/storage/v1/bucket'&&req.method==='POST'){
  const {public:pub,id}=await req.json();assert.equal(pub,false);assert([bucket,catalogue].includes(id));storage.add(id);return reply({name:id})
 }
 if(path.startsWith('/storage/v1/object/')){
  if(path.endsWith('/list/'+catalogue)){
   const {prefix}=await req.json();
   assert.equal(prefix,'pending');
   return reply([...media.keys()].filter(k=>k.startsWith(catalogue+'/pending/')).map(k=>({name:k.split('/').at(-1)})))
  }
  if(req.method==='DELETE'){
   for(const prefix of (await req.json()).prefixes)media.delete(catalogue+'/'+prefix);
   return reply([])
  }
  const id=path.split('/object/')[1].replace(/^authenticated\//,'');
  if(req.method==='GET'){
   if(!storage.has(id.split('/')[0]))return reply({message:'Bucket not found',statusCode:'404',code:'NoSuchBucket'},400);
   if(!media.has(id))return reply({message:'Object not found',statusCode:'404',code:'NoSuchKey'},400);
   return reply(media.get(id));
  }
  assert.equal(req.headers.get('x-upsert'),'false');
  if(failPin&&id.startsWith(bucket+'/codes/'))return reply({message:'cache offline'},400);
  if(media.has(id))return reply({error:'Already exists'},409);
  media.set(id,await req.json());return reply({Id:id,Key:id})
 }
 throw Error('unhandled '+path)
};
const moduleUrl=new URL('../supabase/functions/drink-barcode/index.ts',import.meta.url);
const sdk=pathToFileURL(createRequire(import.meta.url).resolve('@supabase/supabase-js')).href;
const source=readFileSync(moduleUrl,'utf8')
 .replace('../_shared/moderation.mjs',new URL('../_shared/moderation.mjs',moduleUrl).href)
 .replace('npm:@supabase/supabase-js@2.120.0',sdk)
 .replace('npm:jpeg-js@0.4.4',pathToFileURL(createRequire(import.meta.url).resolve('jpeg-js')).href)
 .replace('./storage.mjs',new URL('./storage.mjs',moduleUrl).href)
 .replace('./registry.mjs',new URL('./registry.mjs',moduleUrl).href);
await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const preflight=origin=>serve(new Request('https://mock.test/functions/v1/drink-barcode',{method:'OPTIONS',headers:{origin}}));
const version=await preflight('https://nigthunter666-max.github.io');
assert.equal(version.status,204);
assert.equal(version.headers.get('x-udtl-catalogue'),(await import('../supabase/functions/drink-barcode/seed.mjs')).catalogueRevision);
assert.equal(await version.text(),'');
const denied=await preflight('https://other.invalid');
assert.equal(denied.status,403);
assert.equal(denied.headers.get('x-udtl-catalogue'),null);
assert.equal(rpc.length,0);
const send=async(op,code,extra={})=>{
 const req=new Request('https://mock.test/functions/v1/drink-barcode',{method:'POST',headers:{origin:'https://nigthunter666-max.github.io',authorization:'Bearer client','content-type':'application/json'},body:JSON.stringify({op,code,photo:entry.image,...extra})});
 const result=await serve(req);return await result.json()
};
assert.deepEqual(await send('lookup','96385074'),{drink:null});
for(const code of ['96385074','4006381333931']){
 assert.deepEqual(await send('link',code),{error:'scan_required'});
 const result=await send('product',code);
 const drink={cat:'Вода',name:'Тест',flavour:'',off:code};
 assert.deepEqual(result.drink,drink);assert(result.image.startsWith('/9j/'));
 assert.deepEqual(await send('lookup',code),{drink});
}
assert.equal([...media.keys()].filter(p=>p.startsWith(bucket+'/codes/')).length,2);
assert.equal([...media.keys()].filter(p=>p.startsWith(catalogue+'/photos/')).length,1);
assert.equal((await send('product','96385073')).error,'invalid_code');
console.log('PASS real Supabase client, isolated simulated transport, first-use private bucket, catalogue registration and lookup')

const zero='4600494666612',silver='4600494699481';
const white=await send('product',zero);
const alternate=await send('product',silver);
assert.deepEqual(alternate.drink,{cat:'Энергетики',name:'Adrenaline Rush Zero Sugar',udtl:'0'+silver,label:zero});
assert.equal(white.drink.off,zero);
assert.equal(white.image,alternate.image);
assert.equal(media.get(bucket+'/codes/0'+silver+'.json').sha,media.get(bucket+'/codes/0'+zero+'.json').sha);
assert.deepEqual(await send('product',silver),alternate);
console.log('PASS both Zero barcodes, separate scan permissions and one pinned image');

const small=await send('product','4600494666681');
assert.deepEqual(small.drink,{cat:'Энергетики',name:'Adrenaline Rush Zero Sugar',udtl:'04600494666681'});
assert.equal(Buffer.from(small.image,'base64').subarray(6,29).toString(),'UDTL-ART:04600494666681');
assert.notEqual(small.image,white.image);
assert.deepEqual(await send('product','4600494666681'),small);
// The OFF "front" for Flash Up is the barcode side of the can. Scanning
// must work even when both sizes on the image server time out.
const flash='4600682054016',transport=globalThis.fetch;
let offRequests=0;
globalThis.fetch=async (url,options)=>{
 if(new URL(new Request(url).url).hostname.endsWith('.openfoodfacts.org')){
  offRequests++;throw new DOMException('timeout','TimeoutError')
 }
 return transport(url,options)
};
try{
 assert.deepEqual(await send('lookup',flash),{drink:null});
 const product=await send('product',flash);
 assert.deepEqual(product.drink,{cat:'Энергетики',name:'Flash Up Zero Mode Peach Bilberry',udtl:'0'+flash});
 assert.equal(Buffer.from(product.image,'base64').subarray(6,29).toString(),'UDTL-ART:0'+flash);
 assert.deepEqual(await send('product','0'+flash),product);
 assert.equal(offRequests,0)
}finally{globalThis.fetch=transport}
console.log('PASS Flash Up uses a GTIN-bound illustration without contacting the external photo server');
const missing='4690363226269';
const sample=readFileSync(new URL('./fixtures/catalogue/4600494223013.jpg',import.meta.url)).toString('base64');
await flush();
assert.equal(rpc.filter(q=>q.op==='next').length,1);
assert.deepEqual(await send('misses',null,{mod:true}),{error:'forbidden'});
assert(!rpc.some(q=>q.op==='list'));
assert.deepEqual(await send('product',missing),{error:'not_found'});
await flush();
const reports=rpc.filter(q=>q.op==='report');
assert.equal(reports.length,1);
assert.deepEqual(Object.keys(reports[0].args).sort(),['code','reason','revision']);
assert.equal(reports[0].args.code,'0'+missing);
assert.equal(reports[0].args.reason,'not_found');
assert.deepEqual(await send('status',missing),{status:'missing'});
const proposal={consent:true,image:sample,actor:'fake',grade:'A',body:'  Цитрус и мята  '};
assert.deepEqual(await send('suggest',missing,proposal),{error:'review_required'});
for(const bad of [{body:''},{body:'   '},{body:'x'.repeat(1201)},{grade:'AA'},{grade:null},{body:1}]){
 assert.deepEqual(await send('suggest_review',missing,{...proposal,...bad}),{error:'review_required'})
}
failAlert=true;
assert.deepEqual(await send('suggest_review',missing,proposal),{error:'unavailable'});
failAlert=false;
assert.deepEqual(await send('suggest_review',missing,proposal),{status:'sent'});
assert.deepEqual(await send('suggest_review',missing,{...proposal,grade:'S'}),{status:'pending'});
assert.deepEqual([...alerts],[tracked[0].ticket]);
assert.deepEqual(await send('catalogue_additions'),{items:[]});
assert.equal(tracked.length,1);assert.equal(tracked[0].actor,'person');
assert.deepEqual(await send('status',missing),{status:'pending'});
assert.deepEqual(await send('product',missing),{error:'pending'});
assert.deepEqual(await send('queue',null,{mod:true}),{error:'forbidden'});
moderator=true;
assert.deepEqual(await send('queue'),{error:'forbidden'});
coverOwner=true;
assert.deepEqual(await send('misses',null,{page:-1}),{error:'invalid'});
const missesPage=await send('misses');
assert.equal(missesPage.items[0].code,'0'+missing);
assert.equal(missesPage.revision,(await import('../supabase/functions/drink-barcode/seed.mjs')).catalogueRevision);
const [row]=(await send('queue')).items;
assert.equal(row.code,'0'+missing);
assert.deepEqual(row.review,{grade:'A',body:'Цитрус и мята'});
assert.equal(tracked[0].ticket,row.id);
assert.equal(row.actor,undefined);
assert.equal(row.fingerprint,undefined);
const label={name:'Тестовый образец',cat:'Энергетики'};
failPin=true;
assert.deepEqual(await send('approve',missing,{...label,id:row.id,grade:'F',body:'Подмена'}),{error:'unavailable'});
assert.equal(decisions.length,1);
assert.equal(decisions[0].body,row.review.body);
assert.equal(decisions[0].grade,row.review.grade);
assert.equal(decisions[0].sha,tracked[0].sha);
failPin=false;
assert.deepEqual((await send('product',missing)).drink,{udtl:'0'+missing,...label});
assert.deepEqual(await send('approve',missing,{...label,id:row.id}),{status:'approved',review:true});
assert.deepEqual(await send('catalogue_additions'),{items:[{code:'0'+missing,...label}]});
assert.equal(decisions.length,1);
await flush();
assert.equal(rpc.filter(q=>q.op==='report').length,1);
assert(rpc.some(q=>q.op==='resolved'&&q.args.code==='0'+missing));
assert.deepEqual(await send('queue'),{items:[]});
moderator=false;coverOwner=false;
assert.deepEqual(await send('status',missing),{status:'available',...label,review:true});
const approved=await send('product',missing);
assert.deepEqual(approved.drink,{udtl:'0'+missing,...label});
assert(approved.image.startsWith('/9j/'));
console.log('PASS private catalogue bucket, caller role, proposal, approval, removal and independent image retrieval')

const jpeg=createRequire(import.meta.url)('jpeg-js');
const shot=jpeg.encode({width:200,height:200,data:Buffer.alloc(200*200*4,120)}).data.toString('base64');
const coverId='00000000-0000-4000-8000-000000000001';
for(const op of ['contribute','submit_cover'])
 assert.deepEqual(await send(op,'04680232932629',{photo:shot,actor:'fake',mod:true,coverOwner:true}),{status:'pending'});
assert.match((await send('photo_notices',null,{seen:[coverId],actor:'fake'})).items[0].name,/Лайм-юдзу/i);
assert.equal((await send('photo_notices',null,{seen:['invalid']})).error,'request');
for(const op of ['cover_queue','approve_cover','reject_cover','published_covers','moderation_counts'])
 assert.deepEqual(await send(op,null,{id:coverId,mod:true,reviewer:'fake'}),{error:'forbidden'});
moderator=true;
assert.deepEqual(await send('cover_queue'),{error:'forbidden'});
assert.deepEqual(await send('published_covers'),{error:'forbidden'});
assert.deepEqual(await send('submit_cover','04680232932629',{photo:shot}),{status:'pending'});
coverOwner=true;
assert.match((await send('published_covers')).items[0].name,/Лайм-юдзу/i);
const direct=await send('submit_cover','04680232932629',{photo:shot,actor:'fake'});
assert.equal(direct.status,'published');assert.equal(direct.points,50);
assert.match(direct.revision,/^[a-f0-9]{64}$/);
assert.equal((await send('replace_cover','04680232932629',{photo:shot,actor:'fake',revision:'a'.repeat(64)})).status,'replaced');
assert.ok(direct.image.startsWith('/9j/'));
assert.match((await send('cover_queue')).items[0].name,/Лайм-юдзу/i);
assert.equal((await send('approve_cover',null,{id:'invalid'})).error,'request');
assert.equal((await send('approve_cover',null,{id:coverId,reviewer:'fake'})).status,'approved');
assert.equal((await send('reject_cover',null,{id:coverId})).status,'rejected');
moderator=coverOwner=false;
assert.equal((await send('contribute','04680232932629',{photo:small.image})).error,'photo');
assert.equal((await send('contribute','04680232932629',{photo:'/9j/bad'})).error,'photo');
assert.equal((await send('contribute','04600494666612',{photo:shot})).error,'ineligible');
console.log('PASS photo contribution for seeded illustrations only');

// A 200 response with a malformed JPEG must not poison the first scan.
const bad='4602441021116';
globalThis.fetch=async (url,options)=>{
 if(new URL(typeof url==='string'?url:url.url).hostname==='images.openfoodfacts.org')
  return new Response(Uint8Array.of(255,216,255,...new Array(60).fill(0)),{headers:{'content-type':'image/jpeg'}});
 return transport(url,options)
};
try{
 const card=await send('product',bad);
 assert.equal(card.drink.off,bad);
 assert.equal(Buffer.from(card.image,'base64').subarray(6,29).toString(),'UDTL-TMP:0'+bad);
 assert.equal((await send('contribute','0'+bad,{photo:shot})).error,'ineligible');
 assert.equal((await send('contribute','04680232932629',{photo:card.image})).error,'photo')
}finally{globalThis.fetch=transport}
console.log('PASS malformed CDN photo is not pinned and temporary artwork cannot earn photo XP');
