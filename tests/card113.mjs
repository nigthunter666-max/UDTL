import assert from 'node:assert/strict';
import {mentions,nutritionFor,otherFlavours} from '../workshop/card113.mjs';
import {energyReferences} from '../scanner/catalogue.mjs';
import {resolveCode,gtin} from '../supabase/functions/drink-barcode/registry.mjs';
import {reviewedBinding} from '../supabase/functions/drink-barcode/product.mjs';
import fixes from '../supabase/functions/drink-barcode/corrections113.json' with {type:'json'};

const energy='Энергетики',soda='Газированные напитки';
const texts=['Сладкий, цитрус и мандарин','Сладость, послевкусие апельсина','Не сладкий, лимонад без цитруса','Кофеин 30 мг','Кофеин'];
assert.deepEqual(mentions(texts.map((body,i)=>({author:'a'+i,body}))),[['Сладость',2],['Цитрус',2]]);
assert.deepEqual(mentions(texts.map(body=>({author:'one',body}))),[]);
const label=nutritionFor(energy,'04600494694202');
assert.deepEqual([label.unit,...label.items.map(([,v])=>v)],['100 г','12,2 г','30 мг','54 ккал']);
assert.equal(nutritionFor(energy,'9002490100070').unit,'100 мл');
assert.equal(nutritionFor(energy,'5056784905623').items[0][1],'0 г');
assert(!nutritionFor(soda,'4600494694202'));
assert(!nutritionFor(energy,'460049469420'));
assert(!nutritionFor(energy,'4600494694172'),'implausible caffeine');
const list=otherFlavours(energy,'Adrenaline Rush');
assert(list.some(p=>p.code==='4600494666612'&&p.front===p.code));
assert(!list.some(p=>p.name==='Adrenaline Rush'));
assert.deepEqual(otherFlavours(soda,'Adrenaline Rush'),[]);
assert(!otherFlavours(energy,'Adrenaline Rush Unlisted').length);
assert.equal(otherFlavours(soda,'Lit Energy Груша').length,4);
assert.equal(energyReferences({cat:soda,query:'Lit Energy'}).length,2);
assert.deepEqual(energyReferences({cat:energy,query:'Драгонмикс'}),[]);
for(const [code,[cat,name,target]] of Object.entries(fixes)){
 const old={cat,name,off:code},store={read:async()=>old};
 const answer=await resolveCode({op:'lookup',code:gtin(code)},store,{offline:true});
 if(target)assert.equal(answer.drink.cat,target,code);
 else assert.equal(answer.error,'category');
 assert.equal(old.cat,cat);
 assert.equal(reviewedBinding({...old,name:'Другая этикетка'}).cat,cat);
 assert.equal(reviewedBinding({name,cat,udtl:gtin(code)}).cat,cat)
}
console.log('PASS repeated authors, negation, exact units, missing fields, same-line flavours and historical bindings');
