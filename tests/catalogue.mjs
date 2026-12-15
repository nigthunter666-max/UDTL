import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveCode,gtin} from '../supabase/functions/drink-barcode/registry.mjs';
import {frontURL,photoURL,archiveURL} from '../supabase/functions/drink-barcode/product.mjs';
import {partition,partitionIndex,seededProduct} from '../supabase/functions/drink-barcode/seed.mjs';
import {categories,ref} from '../supabase/functions/drink-duplicates/reports.mjs';
import data from '../supabase/functions/drink-barcode/catalogue.json' with {type:'json'};
import samples from '../tools/catalogue/reviewed.json' with {type:'json'};
import {buildIndex,search} from '../scanner/catalogue.mjs';
// Allow for base64 transport of sources plus multipart overhead. Supabase
// rejects oversized functions even when all individual files fit the limit.
const base=new URL('../supabase/functions/drink-barcode/',import.meta.url);
const assets=['index.ts','product.mjs','energy.mjs','registry.mjs','seed.mjs','requests.mjs','photos.mjs','catalogue.json','../drink-duplicates/reports.mjs'];
const bytes=assets.reduce((n,path)=>n+readFileSync(new URL(path,base)).length,0);
assert(bytes*4/3+200_000<5_000_000,'drink-barcode exceeds deployment budget');
assert.equal(data.upperBounds.length,data.blocks.length);
console.log('PASS drink-barcode source size budget',bytes);
const rows=await buildIndex(data);
assert.equal(rows.length,data.stats.codes);
const searchResults=(query,filters={})=>search(rows,{query,...filters});
assert.equal(searchResults('',{ru:true}).total,data.stats.russia);
assert.equal(searchResults('Милкис').total,searchResults('milkis').total);
assert(searchResults('milkis').total>0);
for(const [query,code] of [['Адреналин','4600494694202'],['Adrenaline Rush','4600494694202'],
 ['добрый мультифрукт','4607042434891'],['dobry multifrukt','4607042434891'],
 ['черноголовка мандарин','4602441021116'],['04602441021116','4602441021116']]){
 assert.equal(searchResults(query).items[0].code,code,query)
}
assert.equal(searchResults('4602441021116',{cat:'Соки'}).total,0);
assert.equal(searchResults('4690363226269').total,0);
assert.equal(searchResults('4602441021117').total,0);
assert.equal(searchResults('!!!!!').total,0);
assert.equal(searchResults('',{offset:20}).items[0].name,rows[20].name);
console.log('PASS local catalogue search, transliteration, flags, paging, category and exact GTIN');
const energy={cat:'Энергетики'};
const zero='4600494666612',silver='4600494699481',original='4600494694202';
assert(searchResults('Адреналин').items.some(r=>r.code==='4600494223013'));
for(const query of ['адреналин зеро','Адреналин без сахара','Adrenaline Rush Zero Sugar','адреналин сильвер','Adrenaline Silver Energy']){
 const found=searchResults(query,{...energy,ru:true}).items;
 assert.deepEqual(found.slice(0,2).map(r=>r.code),[zero,silver],query);
 assert(!found.some(r=>r.code===original))
}
assert(searchResults('',energy).total>=7416);
assert(searchResults('',{...energy,ru:true}).total>=98);
for(const [query,code] of [
 ['лит энерджи','4680232930564'],['горилла грин буст','4650243874201'],
 ['монстр энерджи bad apple','0070847901464'],['флэш mango','4600682036425'],
 ['драйв ми max','4600494600449'],['бёрн apple','5060466510982'],['джастер','4630300710680']
])assert(searchResults(query,energy).items.some(row=>row.code===code),query);
// Russian listings that look like beverages by name include tea bags,
// vapes, confectionery, capsules and seafood.
for(const code of ['8720608011797','6975069245188','6975069245065','5000159428330','4603671002258','4640057671073',
 '4680232930816','4600135101564','4600508729630','8906133402655']){
 assert.equal(searchResults(code).total,0,code);
 assert.equal(await seededProduct(gtin(code)),null)
}
for(const code of ['0815154026093','0815154022705','4800611000293','0180854000804','5900552078241']){
 assert.equal((await seededProduct(gtin(code)))?.cat,energy.cat,code)
}
console.log('PASS energy expansion, Cyrillic search, verified exclusions and retained barcode links');
const codes=new Set(),products=new Set();
let russia=0,inferred=0,reviewed=0,alternate=0,previous='';
assert.equal(partitionIndex('00000000000000'),0);
assert.equal(partitionIndex('99999999999999'),data.blocks.length);
for(let i=0;i<data.blocks.length;i++){
 const block=await partition(i);
 assert(block.length>0&&block.length<=512);
 assert.equal(gtin(block.at(-1)[0]),data.upperBounds[i]);
 for(const [code,index,name,file,flags,raw,label] of block){
  const id=gtin(code),cat=data.categories[index];
  assert(id&&!codes.has(id),code);
  assert(previous<id);
  previous=id;
  assert.equal(partitionIndex(id),i);
  if(flags&1)russia++;if(flags&2)inferred++;if(flags&4)reviewed++;
  assert(categories.has(cat)&&name.trim()===name&&name.length>0&&name.length<=100);
  assert(!/[<>]|\[UDTL|&(#?\w+);/i.test(name));
  assert(photoURL(frontURL(label||code,file)));
  assert.equal(!!label,!!(flags&8));
  if(raw!==undefined)assert(archiveURL(label||code,raw)&&flags&1);
  if(label){
   assert(gtin(label)!==id&&data.photos[label]&&raw);
   alternate++
  }
  codes.add(id);products.add(ref({name,cat}))
 }
}
assert.equal(codes.size,data.stats.codes);
assert.equal(products.size,data.stats.products);
assert.equal(alternate,data.stats.alternate);
assert.equal(reviewed,data.stats.reviewed);
assert.deepEqual([russia,inferred,reviewed],[data.stats.russia,data.stats.inferred,samples.length]);
assert(products.size>=1000);
console.log('PASS distinct valid GTINs, normalized names, categories and front image pointers',data.stats);
const memory=new Map();
const files={
 read:async p=>memory.get(p)??null,
 async insert(p,o){if(!memory.has(p))memory.set(p,o);return memory.get(p)},
 pending:async()=>[...memory.keys()].filter(k=>k.startsWith('pending/')).map(k=>k.slice(8)),
 remove:async p=>memory.delete(p)
};
const store={...files,files};
const call=(code,op='product')=>resolveCode({op,code},store);
let hits=0;
for(const [code,cat,name,photo,raw,orientation] of samples){
 const jpeg=readFileSync(new URL('./fixtures/catalogue/'+code+'.jpg',import.meta.url));
 globalThis.fetch=async target=>{
  assert.equal(target,archiveURL(code,raw)||frontURL(code,photo));
  hits++;return new Response(jpeg,{headers:{'content-type':'image/jpeg'}})
 };
 assert.deepEqual(await call(code,'lookup'),{drink:null});
 assert.deepEqual(await call(code,'link'),{error:'scan_required'});
 const result=await call(code);
 assert.deepEqual(result.drink,{cat,name,off:code,flavour:''});
 const actual=Buffer.from(result.image,'base64');
 if(orientation){
  assert.equal(actual.readUInt16BE(30),orientation);
  assert.equal(actual.readUInt16BE(4),34);
  assert.deepEqual(actual.subarray(38),jpeg.subarray(2))
 }else assert.deepEqual(actual,jpeg);
 globalThis.fetch=async()=>assert.fail('Cached product must be self-contained');
 assert.deepEqual(await call(gtin(code)),result);
 assert.deepEqual((await call(code,'lookup')).drink,result.drink)
}
assert.equal(hits,samples.length-Object.keys(data.photos).length);
// Each EAN authorizes its own scan, with one photo and rating key for both white cans.
const white=await call(zero),black=await call(original);
assert.equal(white.drink.name,'Adrenaline Rush Zero Sugar');
assert.notEqual(ref(white.drink),ref(black.drink));
assert.notEqual(white.image,black.image);
assert.deepEqual(await call(silver,'link'),{error:'scan_required'});
const other=await call(silver);
assert.deepEqual(other,{drink:{name:white.drink.name,...energy,udtl:gtin(silver),label:zero},image:white.image});
assert.equal(ref(other.drink),ref(white.drink));
assert.deepEqual(await call(gtin(silver)),other);
const savedWhite=memory.get('codes/'+gtin(zero)+'.json');
memory.delete('photos/'+savedWhite.sha+'.json');
assert.deepEqual(await call(silver),other);
assert.equal(archiveURL(zero,'../1'),null);
assert.equal(archiveURL(zero+'/',2),null);
const classic=await seededProduct(gtin(original));
const attempts=[];
globalThis.fetch=async target=>{
 attempts.push(target);
 if(target===archiveURL(original,classic.raw))return new Response(null,{status:503});
 return new Response(Buffer.from(black.image,'base64'),{headers:{'content-type':'image/jpeg'}})
};
assert.deepEqual(await resolveCode({op:'product',code:original},{read:async()=>null,insert:async(p,v)=>v}),black);
assert.deepEqual(attempts,[archiveURL(original,classic.raw),classic.url]);
console.log('PASS Zero and Silver share a verified white label without a network call, classic stays separate, archive fallback');
console.log('PASS',samples.length,'specific labels, zero metadata calls, offline cached rescan and leading zeros');
const code='4690363226269',image=readFileSync(new URL('./fixtures/catalogue/4600494223013.jpg',import.meta.url)).toString('base64');
const send=(op,params={},mod=false)=>resolveCode({op,code,...params},store,{actor:'a',isModerator:async()=>mod});
assert.deepEqual(await send('status'),{status:'missing'});
assert.deepEqual(await send('status',{code:'../x'}),{error:'invalid_code'});
assert.deepEqual(await send('suggest',{image}),{error:'invalid'});
assert.deepEqual(await send('suggest',{image:'not-a-photo',consent:true}),{error:'photo'});
const submit={image,consent:true};
assert.deepEqual(await send('suggest',submit),{status:'sent'});
assert.deepEqual(await send('suggest',submit),{status:'pending'});
assert.deepEqual(await send('status'),{status:'pending'});
assert.deepEqual(await send('product'),{error:'pending'});
assert.deepEqual(await send('lookup'),{drink:null});
assert.deepEqual(await send('queue'),{error:'forbidden'});
const queue=async()=>(await send('queue',{},true)).items;
const [first]=await queue();
assert.deepEqual(Object.keys(first).sort(),['code','id','image']);
assert.equal(first.code,gtin(code));
const label={id:first.id,cat:'Энергетики',name:'Тестовый образец'};
assert.deepEqual(await send('approve',label),{error:'forbidden'});
assert.deepEqual(await send('approve',{...label,name:'[UDTL2:Квас] Подмена'},true),{error:'invalid'});
assert.deepEqual(await send('approve',{...label,cat:'Другое'},true),{error:'invalid'});
assert.deepEqual(await send('reject',label,true),{status:'rejected'});
assert.deepEqual(await send('status'),{status:'missing'});
assert.deepEqual(await queue(),[]);
assert.deepEqual(await send('suggest',submit),{status:'sent'});
assert.deepEqual(await send('approve',label,true),{error:'changed'});
label.id=(await queue())[0].id;
const results=await Promise.all([send('approve',label,true),send('reject',label,true)]);
assert.deepEqual(results,[{status:'approved'},{status:'approved'}]);
assert.deepEqual(await queue(),[]);
assert.deepEqual(await send('status'),{status:'available',name:label.name,cat:label.cat});
const result=await call(code);
assert.deepEqual(result.drink,{name:label.name,cat:label.cat,udtl:gtin(code)});
assert(result.image.startsWith('/9j/'));
assert.deepEqual(await send('suggest',submit),{status:'exists'});
const key='photos/'+memory.get('codes/'+gtin(code)+'.json').sha+'.json';
memory.set(key,{image:'not-the-right-bytes'});
assert.deepEqual(await call(code),{error:'no_photo'});
for(const other of ['4600494509582','4600494600418','4600682000334']){
 assert.deepEqual(await send('suggest',{...submit,code:other}),{status:'sent'})
}
assert.deepEqual(await send('suggest',{...submit,code:'96385074'}),{error:'limit'});
console.log('PASS untrusted proposals, duplicate protection, consent, moderator permissions, races, image integrity and quota');
const initial=samples[0][0];
const seed=await seededProduct(gtin(initial));
let refreshes=0;
globalThis.fetch=async url=>{
 if(url.startsWith('https://world.openfoodfacts.org/')){
  refreshes++;
  return Response.json({status:1,product:{code:initial,product_name:'Тест',categories_tags:['en:waters'],image_front_url:seed.url.replace('.7.', '.77.')}})
 }
 if(url.includes('.77.'))return new Response(Buffer.from(image,'base64'),{headers:{'content-type':'image/jpeg'}});
 return new Response(null,{status:404})
};
assert.equal((await resolveCode({op:'product',code:initial},{read:async()=>null,insert:async(p,v)=>v})).drink.name,'Тест');
assert.equal(refreshes,1);
console.log('PASS stale image revision falls back to live, validated catalogue data')
