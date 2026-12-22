import {catalogueEntry,catalogueText} from '../drink-duplicates/reports.mjs';
import {energyHint} from './energy.mjs';
import fixes from './corrections113.json' with {type:'json'};

const reviewedPacks=new Map(Object.entries(fixes).map(([code,change])=>[code.padStart(14,'0'),change]));
export const excludedPack=code=>reviewedPacks.get(code)?.[2]===null;
// Scanner and publication must agree even if the registry still contains
// the original OFF binding. Leave photos, manual decisions and stored votes alone.
export function reviewedBinding(row){
 if(!row||(!row.off&&!row.art))return row;
 const change=reviewedPacks.get(gtin(row.off||row.udtl));
 if(!change||row.cat!==change[0]||row.name!==change[1])return row;
 return change[2]?{...row,cat:change[2]}:null
}

// Canonical GTIN, keeping EAN-8, UPC-A and their zero-padded representations identical.
export function gtin(value) {
  if (typeof value !== 'string' || !/^(?:\d{8}|\d{12,14})$/.test(value) || /^0+$/.test(value)) return null;
  const code = value.padStart(14, '0');
  let sum = 0;
  for (let i=0; i<14; ++i) sum += Number(code[i]) * (i%2 ? 1 : 3);
  return sum%10 === 0 ? code : null;
}

const pictograms={
 water:['Вода'],fizzy:['Газированные напитки','Безалкогольные коктейли'],
 juice:['Соки'],sport:['Спортивные напитки'],energy:['Энергетики'],
 berry:['Морсы','Компоты','Сидр'],malt:['Квас','Пиво','Безалкогольное пиво','Медовуха'],
 milk:['Молоко','Кисломолочные напитки'],plant:['Растительные напитки'],
 smoothie:['Молочные коктейли','Смузи'],tea:['Чай'],coffee:['Кофе','Какао','Цикорий'],
 wine:['Вино','Вермут'],sparkling:['Игристое вино'],
 clear:['Водка','Джин','Саке','Соджу','Текила'],spirit:['Ликёры','Виски','Ром','Коньяк','Настойки','Бренди','Алкогольные коктейли']
};
export const byCategory=new Map(Object.entries(pictograms).flatMap(([art,cats])=>cats.map(cat=>[cat,art])));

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
 ['Кисломолочные напитки',/ayrans?|ryazhenka|ряженка|айран|yogurt-drinks?|drinkable-yogurts?|kefirs?|fermented-milks?|кефир/],
 ['Молоко',/milks?|молоко/],['Соки',/juices?|fruit-nectars?|соки/],
 ['Газированные напитки',/lemonades?|лимонады?/],['Вода',/waters?|вода/],
 ['Газированные напитки',/sodas?|colas?|carbonated-drinks?|газированные-напитки/]
].map(([cat,pattern])=>[cat,new RegExp('(?:^|-)(?:'+pattern.source+')$','u')]);
// Only use label hints when a provider supplied no specific food class.
// Match whole product types. A chocolate with a milk filling is not a drink.
const ruRules=[
 ['non-alcoholic-beers',/^(?:пиво|пивной напиток) .*?(?:безалкогольн|б\/а|non.alcoholic|alcohol.free)/i],
 ['beers',/^(?:пиво|пивной напиток)\s+.+/i],
 ['ciders',/^сидр\s+.+/i],
 ['квас',/(?:^|\s)квас(?:\s|$)/i],
 ['морсы',/(?:^|\s)морс(?:\s|$)/i],
 ['компоты',/(?:^|\s)компот(?:\s|$)/i],
 ['smoothies',/^смузи(?:\s|$)/i],
 ['kefirs',/^(?:айран|ряженка|тан|кефир|биокефир|напиток кисломолочный|кисломолочный (?:высокобелковый )?напиток)(?=$|[\s,-])/i],
 ['drinkable-yogurts',/^(?:питьевой (?:био)?йогурт|(?:био)?йогурт питьевой)(?: |$)/i],
 ['milkshakes',/^(?:(?:высокобелковый )?молочный коктейль|коктейль молочный)(?: |$)/i],
 ['milk-substitutes',/^(?:растительный напиток|напиток (?:миндальный|овсяный|кокосовый|рисовый|соевый)|(?:овсяное|соевое|миндальное|кокосовое|рисовое) молоко)(?: |$)/i],
 ['waters',/^(?:(?:не ?)?газированная вода|вода (?:дарид[аы]|черноголовка|святой источник)|bonaqua)(?: |$)/i],
 ['fruit-juices',/^(?:яблочный|ананасовый|томатный|апельсиновый|гранатовый|мультифруктовый|вишн[её]вый|персиковый) (?:сок|нектар)(?: |$)/i],
 ['sodas',/^(?:добрый cola|черноголовка cola)(?: |$)/i],
 ['energy-drinks',/^(?:red bull|adrenalin[e]? rush|monster energy|адреналин раш|ред булл)(?:$| (?:zero|original|sugar free|без сахара|energy drink)$)/i],
 ['sodas',/^(?:добрый кола|coca[- ]?cola|кока[- ]?кола|черноголовка кола|pepsi|fanta|sprite|пепси|фанта|спрайт|milkis|милкис)(?:$| (?:zero|original|classic|max|без сахара|лайм|апельсин|манго|клубника)$)/i],
 ['waters',/^(?:святой источник|аква минерале|aqua minerale|bon aqua|шишкин лес|боржоми|ессентуки №? ?[0-9]+|вода [а-яё -]*(?:питьевая|артезианская|газированная|минеральная))(?= |$)/i],
 ['energy-drinks',/^(?:энергетический напиток|напиток (?:безалкогольный )?энергетический|энергетик|adrenaline rush|red bull energy drink)(?:\s|$)/i],
 ['sodas',/^(?:лимонад|газировк[аи]|газированный (?:безалкогольный )?напиток|напиток (?:безалкогольный )?(?:сильно|слабо|средне)?газированный)(?:\s|$)/i],
 ['waters',/^(?:вода (?:питьевая|минеральная|газированная|артезианская)|минеральная вода)(?:\s|$)/i],
 ['fruit-juices',/^(?:сок|нектар)\s+(?!лимона(?: |$))/i],
 ['iced-teas',/^холодный чай(?:\s|$)/i]
];


