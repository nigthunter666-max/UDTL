// Check the scanner snapshot, client checklist and server decisions together.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildIndex} from '../scanner/catalogue.mjs';
import {collections,brandNames,complete,gradeFor,flavourKey} from '../supabase/functions/profile-style/collections.mjs';
import {series,revision} from '../supabase/functions/profile-style/energy121.mjs';
import {series as others,revision as world} from '../workshop/energy-other121.mjs';
import {canWear,receipts} from '../supabase/functions/profile-style/styles.mjs';
const catalog=JSON.parse(readFileSync('supabase/functions/drink-barcode/catalogue.json'));
assert.equal(revision,catalog.revision);assert.equal(world,revision);
const codes=new Map((await buildIndex(catalog)).map(r=>[r.code,r]));
const empty=collections([],'self');
assert.equal(empty.length,112);assert(!empty.some(complete));
const cat='Энергетики',labels=[...brandNames],seen=new Set(),rows=[];
const rating=(name,i,author='self')=>({cat,name,grade:'B',author,at:i+1,image:String(i+1).padStart(36,'0')});
for(const g of empty){
 const required=new Set();
 assert.equal(g.label,labels[g.idx]);
 for(const [name,packs,aliases=[]] of series[g.idx]){
  required.add(flavourKey(name));
  const keys=[flavourKey(name),...aliases];
  for(const entry of packs.split(' ')){
   const [code,ml]=entry.split(':'),product=codes.get(code);
   assert.equal(product?.cat,cat);
   assert(product.flags&1,code);
   assert(keys.includes(flavourKey(product.name)),product.name);
   assert(!seen.has(code),code);seen.add(code);
   assert.equal(Number(ml)||null,catalog.packageMl[code]||null);
   rows.push(rating(product.name,rows.length))
  }
 }
 for(const [name,packs] of others[g.idx]){
  assert(!required.has(flavourKey(name)),name);
  for(const pack of packs.split(' ')){
   const code=pack.split(':')[0];assert.equal(codes.get(code)?.cat,cat);
   assert(!seen.has(code),code);seen.add(code)
  }
 }
}
const completeLines=empty.filter(g=>g.rows.length>1);
const full=collections([{items:rows.map(r=>({...r,ratings:[r]}))}],'self');
assert.equal(full.filter(complete).length,completeLines.length);
const medals=entries=>receipts(entries,{},{}).filter(id=>id.startsWith('brand:')).sort();
assert.deepEqual(medals(rows),completeLines.map(g=>'brand:'+g.label).sort());
assert.deepEqual(medals(Object.values(others).flat().map(([name],i)=>rating(name,i))),[]);
const sparse=['Burn Original','Burn Apple Kiwi','Burn Mango','Бёрн Манго','Burn Манго','Burn Secret','Adrenaline Rush','Adrenaline Rush Zero'];
assert.deepEqual(medals(sparse.map((name,i)=>rating(name,i))),[]);
assert(!canWear({badges:['brand:Burn']},rows.filter(r=>!r.name.includes('Gold Rush')),{}));
assert(canWear({badges:['brand:Burn']},[],{}, {},Date.now(),{receipts:['brand:Burn']}));
const sample=sparse.map((name,i)=>({name,cat,ratings:[rating(name,i)]}));
const burn=collections([{items:sample}],'self').find(g=>g.label==='Burn');
assert.equal(burn.done,3);assert.equal(burn.rows.length,19);
assert(gradeFor(burn.rows.find(r=>r.name==='Burn Mango'),{grades:new Map([[sample[3],{grade:'C'}]])})?.grade==='C');
const soda=['Pepsi','Pepsi Lime'].map((name,i)=>({...rating(name,i),cat:'Газированные напитки'}));
assert.deepEqual(medals(soda),['brand:Pepsi']);
console.log('PASS',empty.length,'brands,',completeLines.length,'eligible,',rows.length,'RU packs,',empty.reduce((n,g)=>n+g.rows.length,0),'flavours, no foreign-only, duplicate or unreviewed awards')
