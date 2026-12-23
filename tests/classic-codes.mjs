// Exercise the shipped catalogue and handler entirely in memory. The route
// is deliberately narrower than the union of all Adrenaline products.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {series} from '../supabase/functions/profile-style/energy121.mjs';
import {seededProduct} from '../supabase/functions/drink-barcode/seed.mjs';
import {resolveCode,gtin} from '../supabase/functions/drink-barcode/registry.mjs';
import {encodePhoto} from '../supabase/functions/drink-barcode/photos.mjs';
const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const packs=source.split('const classicPacks=new Set([')[1].split(']')[0].match(/\d{13}/g);
const name='Adrenaline Rush',cat='Энергетики';
const expected=series[3].find(row=>row[0]===name)[1].split(' ').map(v=>v.split(':')[0]);
assert.equal(new Set(packs).size,16);
assert.deepEqual(packs.sort(),expected.sort());
const photo=await encodePhoto(Uint8Array.of(255,216,255,224,0,6,1,2,3,4,255,217));
let reads=0,writes=0,external=0;
globalThis.fetch=()=>{external++;throw Error('No external API')};
for(const code of [...packs,'4600494666612','4600494694172','4600494694165']){
 const id=gtin(code),product=await seededProduct(id);
 assert.equal(product.cat,cat);assert.equal(product.name===name,packs.includes(code));
 const store={
  read:async path=>{assert.equal(path,'codes/'+id+'.json');reads++;return {...product,sha:photo.sha}},
  insert:async()=>{writes++;throw Error('unexpected write')},
  files:{read:async path=>{assert.equal(path,'photos/'+photo.sha+'.json');return photo}}
 };
 for(const op of ['lookup','product']){
  const result=await resolveCode({op,code},store,{offline:true});
  assert.equal(result.drink.name,product.name);assert.equal(gtin(result.drink.off||result.drink.udtl),id);
  assert.equal(result.image,op==='product'?photo.image:undefined)
 }
}
assert.equal((await resolveCode({op:'lookup',code:'4600494223014'},{})).error,'invalid_code');
assert.deepEqual([reads,writes,external],[38,0,0]);
console.log('PASS 16 exact classic GTINs, Zero, EnergyPower and VitaminPower distinct, bad checksum, 38 registry reads, no writes/network');
