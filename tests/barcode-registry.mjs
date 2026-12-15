import assert from 'node:assert/strict';
import {gtin,resolveCode} from '../supabase/functions/drink-barcode/registry.mjs';
assert.equal(gtin('036000291452'),gtin('0036000291452'));
assert.equal(gtin('96385074'),'00000096385074');
for(const code of [1,null,'00000000','460-21','96385073','4006381333932','../12345670','123456789'])assert.equal(gtin(code),null);
const map=new Map();
const store={
 read:async p=>map.get(p)??null,
 async insert(p,o){if(!map.has(p))map.set(p,o);return map.get(p)}
};
const cat='Энергетики',code='4006381333931',photo='a'.repeat(36);
const user={author:'self',name:'Адреналин',cat,image:photo};
const lookup=()=>resolveCode({op:'lookup',code},store);
const link=(row,number=code)=>resolveCode({op:'link',code:number,photo:row.image,name:'подмена'},store,async()=>[row]);
assert.deepEqual(await lookup(),{drink:null});
assert.deepEqual(await link({...user,author:'other'}),{error:'invalid_rating'});
assert.equal(map.size,0);
const both=await Promise.all([link(user),link({...user,image:'b'.repeat(36),name:'Другой'})]);
assert.deepEqual(both[0],both[1]);
assert.deepEqual(await lookup(),{drink:{cat,name:user.name}});
assert.deepEqual(await link(user),both[0]);
for(const [i,n] of ['96385074','036000291452','12345670','5901234123457','5012345678900','9780306406157'].entries()){
 const result=await link(user,n);assert.ok(i<5?result.drink?.name===user.name:result.error==='limit')
}
assert.equal(await resolveCode({op:'link',code:'12345'},store).then(r=>r.error),'invalid_code');
console.log('PASS GTIN checksums and padding, claim ownership, concurrent inserts, retry, limits');
const soda=await link({...user,cat:'Лимонады',name:'[UDTL1:G] Милкис',image:'d'.repeat(36)},'9780306406157');
assert.deepEqual(soda.drink,{cat:'Газированные напитки',name:'Милкис'});
console.log('PASS barcode registration preserves public drink category')