export const drinkableYogurt=tags=>tags.some(t=>/^(?:drinkable-yogurts|yogurt-drinks)$/.test(t));
const liquidUnit=/\d\s*(?:[мm]?[лl]|литр(?:а|ов)?)\.?$/iu;
function infer(title,tags,brand,quantity){
 if(tags.length&&!tags.includes('beverages')&&!tags.every(t=>['dairies','dairy-drinks','fermented-milk-products'].includes(t)))return;
 if(!title||title.length>200||tagBlock(tags)||/тапка|кофтин|бачок или|порошков|маринад|собственный сок|со вкусом (?:кваса|молока|пива)|морожен|конфет|леденц|шоколадная|карамел|печень|сгущ|консерв|сироп|сух(?:ой|ое|ая)|растворим|порошок|шампунь|крем|соус|уксус|кислота|приправа|мыло|маска|ополаскиватель|шарик|собственном соку|пюре|концентрат|сок лимон|сок лайм|негазированный напиток/i.test(title))return;
 if(/^молоко(?: |,|$)/i.test(title)&&!/(?:кокос|миндал|овсян|соев|сухое|птичье|с сахаром|топинг|сгущ|шоколад|ультраконцентрат)/i.test(title)&&
    (liquidUnit.test(clean(quantity))||/(?:\d\s*%|пастеризованн|питьевое|безлактозное)/i.test(title))&&(brand||/^молоко [а-яёa-z]{4}/i.test(title)))return 'Молоко';
 const hint=ruRules.find(([,pattern])=>pattern.test(title))?.[0];
 return hint?category(['beverages',hint]):undefined
}
function tagBlock(tags){
 if(!drinkableYogurt(tags)&&tags.some(t=>t==='yogurts'||t==='desserts'))return true;
 return tags.some(t=>/^(?:syrups|coffee-beans|ground-coffees|tea-bags|dried-teas|powdered-drinks|drink-mixes|condensed-milks|milk-powders|ice-creams|candies|chocolates|sauces|food-supplements|instant-coffees|fruit-purees)$/.test(t))
}

