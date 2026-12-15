// Rebuild offline from extract.py output. The review overrides are exact GTINs only.
import {createReadStream,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {gzipSync} from 'node:zlib';
import {gtin,identify,frontURL} from '../../supabase/functions/drink-barcode/product.mjs';
import {catalogueText,ref} from '../../supabase/functions/drink-duplicates/reports.mjs';
import reviewed from './reviewed.json' with {type:'json'};

const items=new Map(),conflicts=new Set();
const word=/[a-zа-яё]{2}/iu;
const exclude=/^(?:syrups?|tea-bags|dried-teas|coffee-beans|ground-coffees|instant-coffees|powdered-drinks|drink-mixes|yogurts|desserts|cheeses|soups|sauces|ice-creams|biscuits|food-supplements|chocolates|candies|baby-foods|fruit-purees|jams|whey-proteins|condensed-milks|milk-powders|coffee-capsules|alcohol-free-wines)$/;
const generic=/^(?:vin(?: rouge| blanc| ros[eé])?|vino(?: tinto| blanco)?|champagne|red wine|white wine|wein|bier|bi[eè]re|lait(?: entier| demi[- ]écrémé)?|whole milk|eau(?: minérale| de source)?|cola|jus (?:de pomme|d.orange)|orange juice|apple juice|water|juice|soda|tea|milk|coffee|beer|wine|drink|energy drink|вода|сок|молоко|чай|кофе|пиво|вино|энергетик|напиток|газированный напиток|кефир|квас|неизвестно|test|тест)$/iu;
const liquid=/\d\s*(?:[cмm]?[lл]|fl\.?\s*oz|litres?|литр[ао]?в?)(?:$|[ .×x])/iu;
const dry=/\b(?:bags?|leaves|powder|beans?|capsules?|sachets?|instant|ground|loose|infusettes|teebeutel|kapseln|pods)\b|пакетик|байховый|листовой|гранулированн|пирамидк|молотый/iu;
const volume=/\s+\d+(?:[.,]\d+)?\s*(?:л|мл|cl|ml|l|литр(?:а|ов)?)\.?$/iu;
const ruRules=[
 ['energy-drinks',/^(?:red bull|adrenalin[e]? rush|monster energy|адреналин раш|ред булл)(?:$| (?:zero|original|sugar free|без сахара|energy drink)$)/i],
 ['sodas',/^(?:добрый кола|coca[- ]?cola|кока[- ]?кола|черноголовка кола|pepsi|fanta|sprite|пепси|фанта|спрайт|milkis|милкис)(?:$| (?:zero|original|classic|max|без сахара|лайм|апельсин|манго|клубника)$)/i],
 ['waters',/^(?:святой источник|аква минерале|aqua minerale|bon aqua|шишкин лес|боржоми|ессентуки №? ?[0-9]+|вода [а-яё -]*(?:питьевая|артезианская|газированная|минеральная))(?= |$)/i],
 ['energy-drinks',/^(?:энергетический напиток|напиток (?:безалкогольный )?энергетический|энергетик|adrenaline rush|red bull energy drink)(?:\s|$)/i],
 ['sodas',/^(?:лимонад|газировк[аи]|газированный (?:безалкогольный )?напиток|напиток (?:безалкогольный )?(?:сильно|слабо|средне)?газированный)(?:\s|$)/i],
 ['waters',/^(?:вода (?:питьевая|минеральная|газированная|артезианская)|минеральная вода)(?:\s|$)/i],
 ['fruit-juices',/^(?:сок|нектар)\s+(?!лимона(?: |$))/i],
 ['kvass',/^квас(?:\s|$)/i],['морсы',/^морс(?:\s|$)/i],['компоты',/^компот(?:\s|$)/i],
 ['iced-teas',/^холодный чай(?:\s|$)/i],['kefirs',/^кефир(?:\s|$)/i],
 ['non-alcoholic-beers',/^пиво .*безалкогольн/i],['beers',/^пиво (?:светлое|тёмное|темное|пастеризованное|фильтрованное)(?:\s|$)/i]
];

function add(p){
 const id=gtin(p.code);
 if(!id||conflicts.has(id)||!p.title||!p.photo)return;
 const tags=p.categories_tags.map(t=>t.replace(/^[a-z]{2}:/,''));
 const title=catalogueText(p.title);
 if(!word.test(title)||tags.some(t=>exclude.test(t))||
   /(?:порошок|концентрат|сироп|растворимы[йе]|заваривани|соус|мороженое|кофе в з[её]рнах|в пакетиках|сухо[йе]|шоколадный батончик|мармелад|конфет|леденц|шампунь|уксус)/i.test(title))return;
 const image_front_url=frontURL(p.code,p.photo);
 if(!image_front_url)return;
 const brands=/^(?:ооо|оао|зао|ао|ип|пао)\s/i.test(p.brands)?'':p.brands;
 const product={...p,product_name:title,brands,image_front_url};
 let drink=identify(product,id);
 let inferred=false;
 // Supplement only empty or generic beverage tags, never override a food category.
 if(drink.error==='category'&&(!tags.length||tags.includes('beverages'))){
  const match=ruRules.find(([,pattern])=>pattern.test(title));
  if(!match)return;
  drink=identify({...product,categories_tags:['en:beverages','en:'+match[0]]},id);
  inferred=true
 }
 if(drink.error)return;
 if(['Чай','Кофе','Какао','Цикорий'].includes(drink.cat)&&
    (dry.test(title)||(!liquid.test(p.quantity||'')&&!/iced|cold brew|ice tea|холодный чай|frappuccino|eistee|thé glacé/i.test(title)&&
     !tags.some(t=>['iced-teas','iced-coffees','coffee-drinks'].includes(t)))))return;
 if(/\b(?:powder|concentrate|capsules|syrup|sauce|pudding|drops|tablets|gummies)\b|смотка упаковк|сгущ[её]нн|пастеризованн[а-я]* сыр|конфет|шоколадн[а-я]* плитк/iu.test(title))return;
 if(generic.test(drink.name)||!word.test(drink.name)||/[<>]|&(?:#?\w+);|https?:|\[UDTL|�/i.test(drink.name))return;
 const short=drink.name.replace(volume,'').trim();
 if(short.length>=4&&word.test(short)&&!generic.test(short))drink.name=short;
 if(!brands&&generic.test(short))return;
 const row=[p.code,drink.cat,drink.name,p.photo,p.ru,inferred,!!brands];
 const previous=items.get(id);
 if(previous&&(previous[1]!==drink.cat||previous[2]!==drink.name)){
  conflicts.add(id);items.delete(id);return
 }
 items.set(id,row)
}

for(const file of process.argv.slice(2)){
 const source=createInterface({input:createReadStream(file),crlfDelay:Infinity});
 for await(const line of source)if(line)add(JSON.parse(line))
}
// Many unrelated bottles can be labelled simply 'dry white wine'. Do not
// pre-group repeated, unbranded labels unless verified against a package.
const ambiguous=new Set(),seen=new Set();
for(const [,cat,name,,,,branded] of items.values()){
 if(branded)continue;
 const id=ref({name,cat});
 if(seen.has(id))ambiguous.add(id);
 seen.add(id)
}
for(const [id,[,cat,name,,,,branded]] of items){
 if(!branded&&ambiguous.has(ref({name,cat})))items.delete(id)
}
for(const row of reviewed){
 if(!gtin(row[0])||!frontURL(row[0],row[3]))throw Error('Invalid review');
 items.set(gtin(row[0]),[...row,items.get(gtin(row[0]))?.[4]||false,false])
}
const verified=new Set(reviewed.map(([code])=>code));
const entries=[...items.entries()].sort(([a],[b])=>a<b?-1:1);
const categories=[...new Set(entries.map(([,row])=>row[1]))].sort();
const blocks=Array.from({length:512},()=>[]);
const unique=new Set(),counts={},stats={codes:0,products:0,russia:0,ean46:0,inferred:0,reviewed:reviewed.length};
for(const [id,[code,cat,name,file,ru,inferred]] of entries){
 unique.add(ref({cat,name}));
 stats.codes++;if(code.startsWith('46'))stats.ean46++;if(ru)stats.russia++;if(inferred)stats.inferred++;
 counts[cat]=(counts[cat]||0)+1;
 const flags=Number(ru)+2*Number(inferred)+4*Number(verified.has(code));
 blocks[Number(id)%blocks.length].push([code,categories.indexOf(cat),name,file,flags])
}
stats.products=unique.size;
const encoded=blocks.map(rows=>gzipSync(JSON.stringify(rows),{level:9}).toString('base64'));
const text=JSON.stringify({source:'Open Food Facts',license:'ODbL-1.0',stats,categories,blocks:encoded},null,1)+'\n';
console.log(stats,counts,'bytes',text.length,'conflicts',conflicts.size);
if(stats.products<1000)throw Error('Missing or incomplete source dataset');
if(text.length>16*1024*1024)throw Error('Check Edge bundle size before publishing');
writeFileSync(new URL('../../supabase/functions/drink-barcode/catalogue.json',import.meta.url),text);
