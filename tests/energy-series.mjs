// Check the scanner snapshot, client checklist and server decisions together.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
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

// A reviewed Russian front and a current producer listing for the same can.
// A pending reference, repeated scan or foreign release can never replace the second vote.
const reckful=empty.find(g=>g.label==='Reckful');
assert.equal(reckful.rows.length,2);
assert.deepEqual(medals(reckful.rows.map((r,i)=>rating(r.name,i))),['brand:Reckful']);
assert.deepEqual(medals([rating('Reckful Клубника',0),rating('Reckful Вишня без сахара',1)]),[]);
const {fronts,limited,discontinued,labelInfo}=await import('../scanner/labels130.mjs');
const {pendingEnergy,energyReferences}=await import('../scanner/catalogue.mjs');
const {pending,packaging,additional}=await import('../workshop/energy-other121.mjs');
for(const [idx,entries] of Object.entries(additional))for(const [name,packs] of entries){
 assert(series[idx].some(([label])=>name===label));
 for(const packed of packs.split(' ')){
  const [code]=packed.split(':');
  assert(!seen.has(code)&&codes.get(code)?.cat===cat);
  seen.add(code)
 }
}
for(const [code,[label,country]] of Object.entries(packaging)){
 assert(seen.has(code)&&(!label||label===codes.get(code).name));
 assert(['','KZ','BY'].includes(country))
}
assert.deepEqual(pending,pendingEnergy.map(([brand,name])=>[labels.indexOf(brand),name]));
assert.equal(new Set(pending.map(([,name])=>flavourKey(name))).size,pending.length);
assert.deepEqual(medals(pending.map(([,name],i)=>rating(name,i))),[]);
assert.equal(energyReferences({query:'Reckful конфетка'}).length,1);
assert.deepEqual(energyReferences({query:'Reckful',cat:'Кофе'}),[]);
assert.deepEqual(energyReferences({query:'4630372408003'}),[]);
const files=JSON.parse(readFileSync('tools/catalogue/fronts130.json'));
const reviewed=JSON.parse(readFileSync('tools/catalogue/verified112.json'));
const corrections=JSON.parse(readFileSync('tools/catalogue/verified1106.json'));
const fixtures=new Map(JSON.parse(readFileSync('tools/catalogue/reviewed.json')).map(([c,cat,name])=>[c,[cat,name]]));
for(const [c,[cat,name,hash]] of Object.entries(reviewed)){
 assert(fronts.has(c)&&!fixtures.has(c),c);
 assert.deepEqual([codes.get(c).cat,codes.get(c).name],[cat,name],c);
 assert.equal(createHash('sha256').update(readFileSync('art/catalogue/'+c+'.jpg')).digest('hex'),hash,c)
}
assert.deepEqual([...fronts].sort(),Object.keys(files).sort());
for(const c of fronts){
 const item=codes.get(c);
 assert(item,c);
 if(fixtures.has(c)){
  assert(item.flags&4,c);
  const correction=corrections[c];
  if(correction)assert.deepEqual(correction.slice(0,2),fixtures.get(c),c);
  assert.deepEqual([item.cat,item.name],correction?correction.slice(2,4):fixtures.get(c),c)
 }else if(!Object.hasOwn(reviewed,c))assert(item.cat==='Энергетики'&&seen.has(c),c);
 assert.match(files[c],/^(?:front_[a-z]{2,3}\.)?\d+\.(200|400)$/);
 assert.equal(readFileSync('art/catalogue/'+c+'.jpg').readUInt16BE(),0xffd8);
 assert.equal(labelInfo(c).front,c)
}
for(const c of limited)assert(seen.has(c)&&!discontinued.has(c)&&labelInfo(c).status);
for(const c of discontinued){
 assert(seen.has(c)&&labelInfo(c).status);
 assert(!Object.values(series).flat().some(([,packs])=>packs.includes(c)),c)
}
assert.equal(labelInfo('12345').front,'');
console.log('PASS collection photos, evidence-backed editions and non-scoring references');