function category(list) {
  if(!list.some(t=>/^(?:yogurt-drinks|milkshakes|fermented-milk-drinks|beers|non-alcoholic-beers|kvass|ciders|fruit-nectars|soju|soft-drinks|beverages|drinks|напитки|milks|milk|drinkable-yogurts|kefirs|alcoholic-beverages|waters|sodas|lemonades?|лимонады?|energy-drinks|iced-teas|fruit-juices)$/.test(t)))return;
  if(tagBlock(list))return;
  return categories.find(([,pattern])=>list.some(t=>pattern.test(t)))?.[0]
}

export function photoURL(value){
  return typeof value==='string'&&/^https:\/\/images\.openfoodfacts\.org\/images\/products\/[\d/]+\/front(?:_[a-z]{2,3})?\.\d+\.(?:400|200)\.jpg$/.test(value)
}
export function identify(p,code,allowMissingPhoto=false) {
  if(!p||gtin(p.code)!==code)return {error:'not_found'};
  // The selected OFF records are galettes and an energy gel, respectively.
  if(excludedPack(code))return {error:'category'};
  const title=catalogueText(p.product_name_ru)||catalogueText(p.product_name)||catalogueText(p.product_name_en);
  const brand=catalogueText(p.brands).split(',')[0].trim();
  const tags=Array.isArray(p.categories_tags)?p.categories_tags.slice(0,100).map(t=>clean(t).toLowerCase().replace(/^[a-z]{2}:/,'')):[];
  const tagged=category(tags);
  const previous=tagged||infer(title,tags,brand,p.quantity);
  const energy=previous?null:energyHint(title,brand,tags,clean(p.quantity),clean(p.generic_name));
  const cat=previous||(energy?'Энергетики':null);
  if(!cat)return {error:'category'};
  if(!tagged&&!brand&&/^(?:смузи|кефир|ряженка|тан|айран|вода|морс|компот|пиво|сидр|водка|молоко|сок|нектар|кисломолочный напиток)(?:[ .,0-9%лм-]*)$/iu.test(title))return {error:'incomplete'};
  const flavour=catalogueText(p.flavors)||(Array.isArray(p.flavors_tags)?p.flavors_tags.slice(0,3)
    .map(v=>catalogueText(v).replace(/^[a-z]{2}:/,'').replaceAll('-',' ')).filter(Boolean).join(', '):'');
  if(!key(title)||title.startsWith('[UDTL')||flavour.length>60)return {error:'incomplete'};
  const shortBrand=brand.length<=30&&key(brand)&&!key(title).includes(key(brand))&&!key(brand).includes(key(title));
  let name=shortBrand?brand+' '+title:title;
  if(flavour&&!key(name).includes(key(flavour)))name+=' · '+flavour;
  name=catalogueEntry({cat,name}).name;
  if(name.length>(['Соджу','Цикорий'].includes(cat)?90:100))return {error:'incomplete'};
  const url=[p.image_front_url,p.image_front_small_url].find(photoURL);
  if(!url&&(!allowMissingPhoto||p.image_front_url||p.image_front_small_url))return {error:'no_photo'};
  return {name,cat,flavour,off:p.code,url,...(tagged||energy==='tag'?{}:{inferred:true})}
}

export function frontURL(code, file) {
  if(!gtin(code)||!/^front(?:_[a-z]{2,3})?\.\d+\.(?:200|400)$/.test(file))return null;
  const path=code.length===8?code:code.replace(/^(\d{3})(\d{3})(\d{3})(\d+)$/,'$1/$2/$3/$4');
  return 'https://images.openfoodfacts.org/images/products/'+path+'/'+file+'.jpg'
}

// Only selected, visually checked image IDs from the public OFF archive.
export function archiveURL(code,raw){
  if(!gtin(code)||!Number.isSafeInteger(raw)||raw<1)return null;
  const path=code.length===8?code:code.replace(/^(\d{3})(\d{3})(\d{3})(\d+)$/,'$1/$2/$3/$4');
  return 'https://openfoodfacts-images.s3.eu-west-3.amazonaws.com/data/'+path+'/'+raw+'.400.jpg'
}
