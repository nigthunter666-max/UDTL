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
import '../../experience.js';
import {pairs,originalLabel,extraSize,sizeOnLabel} from './clean1107.mjs';
import {retail} from './retail.mjs';
import checkedSizes from './sizes1107.json' with {type:'json'};
import thumbs from './thumbs1107.json' with {type:'json'};
import {fronts,labelInfo} from '../../scanner/labels130.mjs';
import data from '../../supabase/functions/drink-barcode/catalogue.json' with {type:'json'};
import samples from './reviewed.json' with {type:'json'};
import files from './fronts130.json' with {type:'json'};
const jpeg=createRequire(import.meta.url)('jpeg-js');
const read=path=>readFileSync(new URL('../../'+path,import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const keys=new Map(),initial=new Map();
const {packageName}=globalThis.udtlXP;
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
  const original=originalLabel(code,name);
  const text=cat+':'+original.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\d]/gu,'');
  if(!labels.has(text))labels.set(text,new Set());
  labels.get(text).add(original);
  for(const [map,label] of [[initial,original],[keys,name]]){
   if(!map.has(text))map.set(text,new Set());
   map.get(text).add(ref({cat,name:packageName(label)}))
  }
 }
}
assert.equal(categories.size,37);
const groups=[...products.values()].filter(codes=>codes.length>1);
const sizes=groups.filter(codes=>new Set(codes.map(c=>data.packageMl[c]).filter(Boolean)).size>1);
const variants=[...labels.values()].filter(labels=>labels.size>1);
// Compare the previous names independently of the resolved grouping.
const split=map=>[...labels].filter(([id,v])=>v.size>1&&map.get(id).size>1);
// The same Mountain Blast spellings used to be split across two categories.
assert(!labels.has('Энергетики:powerademountainblast'));
assert.equal(labels.get('Спортивные напитки:powerademountainblast')?.size,4);
assert(variants.length>=4334);
assert.equal(split(initial).length,pairs.length);
assert.deepEqual(split(keys),[],'Unreviewed spelling collision');
for(const [a,b,cat,old,name] of pairs){
 const first=rows.get(gtin(a)),second=rows.get(gtin(b));
 assert.equal(originalLabel(a,first.name),old);
 assert.deepEqual([first.cat,second.cat,first.name,second.name],[cat,cat,name,name])
}
for(const [code,[name,ml,title]] of Object.entries(checkedSizes)){
 const item=retail.get(gtin(code));
 assert(item?.source.startsWith('https://napitki.ru/catalog/items/'),code);
 assert.equal(rows.get(gtin(code))?.name,name);
 assert.equal(data.packageMl[code],ml,code);
 const sizes=[...title.matchAll(/(?<![\d.,])(\d{1,4}(?:[.,]\d{1,3})?)\s*(мл|л)(?![а-яa-z])/giu)];
 assert(sizes.length&&sizes.every(([,v,u])=>Math.round(Number(v.replace(',','.'))*(u.toLowerCase()==='л'?1000:1))===ml),code)
}
assert.equal(extraSize('5410316967686','Smirnoff No.21 Vodka'),data.packageMl['5410316967686']);
for(const label of ['Box 3 x 300 ml','Tea 3×330ml','Water 500-600 ml','Sport 6 2l','Milk 300/500 ml','Juice 5L Pack 2 (10L)','Drink 2x 250 ml PET']){
 assert.equal(sizeOnLabel(label),undefined,label)
}
assert.equal(sizeOnLabel('Tea 1,5L PET'),1500);
assert.equal(sizeOnLabel('Tea 25cl can'),250);
const images=new Map(),inspect=[],quality=new Map();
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
 // Detect possible blur and cropped labels without automatically rejecting
 // narrow bottles. The visible front and the flavour still need human review.
 let energy=0,edges=0,onRim=0;
 for(let y=1;y<height-1;y+=2)for(let x=1;x<width-1;x+=2){
  const i=4*(y*width+x)+1;
  const edge=4*data[i]-data[i-4]-data[i+4]-data[i-width*4]-data[i+width*4];
  energy+=edge*edge;
  if(Math.abs(edge)>28){
   edges++;
   if(x<width*.04||x>width*.96||y<height*.04||y>height*.96)onRim++
  }
 }
 const flags=[];
 if(Math.min(width,height)<60)flags.push('narrow');
 if(max-min<45||energy*4/(width*height)<206)flags.push('soft');
 if(edges>35&&onRim>edges*.36)flags.push('border');
 if(flags.length&&!quality.has(code)){
  quality.set(code,flags);inspect.push({code,width,height,name:row.name,flags})
 }
 return digest
}
const original=new Map();
for(const [code] of samples)original.set(code,checkImage(code,'tests/fixtures/catalogue/'));
for(const code of fronts){
 // Reuse the preflight of an identical fixture, but still check every deployed byte.
 const digest=original.has(code)?sha(read('art/catalogue/'+code+'.jpg')):checkImage(code,'art/catalogue/');
 if(original.has(code))assert.equal(digest,original.get(code),code);
 // 200 and 400 are renditions of the same OFF revision.
 const revision=file=>file.replace(/\.(200|400)$/,'');
 const {file,raw,name}=rows.get(gtin(code));
 if(code==='5060896621265'&&file==='energy'){
  // The scanner uses an illustration for this import. Only the local
  // checklist has a reviewed, separately attributed Monarch front.
  assert.deepEqual([name,files[code]],['Monster juice monarch','front_it.3.400'])
 }else{
  const source=file==='archive'?String(raw):revision(file);
  assert.equal(source,revision(files[code]),code)
 }
}
let fullBytes=0,smallBytes=0;
for(const code of fronts)assert.equal(labelInfo(code).thumbnail,Object.hasOwn(thumbs,code),code);
for(const [code,digest] of Object.entries(thumbs)){
 assert(fronts.has(code)&&files[code].endsWith('.400'),code);
 const full=read('art/catalogue/'+code+'.jpg'),mini=read('art/catalogue/thumb/'+code+'.jpg');
 assert.equal(sha(mini),digest,code);
 const a=jpeg.decode(full,{useTArray:true}),b=jpeg.decode(mini,{useTArray:true});
 assert.equal(Math.max(b.width,b.height),200);
 assert(Math.abs(a.width-2*b.width)<=2&&Math.abs(a.height-2*b.height)<=2,code);
 // Compare corresponding patches to catch accidental package substitutions.
 let diff=0;
 for(let y=0;y<20;y++)for(let x=0;x<20;x++){
  function patch(img){
   let total=0,n=0;
   for(let j=0;j<4;j++)for(let k=0;k<4;k++){
    const i=4*(Math.floor((y+j/4)*img.height/20)*img.width+Math.floor((x+k/4)*img.width/20));
    total+=img.data[i]+2*img.data[i+1]+img.data[i+2];n+=4
   }
   return total/n
  }
  diff+=Math.abs(patch(a)-patch(b))
 }
 assert(diff/400<15,code);
 assert(mini.length<full.length*.8);
 fullBytes+=full.length;smallBytes+=mini.length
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
 resolved:variants.length,checkedPhotos:original.size,fronts:fronts.size,uniqueImages:images.size,
 thumbnails:Object.keys(thumbs).length,fullBytes,smallBytes,inspect:inspect.length,brandArt:symbols.size},null,2));
if(!process.argv.includes('--details')&&inspect.length)console.log('Photo review',inspect.map(x=>[x.code,x.flags.join(',')].join(' ')).join(' / '));
if(process.argv.includes('--details')){
 console.log(JSON.stringify({counts:Object.fromEntries(categories),inspect,variants:variants.map(v=>[...v]),sizes},null,2))
}
