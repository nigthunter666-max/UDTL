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
const drink={name:'Лето Лимонад · Лайм',cat:'Газированные напитки',flavour:'Лайм',off:code};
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
const fromTitle=(product_name_ru,categories_tags=[])=>identify({...p,product_name_ru,categories_tags,flavors:''},canonical);
for(const [name,cat] of [['Лидский квас зимняя серия','Квас'],['Молоко 3,2%','Молоко'],
 ['Сидр яблочный','Сидр'],['Милкис','Газированные напитки'],['Энергетик манго','Энергетики']]){
 const drink=fromTitle(name);assert.equal(drink.cat,cat,name);assert.equal(drink.inferred,true)
}
for(const title of ['Сок лимона концентрат','Сироп со вкусом кваса','Сухое молоко','Конфеты Милкис','Лимонад сироп']){
 assert.equal(fromTitle(title).error,'category',title)
}
const classify=(title,extra={})=>identify({code,image_front_url:url,product_name:title,...extra},canonical);
for(const [title,extra] of [
 ['Адреналин Зеро',{}],['Adrenaline Zero Sugar',{}],['Silver Energy',{brands:'Adrenaline'}],
 ['Mystic Energy',{brands:'Adrenaline Rush'}],['Bad Apple',{brands:'Monster Energy'}],
 ['Aurum Energy Drink',{}],['Fresa',{generic_name:'Bebida energética'}],
 ['Boisson énergisante citron',{}],['Green Apple',{categories_tags:['ru:Энергетик']}],
 ['Лит Энерджи',{quantity:'250 мл'}],['Енергетичний напій Воля',{}]
])assert.equal(classify(title,extra).cat,'Энергетики',title);
for(const [title,extra] of [
 ['Адреналин Зеро конфеты',{}],['Adrenaline Zero Sugar gummies',{}],
 ['Energy Bar',{}],['Energy Drink Mix',{}],['Drink',{categories_tags:['en:Energy drink mix']}],
 ['ENERGY DRINK',{quantity:'350 g'}],['Monster Energy Gummies',{}],['Gorilla Energy чипсы',{}],
 ['Red Bull Organics Ginger Ale',{}],['Celsius Hydration',{brands:'Celsius'}],
 ['Gang энергетик с земляникой',{}],['лит энерджи',{}],['Juicy Energy',{}],
 ['Rockstar',{brands:'Rockstar',categories_tags:['it:Console Gaming']}],
 ['Mystic Energy',{brands:'Adrenaline Rush',categories_tags:['en:energy-bars']}]
])assert.equal(classify(title,extra).error,'category',title);
assert.equal(classify('Monster Energy',{categories_tags:['en:beverages','en:iced-teas']}).cat,'Чай');
console.log('PASS multilingual energy labels, non-drinks and conflicting categories');
const tags=['en:beverages','en:desserts','en:yogurts'];
assert.equal(fromTitle('Персик',tags).error,'category');
assert.equal(fromTitle('Кефир фруктовый',tags).error,'category');
assert.equal(fromTitle('Персик',[...tags,'en:drinkable-yogurts']).cat,'Кисломолочные напитки');
assert.equal(fromTitle('Вино белое сухое',['en:beverages','en:wines']).cat,'Вино');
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

// An image outage must not publish a broken link or report an unknown code.
const attempts=[];
map.delete('codes/'+canonical+'.json');
globalThis.fetch=async (target,{signal})=>{
 if(target.startsWith('https://world.openfoodfacts.org/'))return Response.json({status:1,product:p});
 attempts.push([target,signal]);
 return new Response(null,{status:503})
};
const temporary=await ask('product');
assert.deepEqual(temporary.drink,drink);
assert.equal(Buffer.from(temporary.image,'base64').subarray(6,29).toString(),'UDTL-TMP:'+canonical);
assert.deepEqual(attempts.map(([target])=>target),[url,url.replace('.400.jpg','.200.jpg')]);
assert(attempts[0][1] instanceof AbortSignal);
assert.equal(attempts[0][1],attempts[1][1]);
assert.deepEqual(await ask('lookup'),{drink});
const binding=map.get('codes/'+canonical+'.json');
assert(binding.temporary);
const unavailable=globalThis.fetch;
globalThis.fetch=async()=>new Response(jpeg,{headers:{'content-type':'image/jpeg'}});
const recovered=await ask('product');
assert.equal(recovered.image,jpeg.toString('base64'));
const alt='alternates/'+canonical+'/'+binding.sha+'.json';
assert.match(map.get(alt).sha,/^[a-f0-9]{64}$/);
assert.equal(map.get('codes/'+canonical+'.json'),binding);
globalThis.fetch=unavailable;
assert.deepEqual(await ask('product'),temporary);
// The reverse direction matters for old records with an evicted cache.
map.set('codes/'+canonical+'.json',{...drink,url,sha:map.get(alt).sha});
assert.deepEqual(await ask('product'),temporary);
assert.equal(map.get('alternates/'+canonical+'/'+map.get(alt).sha+'.json').sha,binding.sha);
console.log('PASS both directions of photo recovery and a single deadline for both sizes');

// The public catalogue and already-pinned 0.61.0 metadata must agree.
const mandarin={...p,code:'4602441021116',brands:'Черноголовка',
 product_name_ru:'Газированный напиток &quot;Мандарин&quot;',flavors:'',
 categories_tags:['en:beverages','en:carbonated-drinks','en:sodas']};
const title='Черноголовка «Мандарин»';
for(const variety of ['&quot;Мандарин&quot;','&#34;Мандарин&#34;','&#x22;Мандарин&#x22;',
 '&amp;quot;Мандарин&amp;quot;','«Мандарин»','“Мандарин”']){
 const item=identify({...mandarin,product_name_ru:'Газированный напиток '+variety},gtin(mandarin.code));
 assert.equal(item.name,title);
 assert.equal(item.cat,'Газированные напитки')
}
const exotic=identify({...p,brands:'A&amp;B',flavors:'Лайм&nbsp;&amp; мята',product_name_ru:'Лимонад'},canonical);
assert.equal(exotic.name,'A&B Лимонад · Лайм & мята');
assert.equal(exotic.flavour,'Лайм & мята');
const stored={name:'Черноголовка Газированный напиток &quot;Мандарин&quot;',cat:'Лимонады',flavour:'',off:mandarin.code};
map.set('codes/'+gtin(mandarin.code)+'.json',stored);
assert.deepEqual((await resolveCode({op:'lookup',code:stored.off},store)).drink,
 {...stored,name:title,cat:'Газированные напитки'});
assert.equal(stored.cat,'Лимонады');
assert.equal(identify({...p,categories_tags:['en:lemonades']},canonical).cat,'Газированные напитки');
console.log('PASS provider entities, cached barcodes and a single category for sodas and lemonades')
