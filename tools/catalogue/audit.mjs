// Read-only audit of the actual release snapshot and the corresponding local assets.
// No photos, search terms or barcodes leave the machine.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {gunzipSync} from 'node:zlib';
import {gtin} from '../../supabase/functions/drink-barcode/product.mjs';
import {ref} from '../../supabase/functions/drink-duplicates/reports.mjs';
import {brandNames,collections,complete} from '../../supabase/functions/profile-style/collections.mjs';
import {emblems} from '../../workshop/collection-art.mjs';
import {fronts} from '../../scanner/labels130.mjs';
import data from '../../supabase/functions/drink-barcode/catalogue.json' with {type:'json'};
import samples from './reviewed.json' with {type:'json'};
import files from './fronts130.json' with {type:'json'};
const jpeg=createRequire(import.meta.url)('jpeg-js');
const read=path=>readFileSync(new URL('../../'+path,import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const rows=new Map(),products=new Map(),categories=new Map(),labels=new Map();
for(const block of data.blocks){
 for(const [code,index,name,file,,raw] of JSON.parse(gunzipSync(Buffer.from(block,'base64')))){
  const id=gtin(code),cat=data.categories[index],key=ref({cat,name});
  assert(id&&cat&&name.trim()&&!rows.has(id),code);
  rows.set(id,{code,cat,name,file:data.files[file]||file,raw});
  categories.set(cat,(categories.get(cat)||0)+1);
  if(!products.has(key))products.set(key,[]);
  products.get(key).push(code);
  // Similar spellings are review candidates, never a rule for transferring votes.
  const text=cat+':'+name.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\d]/gu,'');
  if(!labels.has(text))labels.set(text,new Set());
  labels.get(text).add(name)
 }
}
assert.equal(categories.size,37);
const groups=[...products.values()].filter(codes=>codes.length>1);
const sizes=groups.filter(codes=>new Set(codes.map(c=>data.packageMl[c]).filter(Boolean)).size>1);
const variants=[...labels.values()].filter(labels=>labels.size>1);
const images=new Map(),inspect=[];
function checkImage(code,path){
 const bytes=read(path+code+'.jpg'),digest=sha(bytes);
 const row=rows.get(gtin(code));
 assert.equal(row?.code,code);
 assert(!images.has(digest)||images.get(digest)===code,'Repeated JPEG '+code+' '+images.get(digest));
 images.set(digest,code);
 const {width,height,data}=jpeg.decode(bytes,{useTArray:true,maxResolutionInMP:8,maxMemoryUsageInMB:96});
 let min=255,max=0;
 for(let i=0;i<data.length;i+=4){
  const light=(data[i]*3+data[i+1]*6+data[i+2])/10;
  min=Math.min(min,light);max=Math.max(max,light)
 }
 if(Math.min(width,height)<60||max-min<45)inspect.push({code,width,height,name:row.name});
 return digest
}
const original=new Map();
for(const [code] of samples)original.set(code,checkImage(code,'tests/fixtures/catalogue/'));
for(const code of fronts){
 const digest=checkImage(code,'art/catalogue/');
 if(original.has(code))assert.equal(digest,original.get(code),code);
 // 200 and 400 are renditions of the same OFF revision.
 const revision=file=>file.replace(/\.(200|400)$/,'');
 const {file,raw,name}=rows.get(gtin(code));
 if(code==='5060896621265'&&file==='energy'){
  // The scanner uses an illustration for this import. Only the local
  // checklist has a reviewed, separately attributed Monarch front.
  assert.deepEqual([name,files[code]],['Monster juice monarch','front_it.3.200'])
 }else{
  const source=file==='archive'?String(raw):revision(file);
  assert.equal(source,revision(files[code]),code)
 }
}
const lines=collections([],'self'),symbols=new Set();
for(const {label} of lines){
 const emblem=emblems.get(label);
 assert(brandNames.has(label)&&emblem?.description&&emblem.layers.length&&emblem.fallback.includes('<path'),label);
 assert(!symbols.has(emblem.fallback),label);
 symbols.add(emblem.fallback)
}
assert.equal(symbols.size,112);
assert(!lines.some(complete));
console.log(JSON.stringify({codes:rows.size,products:products.size,categories:categories.size,
 multiCode:groups.length,multiVolume:sizes.length,spellingCandidates:variants.length,
 checkedPhotos:original.size,fronts:fronts.size,uniqueImages:images.size,inspect,brandArt:symbols.size},null,2));
if(process.argv.includes('--details')){
 console.log(JSON.stringify({counts:Object.fromEntries(categories),variants:variants.map(v=>[...v]),sizes},null,2))
}
