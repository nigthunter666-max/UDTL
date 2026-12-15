// Rebuild offline from extract.py output. The review overrides are exact GTINs only.
import {createReadStream,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {gzipSync} from 'node:zlib';
import {gtin,identify,frontURL,drinkableYogurt} from '../../supabase/functions/drink-barcode/product.mjs';
import {energyLine} from '../../supabase/functions/drink-barcode/energy.mjs';
import {catalogueText,ref} from '../../supabase/functions/drink-duplicates/reports.mjs';
import reviewed from './reviewed.json' with {type:'json'};

const items=new Map(),conflicts=new Set();
const verified=new Set(reviewed.map(([code])=>code)),reviewedInRussia=new Set();
const word=/[a-zа-яё]{2}/iu;
const exclude=/^(?:syrups?|tea-bags|dried-teas|coffee-beans|ground-coffees|instant-coffees|powdered-drinks|drink-mixes|yogurts|desserts|cheeses|soups|sauces|ice-creams|biscuits|food-supplements|chocolates|candies|baby-foods|fruit-purees|jams|whey-proteins|condensed-milks|milk-powders|coffee-capsules|alcohol-free-wines)$/;
const generic=/^(?:vin(?: rouge| blanc| ros[eé])?|vino(?: tinto| blanco)?|champagne|red wine|white wine|wein|bier|bi[eè]re|lait(?: entier| demi[- ]écrémé)?|whole milk|eau(?: minérale| de source)?|cola|jus (?:de pomme|d.orange)|orange juice|apple juice|water|juice|soda|tea|milk|coffee|beer|wine|drink|energy drink|вода|сок|молоко|чай|кофе|пиво|вино|энергетик|напиток|газированный напиток|кефир|квас|неизвестно|test|тест)$/iu;
const liquid=/\d\s*(?:[cмm]?[lл]|fl\.?\s*oz|litres?|литр[ао]?в?)(?:$|[ .×x])/iu;
const dry=/\b(?:bags?|leaves|powder|beans?|capsules?|sachets?|instant|ground|loose|infusettes|teebeutel|kapseln|pods)\b|пакетик|байховый|листовой|гранулированн|пирамидк|молотый/iu;
const volume=/\s+\d+(?:[.,]\d+)?\s*(?:л|мл|cl|ml|l|литр(?:а|ов)?)\.?$/iu;
function add(p){
 const id=gtin(p.code);
 if(p.ru&&verified.has(p.code))reviewedInRussia.add(p.code);
 if(!id||conflicts.has(id)||!p.title||!p.photo)return;
 const tags=p.categories_tags.map(t=>t.replace(/^[a-z]{2}:/,''));
 const title=catalogueText(p.title);
 if(!word.test(title)||tags.some(t=>exclude.test(t)&&!(drinkableYogurt(tags)&&/^(desserts|yogurts)$/.test(t)))||
   /(?:порошок|концентрат|сироп|растворимы[йе]|заваривани|соус|мороженое|кофе в з[её]рнах|в пакетиках|сухо[йе] (?:молоко|напиток|смесь)|шоколадный батончик|мармелад|конфет|леденц|шампунь|уксус)/i.test(title))return;
 const image_front_url=frontURL(p.code,p.photo);
 if(!image_front_url)return;
 const brands=/^(?:ооо|оао|зао|ао|ип|пао)\s/i.test(p.brands)?'':p.brands;
 const product={...p,product_name:title,brands,image_front_url};
 const drink=identify(product,id);
 const inferred=!!drink.inferred;
 if(drink.error||p.energyOnly&&drink.cat!=='Энергетики')return;
 if(['Чай','Кофе','Какао','Цикорий'].includes(drink.cat)&&
    (dry.test(title)||(!liquid.test(p.quantity||'')&&!/iced|cold brew|ice tea|холодный чай|frappuccino|eistee|thé glacé/i.test(title)&&
     !tags.some(t=>['iced-teas','iced-coffees','coffee-drinks'].includes(t)))))return;
 if(/\b(?:powder|concentrate|capsules|syrup|sauce|pudding|drops|tablets|gummies)\b|смотка упаковк|сгущ[её]нн|пастеризованн[а-я]* сыр|конфет|шоколадн[а-я]* плитк/iu.test(title))return;
 if((inferred&&/^(?:сок|нектар|компот|смузи|морс)$/i.test(title))||generic.test(drink.name)||!word.test(drink.name)||/[<>]|&(?:#?\w+);|https?:|\[UDTL|�/i.test(drink.name))return;
 let short=drink.name.replace(volume,'').trim();
 if(inferred&&['Пиво','Безалкогольное пиво','Квас'].includes(drink.cat)){
  short=short.replace(/ (?:ж ?б|ж\/б|пэт|стекло)$/iu,'').replace(/ (?:[01][.,](?:33|45|47|5|9)|2[.,]5)$/u,'').trim()
 }
 if(short.length>=4&&word.test(short)&&!generic.test(short))drink.name=short;
 if(!brands&&generic.test(short))return;
 if(inferred&&!brands&&!/[а-яёa-z]{3}/i.test(short.replace(/молоко|кефир|напиток|айран|йогурт|ряженка|смузи|вода|пиво|сидр|водка|молочный|коктейль|светлое|питьевое|пастеризованное|классический|классическое/gi,'')))return;
 // Unbranded exports often still contain the full brand and line in the name.
 const branded=!!brands||drink.cat==='Энергетики'&&energyLine(drink.name);
 const row=[p.code,drink.cat,drink.name,p.photo,p.ru,inferred,branded];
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
const unbranded=new Map();
for(const [id,[,cat,name,,,inferred,branded]] of items){
 if(branded)continue;
 const key=ref({name,cat});
 if(!unbranded.has(key))unbranded.set(key,[]);
 unbranded.get(key).push({id,tagged:cat==='Энергетики'&&!inferred})
}
for(const group of unbranded.values()){
 if(group.length<2)continue;
 // A guessed category must not displace a unique, explicitly tagged product.
 const tagged=group.filter(row=>row.tagged);
 for(const row of group)if(tagged.length!==1||!row.tagged)items.delete(row.id)
}
for(const row of reviewed){
 if(!gtin(row[0])||!frontURL(row[0],row[3]))throw Error('Invalid review');
 items.set(gtin(row[0]),[...row,reviewedInRussia.has(row[0]),false])
}
const entries=[...items.entries()].sort(([a],[b])=>a<b?-1:1);
const categories=[...new Set(entries.map(([,row])=>row[1]))].sort();
// Adjacent GTINs often share the brand, barcode prefix and label language.
// Group neighbours so gzip can reuse them without decompressing the whole file.
const blocks=[],upperBounds=[],blockSize=512;
const unique=new Set(),counts={},stats={codes:0,products:0,russia:0,ean46:0,inferred:0,reviewed:reviewed.length};
for(const [id,[code,cat,name,file,ru,inferred]] of entries){
 unique.add(ref({cat,name}));
 stats.codes++;if(code.startsWith('46'))stats.ean46++;if(ru)stats.russia++;if(inferred)stats.inferred++;
 counts[cat]=(counts[cat]||0)+1;
 const flags=Number(ru)+2*Number(inferred)+4*Number(verified.has(code));
 if(!blocks.length||blocks.at(-1).length===blockSize)blocks.push([]);
 blocks.at(-1).push([code,categories.indexOf(cat),name,file,flags]);
 upperBounds[blocks.length-1]=id
}
stats.products=unique.size;
const encoded=blocks.map(rows=>gzipSync(JSON.stringify(rows),{level:9}).toString('base64'));
const text=JSON.stringify({source:'Open Food Facts',license:'ODbL-1.0',stats,categories,upperBounds,blocks:encoded},null,1)+'\n';
console.log(stats,counts,'bytes',Buffer.byteLength(text),'conflicts',conflicts.size);
if(stats.products<1000)throw Error('Missing or incomplete source dataset');
// Leave space for function sources and API encoding under the 5 MB limit.
if(Buffer.byteLength(text)>3_400_000)throw Error('Repack the catalogue before deploying drink-barcode');
writeFileSync(new URL('../../supabase/functions/drink-barcode/catalogue.json',import.meta.url),text);
