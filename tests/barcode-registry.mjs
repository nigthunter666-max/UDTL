import assert from 'node:assert/strict';
import {gtin,identify,resolveCode} from '../supabase/functions/drink-barcode/registry.mjs';
assert.equal(gtin('036000291452'),gtin('0036000291452'));
assert.equal(gtin('96385074'),'00000096385074');
for(const code of [1,null,'00000000','460-21','96385073','4006381333932','../12345670','123456789'])assert.equal(gtin(code),null);
const map=new Map();
const store={
 read:async p=>map.get(p)??null,
 async insert(p,o){if(!map.has(p))map.set(p,o);return map.get(p)}
};
const code='4006381333931',canonical=gtin(code);
const url='https://images.openfoodfacts.org/images/products/400/638/133/3931/front_ru.7.400.jpg';
const p={code,brands:'Лето',product_name_ru:'Лимонад',product_name:'Lemonade',flavors:'Лайм',
 categories_tags:['en:beverages','en:carbonated-drinks','en:lemonades'],image_front_url:url};
const drink={name:'Лето Лимонад · Лайм',cat:'Лимонады',flavour:'Лайм',off:code};
assert.deepEqual(identify(p,canonical),{...drink,url});
for(const [fields,error] of [
 [{code:'96385074'},'not_found'],[{categories_tags:['en:food']},'category'],
 [{categories_tags:['en:beverages','en:coffee-beans','en:coffees']},'category'],
 [{product_name_ru:'',product_name:''},'incomplete'],[{image_front_url:'https://example.org/x.jpg'},'no_photo']
])assert.equal(identify({...p,...fields},canonical).error,error);
assert.equal(identify({...p,product_name_ru:'Лето Лайм'},canonical).name,'Лето Лайм');
for(const [tag,cat] of [['energy-drinks','Энергетики'],['colas','Газированные напитки'],['soju','Соджу'],
 ['fruit-juices','Соки'],['iced-teas','Чай'],['mineral-waters','Вода'],['non-alcoholic-beers','Безалкогольное пиво']])
 assert.equal(identify({...p,categories_tags:['en:beverages','en:'+tag]},canonical).cat,cat);
let photos=0,metadata=0;
const jpeg=Buffer.alloc(500,7);jpeg.set([255,216,255]);
globalThis.fetch=async (target,options)=>{
 assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,undefined);
 if(target.startsWith('https://world.openfoodfacts.org/api/v2/product/'+code+'.json?')){
  ++metadata;return Response.json({status:1,product:p})
 }
 ++photos;
 if(target===url)return new Response('unavailable',{status:503});
 assert.equal(target,url.replace('.400.jpg','.200.jpg'));
 return new Response(jpeg,{headers:{'Content-Type':'image/jpeg'}})
};
const ask=op=>resolveCode({op,code,name:'подмена'},store);
assert.deepEqual(await ask('lookup'),{drink:null});
assert.deepEqual(await ask('link'),{error:'scan_required'});
assert.equal(map.size,0);
const both=await Promise.all([ask('product'),ask('product')]);
assert.deepEqual(both[0],{drink,image:jpeg.toString('base64')});assert.deepEqual(both[1],both[0]);
assert.equal(map.size,1);assert.equal(metadata,2);assert.equal(photos,4);
assert.deepEqual(await ask('lookup'),{drink});
assert.deepEqual(await ask('product'),both[0]);assert.equal(metadata,2);assert.equal(photos,5);
jpeg[40]=0;
assert.deepEqual(await ask('product'),{error:'changed'});
map.set('codes/'+canonical+'.json',{cat:'Соки',name:'Яблоко'});
assert.deepEqual(await ask('product'),{drink:{cat:'Соки',name:'Яблоко'}});
assert.equal(photos,6);
console.log('PASS GTIN, verified product, trusted image origin, category, flavour, fallback, concurrent imports, pinned image and legacy links')
