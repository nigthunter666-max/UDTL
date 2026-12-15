import {catalogueEntry,catalogueText} from '../drink-duplicates/reports.mjs';

// Canonical GTIN, keeping EAN-8, UPC-A and their zero-padded representations identical.
export function gtin(value) {
  if (typeof value !== 'string' || !/^(?:\d{8}|\d{12,14})$/.test(value) || /^0+$/.test(value)) return null;
  const code = value.padStart(14, '0');
  let sum = 0;
  for (let i=0; i<14; ++i) sum += Number(code[i]) * (i%2 ? 1 : 3);
  return sum%10 === 0 ? code : null;
}

const fields='code,product_name_ru,product_name,product_name_en,brands,categories_tags,flavors,flavors_tags,image_front_url,image_front_small_url';
const headers={'User-Agent':'UDTL/0.61.1 (https://github.com/nigthunter666-max/UDTL)'};
const clean=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/gu,' ').trim():'';
const key=s=>s.toLowerCase().replace(/[^a-zа-яё0-9]/gu,'');
const categories=[
 ['Безалкогольное пиво',/non-alcoholic-beers?|alcohol-free-beers?|безалкогольное-пиво/],
 ['Энергетики',/energy-drinks?|энергетик|энергетические-напитки/],
 ['Спортивные напитки',/sports-drinks?|isotonic-drinks?|спортивные-напитки/],
 ['Соджу',/soju|соджу/],['Саке',/sake|саке/],['Сидр',/ciders?|сидр/],
 ['Пиво',/beers?|лагер|пиво/],['Игристое вино',/sparkling-wines?|champagnes?|игристое-вино/],
 ['Вино',/wines?|вино/],['Виски',/whisk(?:y|ies|ey|eys)|виски/],['Водка',/vodkas?|водка/],
 ['Коньяк',/cognacs?|коньяк/],['Джин',/gins?|джин/],['Ром',/rums?|ром/],
 ['Текила',/tequilas?|текила/],['Ликёры',/liqueurs?|ликёр/],
 ['Вермут',/vermouths?|вермут/],['Медовуха',/meads?|медовуха/],['Бренди',/brand(?:y|ies)|бренди/],
 ['Настойки',/настойки/],['Безалкогольные коктейли',/mocktails?|non-alcoholic-cocktails?|безалкогольные-коктейли/],
 ['Алкогольные коктейли',/alcoholic-cocktails?|алкогольные-коктейли/],
 ['Квас',/kvass|kvas|квас/],['Компоты',/компоты/],['Морсы',/морсы/],
 ['Цикорий',/chicory-drinks?|цикорий/],['Кофе',/coffees?|coffee-drinks?|кофе/],
 ['Чай',/teas?|tea-drinks?|чай/],['Какао',/cocoa-drinks?|hot-chocolates?|какао/],
 ['Смузи',/smoothies?|смузи/],['Молочные коктейли',/milkshakes?|flavoured-milks?|chocolate-milks?|молочные-коктейли/],
 ['Растительные напитки',/plant-based-milks?|plant-milks?|milk-substitutes?|(?:oat|soy|almond|rice)-drinks?/],
 ['Кисломолочные напитки',/yogurt-drinks?|drinkable-yogurts?|kefirs?|fermented-milks?|кефир/],
 ['Молоко',/milks?|молоко/],['Соки',/juices?|fruit-nectars?|соки/],
 ['Газированные напитки',/lemonades?|лимонады?/],['Вода',/waters?|вода/],
 ['Газированные напитки',/sodas?|colas?|carbonated-drinks?|газированные-напитки/]
];
function category(tags) {
  if(!Array.isArray(tags))return;
  const list=tags.slice(0,100).map(t=>clean(t).toLowerCase().replace(/^[a-z]{2}:/,''));
  if(!list.some(t=>/^(?:beverages|drinks|напитки|milks|milk|drinkable-yogurts|kefirs|alcoholic-beverages|waters|sodas|lemonades?|лимонады?|energy-drinks|iced-teas|fruit-juices)$/.test(t)))return;
  if(list.some(t=>/^(?:syrups|coffee-beans|ground-coffees|tea-bags|dried-teas|powdered-drinks|drink-mixes)$/.test(t)))return;
  return categories.find(([,pattern])=>{
    const re=new RegExp('(?:^|-)(?:'+pattern.source+')$','u');
    return list.some(t=>re.test(t))
  })?.[0]
}

