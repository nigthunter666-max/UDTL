import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import vm from 'node:vm';
import {search,withAdditions,exactCodes} from '../../scanner/catalogue.mjs';
import {productCode} from '../../scanner/product-code.mjs';
import {productCode as bundled} from '../../scanner/v2/reader.mjs';
import {gtin} from '../../supabase/functions/drink-barcode/product.mjs';
import {seededProduct} from '../../supabase/functions/drink-barcode/seed.mjs';
import {ref} from '../../supabase/functions/drink-duplicates/reports.mjs';
import {volumeMl} from '../../tools/catalogue/volume.mjs';
import rows from './drafts.json' with {type:'json'};

globalThis.fetch=()=>assert.fail('network forbidden');
const sha=x=>createHash('sha256').update(x).digest('hex');
const path='supabase/functions/drink-barcode/catalogue.json',raw=readFileSync(path);
assert.equal(sha(raw),'6fc3ae2e5b5f5f67eaa22e1f5d02b8bd65bbf4191d0e3b070e71b550ae1f1a14');
const data=JSON.parse(raw),base=new Map(),keys=new Set();
for(const block of data.blocks){
 for(const [ean,i,name] of JSON.parse(gunzipSync(Buffer.from(block,'base64')))){
  const id=gtin(ean),cat=data.categories[i],key=ref({cat,name});
  assert(id&&cat&&name&&!base.has(id));
  keys.add(key);base.set(id,[cat,name,key]);
 }
}
assert.equal(base.size,126725);
const digest=()=>sha(JSON.stringify([...base].sort(([a],[b])=>a.localeCompare(b,'en'))));
const before=digest();
const held=['4810014020750','4780051070400','4810093012271','4660128251140'];
const all=[...held,...rows.map(x=>x.code.slice(1))];
assert.equal(new Set(all).size,13);
assert.deepEqual(await exactCodes(data,all),Array(13).fill(null));
for(const ean of all){
 const id='0'+ean;
 for(const parse of [productCode,bundled]){
  for(const input of [ean,id,'(01)'+id])assert.equal(gtin(parse(input)),id);
 }
 assert(!base.has(id));assert.equal(await seededProduct(id),null);
}
const html=readFileSync('index.html','utf8'),start=html.indexOf('function cataloguePhoto(');
const photo=vm.runInNewContext('('+html.slice(start,html.indexOf('shell.addEventListener(',start))+')');
const lookup=withAdditions([],rows);
assert.equal(lookup.length,9);
assert.equal(withAdditions(lookup,rows).length,9);
// Only a detached suggestion. No scan proof, product creation, photo, or publication API.
function hint(list,input,fields={}){
 if(!/^\d{13,14}$/.test(input))return null;
 const row=list.find(r=>r.code===gtin(input));
 if(!row||row.status!=='draft_metadata_only'||['name','cat','size'].some(k=>fields[k]&&fields[k]!==row[k]))return null;
 return {code:row.code,name:row.name,cat:row.cat,size:row.size,notice:'Данные не проверены. Сверьте название, категорию и объём с упаковкой.',placeholder:'Фото не подтверждено'};
}
for(const key of [...held,...held.map(gtin),'Chortoq','',null])assert.equal(hint(rows,key),null);
const report=[];
for(const r of rows){
 const id=r.code,ean=id.slice(1),key=ref(r);
 assert(data.categories.includes(r.cat)&&volumeMl(r.size)>0);
 const found=search(lookup,{query:r.name,cat:r.cat}).items;
 assert(found.some(x=>gtin(x.code)===id&&x.cat===r.cat&&x.name===r.name));
 const h=hint(rows,ean);
 assert.deepEqual(h,hint(rows,id));assert.equal(h.name,r.name);assert.equal(h.cat,r.cat);
 assert.equal(photo(r,h.placeholder),'Фото не подтверждено');
 assert(!r.front&&!r.image&&!r.alias&&!r.flags);
 assert.equal(hint(rows,ean.slice(0,-1)+(1+Number(ean.at(-1)))%10),null);
 for(const fields of [{cat:'Чай'},{name:'Исправлено вручную'},{size:'2 л'}]){
  const old={...fields};assert.equal(hint(rows,id,fields),null);assert.deepEqual(fields,old);
 }
 report.push({ean,key,ml:volumeMl(r.size),existingKey:keys.has(key),matches:found.length});
}
const twins=report.filter(x=>['4780051070127','4780051070097'].includes(x.ean));
assert.equal(twins[0].key,twins[1].key);
assert.deepEqual(twins.map(x=>x.ml),[330,500]);
assert.equal(new Set(report.map(x=>x.key)).size,8);
assert.equal(hint([],rows[0].code),null);
assert.equal(digest(),before);assert.deepEqual(readFileSync(path),raw);
console.log(JSON.stringify({revision:data.revision,base:base.size,keys:keys.size,originalTupleDigest:before,after:digest(),drafts:report,held,rollback:'discard isolated list',status:'PASS'},null,2));
if(process.argv[2]){
 const list=rows.map(({code,name,cat,size,status})=>({code,name,cat,size,status}));
 const source=readFileSync(new URL('preview.txt',import.meta.url),'utf8')
  .replace('/*MODEL*/',()=>gtin.toString()+'\n'+hint.toString()+'\nconst list='+JSON.stringify(list).replaceAll('<','\\u003c')+';');
 new vm.Script(source.split('<script>')[1].split('</script>')[0]);
 writeFileSync(process.argv[2],source);
}