function photoURL(value){
  return typeof value==='string'&&/^https:\/\/images\.openfoodfacts\.org\/images\/products\/[\d/]+\/front(?:_[a-z]{2,3})?\.\d+\.(?:400|200)\.jpg$/.test(value)
}
export function identify(p,code) {
  if(!p||gtin(p.code)!==code)return {error:'not_found'};
  const cat=category(p.categories_tags);
  if(!cat)return {error:'category'};
  const title=catalogueText(p.product_name_ru)||catalogueText(p.product_name)||catalogueText(p.product_name_en);
  const brand=catalogueText(p.brands).split(',')[0].trim();
  const flavour=catalogueText(p.flavors)||(Array.isArray(p.flavors_tags)?p.flavors_tags.slice(0,3)
    .map(v=>catalogueText(v).replace(/^[a-z]{2}:/,'').replaceAll('-',' ')).filter(Boolean).join(', '):'');
  if(!key(title)||title.startsWith('[UDTL')||flavour.length>60)return {error:'incomplete'};
  const shortBrand=brand.length<=30&&key(brand)&&!key(title).includes(key(brand))&&!key(brand).includes(key(title));
  let name=shortBrand?brand+' '+title:title;
  if(flavour&&!key(name).includes(key(flavour)))name+=' · '+flavour;
  name=catalogueEntry({cat,name}).name;
  if(name.length>(['Соджу','Цикорий'].includes(cat)?90:100))return {error:'incomplete'};
  const url=[p.image_front_url,p.image_front_small_url].find(photoURL);
  if(!url)return {error:'no_photo'};
  return {name,cat,flavour,off:p.code,url}
}
async function request(url,limit,photo=false){
  const res=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(6500)});
  if(res.status===404)return null;
  if(!res.ok||!res.body)throw Error('catalogue');
  if(photo&&!res.headers.get('content-type')?.toLowerCase().startsWith('image/jpeg'))return null;
  const reader=res.body.getReader(),out=new Uint8Array(limit);
  let length=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    if(length+value.length>limit){await reader.cancel();return null}
    out.set(value,length);length+=value.length
  }
  return out.subarray(0,length)
}
async function photo(url){
  if(!photoURL(url))return null;
  const bytes=await request(url,115000,true);
  if(!bytes||bytes.length<12||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)return null;
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  const sha=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
  let raw='';
  for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return {sha,image:btoa(raw)}
}
function visible(drink){
  if(!drink)return null;
  const {name,cat,flavour,off}=catalogueEntry(drink);
  return off?{name,cat,flavour:catalogueText(flavour),off}:{name,cat}
}
// Existing UDTL links have priority. Only catalogue data can create a new link.
// The upload service checks the pinned SHA-256 of the exact catalogue JPEG.
export async function resolveCode(input,store) {
  const code=gtin(input?.code);
  if(!code||!['lookup','product','link'].includes(input.op))return {error:'invalid_code'};
  const path='codes/'+code+'.json';
  let drink=await store.read(path);
  if(input.op==='link'&&!drink)return {error:'scan_required'};
  if(input.op!=='product'||(drink&&!drink.off))return {drink:visible(drink)};
  if(!drink){
    const number=code.startsWith('000000')?code.slice(-8):code.startsWith('0')?code.slice(1):code;
    const raw=await request('https://world.openfoodfacts.org/api/v2/product/'+number+'.json?fields='+fields,250000);
    if(!raw)return {error:'not_found'};
    const data=JSON.parse(new TextDecoder().decode(raw));
    if(data.status!==1)return {error:'not_found'};
    drink=identify(data.product,code);
    if(drink.error)return drink
  }
  let image;
  try{image=await photo(drink.url)}
  catch(e){
    if(drink.sha||!drink.url.endsWith('.400.jpg'))throw e;
    // The small front image is sometimes available while the main CDN variant fails.
  }
  if(!image&&!drink.sha&&drink.url.endsWith('.400.jpg')){
    drink.url=drink.url.replace('.400.jpg','.200.jpg');
    image=await photo(drink.url)
  }
  if(!image)return {error:'no_photo'};
  if(!drink.sha)drink=await store.insert(path,{...drink,sha:image.sha});
  if(drink.sha!==image.sha)return {error:'changed'};
  return {drink:visible(drink),image:image.image}
}
