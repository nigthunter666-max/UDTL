// Rebuild offline from extract.py output. The review overrides are exact GTINs only.
import {createReadStream,readFileSync,writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {gtin,identify,frontURL,archiveURL,drinkableYogurt} from '../../supabase/functions/drink-barcode/product.mjs';
import {energyLine} from '../../supabase/functions/drink-barcode/energy.mjs';
import {catalogueText,ref} from '../../supabase/functions/drink-duplicates/reports.mjs';
import reviewed from './reviewed.json' with {type:'json'};
import corrections from './verified1106.json' with {type:'json'};
import packages from '../../supabase/functions/drink-barcode/corrections113.json' with {type:'json'};
import markets from './markets.json' with {type:'json'};

import {retail,byCategory} from './retail.mjs';
import {supplement} from './supplement.mjs';
import {reviewedLabel,extraSize} from './clean1107.mjs';
import {volumeMl,checkedVolumes} from './volume.mjs';
import reference from './preparations.json' with {type:'json'};

const items=new Map(),conflicts=new Set();
const proposals=new Map(),rejected=new Set();
// Multiple source records can normalize to the same GTIN. Only remove
// automatic imports when every available record names France alone.
const frenchOnly=new Set(),otherMarkets=new Set();
function propose(p){
 const id=gtin(p.code);
 if(!id||items.has(id)||rejected.has(id))return;
 const row=supplement(p);
 if(!row)return;
 const prev=proposals.get(id);
 if(prev&&(prev[1]!==row[1]||prev[2]!==row[2])){
  proposals.delete(id);rejected.add(id);return
 }
 if(!prev||!prev[3]&&row[3])proposals.set(id,row)
}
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

// An optional hint for the picker only. Never change the rating key or a
// scan result. If sources disagree on a quantity, leave it out.
const volumes=new Map();
function noteVolume(code,ml){
 if(!ml)return;
 volumes.set(code,volumes.has(code)&&volumes.get(code)!==ml?null:ml)
}
for(const [code,ml] of checkedVolumes)noteVolume(code,ml);
for(const file of process.argv.slice(2)){
 const source=createInterface({input:createReadStream(file),crlfDelay:Infinity});
 for await(const line of source)if(line){
  const p=JSON.parse(line);
  const id=gtin(p.code);
  if(id)(p.franceOnly?frenchOnly:otherMarkets).add(id);
  if(id&&(p.ru||verified.has(p.code)||retail.has(id)))noteVolume(p.code,volumeMl(p.quantity));
  if(!p.supplementOnly)add(p);
  propose(p)
 }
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
const photos={},orientation={},reviewedIds=new Set();
for(const [code,cat,name,file,raw,rotation] of reviewed){
 const id=gtin(code);
 if(!id||!(file==='archive'?archiveURL(code,raw):frontURL(code,file))||reviewedIds.has(id))throw Error('Invalid review '+code);
 reviewedIds.add(id);
 const ru=reviewedInRussia.has(code)||!!markets[code]?.source||retail.get(id)?.market==='RU';
 if(raw!==undefined&&(!Number.isSafeInteger(raw)||raw<1))throw Error('Check archive photo '+code);
 if(rotation!==undefined){
  if(!raw||![3,6,8].includes(rotation))throw Error('Check orientation '+code);
  orientation[code]=rotation
 }
 items.set(id,[code,cat,name,file,ru,false,true,raw])
}
// A retailer may sell the same drink under another GTIN. Only use explicit
// pairs. Never borrow a barcode, country or rating from a similar name.
for(const [code,{label}] of Object.entries(markets)){
 if(!label)continue;
 const source=items.get(gtin(label)),id=gtin(code);
 if(!id||items.has(id)||conflicts.has(id)||!verified.has(label)||!source?.[7])throw Error('Check package '+code);
 items.set(id,[code,...source.slice(1),label]);
 // Share the exact verified JPEG across these codes, even on a CDN outage.
 photos[label]=readFileSync(new URL('../../tests/fixtures/catalogue/'+label+'.jpg',import.meta.url)).toString('base64')
}
// Apply supplemental data after the original deduplication pass. New
// guesses cannot displace an existing label or change its rating key.
const illustrated=new Set(),existingKeys=new Set();
for(const [id,{code,cat,name,art,unit,market}] of retail){
 const current=items.get(id);
 if(current){
  if(unit||current[1]!==cat||current[2]!==name)throw Error('Retail conflict '+code);
  if(market==='RU')current[4]=true;
  continue
 }
 if(conflicts.has(id))throw Error('Ambiguous code '+code);
 // A matching retailer confirms the market. Don't discard an OFF front
 // photo just because the category first came from the supplement.
 const proposed=proposals.get(id);
 if(!unit&&proposed?.[0]===code&&proposed[1]===cat&&proposed[2]===name&&frontURL(code,proposed[3])){
  items.set(id,[code,cat,name,proposed[3],market==='RU',false,true]);
  continue
 }
 illustrated.add(id);
 items.set(id,[code,cat,name,art,market==='RU',false,true])
}
// OFF's selected front shows the barcode on the back of the can. Only
// exclude that revision, preserving the retail label and future fronts.
for(const [code,back] of [['4600682054016','front_en.3.400']]){
 const id=gtin(code),row=items.get(id);
 if(row?.[3]!==back||verified.has(code)||!retail.has(id))continue;
 row[3]=retail.get(id).art;
 illustrated.add(id)
}
for(const [,cat,name] of items.values())existingKeys.add(ref({cat,name}));
const ambiguous=new Set(),singleton=new Set();
for(const [id,[,cat,name,,,,branded]] of proposals){
 if(items.has(id)||conflicts.has(id)||branded)continue;
 const key=ref({cat,name});
 if(singleton.has(key)||existingKeys.has(key))ambiguous.add(key);
 singleton.add(key)
}
for(const [id,row] of proposals){
 const [code,cat,name,file,,,branded]=row;
 if(items.has(id)||conflicts.has(id)||file&&!frontURL(code,file)||
    !branded&&ambiguous.has(ref({cat,name})))continue;
 if(!file){
  if(!byCategory.has(cat)||!branded)throw Error('Missing category image '+code);
  row[3]=byCategory.get(cat);
  illustrated.add(id)
 }
 items.set(id,row)
}
// Do this after disambiguation: excluding one package must not let an
// unbranded namesake back in. Keep explicit label reviews and retailer
// evidence, particularly goods imported into Russia.
const excludedKeys=new Set();
let excludedFrance=0;
for(const id of frenchOnly){
 if(otherMarkets.has(id)||reviewedIds.has(id)||retail.has(id))continue;
 const row=items.get(id);
 if(!row||row[4]||row[8])continue;
 excludedKeys.add(ref({cat:row[1],name:row[2]}));
 items.delete(id);illustrated.delete(id);excludedFrance++
}
console.log('France-only automatic imports excluded',excludedFrance);
// Review only the exact packaging and label the evidence was collected for.
// A change upstream needs a new review, not a fuzzy match on the brand.
for(const [code,[cat,label,target,name,ml,url]] of Object.entries(corrections)){
 const row=items.get(gtin(code));
 if(!row||row[0]!==code||row[1]!==cat||row[2]!==label||illustrated.has(gtin(code)))throw Error('Stale correction '+code);
 row[1]=target;
 if(url){
  row[2]=name;row[4]=true;row[5]=false;
  volumes.set(code,ml)
 }
}
for(const row of items.values())row[2]=reviewedLabel(row[0],row[1],row[2]);
for(const [code,[cat,label,target]] of Object.entries(packages)){
 const id=gtin(code),row=items.get(id);
 // identify() also rejects these non-drinks before the deduplication pass.
 if(!row&&!target)continue;
 if(!row||row[0]!==code||row[1]!==cat||row[2]!==label||retail.has(id)||verified.has(code))
  throw Error('Review changed packaging '+code);
 if(!target){items.delete(id);illustrated.delete(id);continue}
 row[1]=target;
 if(illustrated.has(id))row[3]=byCategory.get(target)
}
const entries=[...items.entries()].sort(([a],[b])=>a<b?-1:1);
for(const code of checkedVolumes.keys()){
 if(items.get(gtin(code))?.[0]!==code||!retail.has(gtin(code)))throw Error('Missing retail volume source '+code)
}
// The instant chicory reference can explain an unknown scan. It must
// never produce a drink, a review key or a proof of purchase.
const preparations={};
for(const [code,name,url] of reference){
 const id=gtin(code);
 if(!id||code.length!==13||items.has(id)||Object.hasOwn(preparations,code)||
    !name||name.length>90||/[<>]|https?:/i.test(name)||
    !(url==='https://world.openfoodfacts.org/product/'+code||/^https:\/\/vodovoz\.ru\/catalog\/tsikoriy\/\d+\/$/.test(url)))
  throw Error('Check reference '+code);
 preparations[code]=name
}
// Keep implausible OFF quantities out until the units can be verified.
const suspectMl=new Set(['4602441026678','4902494110042']);
const packageMl={};
const categories=[...new Set(entries.map(([,row])=>row[1]))].sort();
// The photo field is ignored by the search worker. Intern recurring OFF
// filenames and illustration keys without moving the fields it reads.
const frequency=new Map();
for(const [,[,,,file]] of entries)frequency.set(file,(frequency.get(file)||0)+1);
const files=[...frequency.keys()].sort((a,b)=>frequency.get(b)-frequency.get(a)).slice(0,512);
const fileIndex=new Map(files.map((file,i)=>[file,i]));
// Adjacent GTINs often share the brand, barcode prefix and label language.
// Group neighbours so gzip can reuse them without decompressing the whole file.
const blocks=[],upperBounds=[],blockSize=2048;
const unique=new Set(),counts={},stats={codes:0,products:0,russia:0,ean46:0,inferred:0,reviewed:reviewed.length,alternate:0,illustrated:illustrated.size};
for(const [id,[code,cat,name,file,ru,inferred,,raw,label]] of entries){
 unique.add(ref({cat,name}));
 stats.codes++;if(code.startsWith('46'))stats.ean46++;if(ru)stats.russia++;if(inferred)stats.inferred++;
 counts[cat]=(counts[cat]||0)+1;
 const flags=Number(ru)+2*Number(inferred)+4*Number(verified.has(code))+8*Number(!!label)+16*Number(illustrated.has(id))
  +32*Number(!!retail.get(id)?.unit);
 if(label)stats.alternate++;
 const ml=volumes.get(code);
 if(ml&&(ru||verified.has(code))&&!(flags&32)&&!suspectMl.has(code))packageMl[code]=ml;
 if(!packageMl[code]&&!(flags&32)&&!suspectMl.has(code)){
  const stated=extraSize(code,name);
  if(stated)packageMl[code]=stated
 }
 if(!blocks.length||blocks.at(-1).length===blockSize)blocks.push([]);
 const row=[code,categories.indexOf(cat),name,fileIndex.get(file)??file,flags];
 if(raw)row.push(raw);
 if(label)row.push(label);
 blocks.at(-1).push(row);
 upperBounds[blocks.length-1]=id
}
stats.products=unique.size;
// Some drinks have a second package outside France. Count only the
// rating keys which disappeared entirely, not every excluded package.
for(const key of unique)excludedKeys.delete(key);
stats.excludedFrance={codes:excludedFrance,products:excludedKeys.size};
// Keep standard gzip and the existing row layout for older workers.
const pack=spawnSync(process.env.PYTHON||'python3',[fileURLToPath(new URL('compress.py',import.meta.url)),String(blocks.length)],{
 input:blocks.map(rows=>JSON.stringify(rows)).join('\n')+'\n',encoding:'utf8',maxBuffer:12_000_000
});
if(pack.status!==0)throw pack.error||Error(pack.stderr||'Compression failed');
const encoded=pack.stdout.trim().split('\n');
if(encoded.length!==blocks.length)throw Error('Incomplete catalogue');
const revision=createHash('sha256').update(JSON.stringify([categories,files,encoded,packageMl,preparations])).digest('hex');
const text=JSON.stringify({revision,source:'Open Food Facts + UDTL',license:'ODbL-1.0',stats,categories,files,upperBounds,blocks:encoded,photos,orientation,packageMl,preparations},null,1)+'\n';
console.log(stats,counts,'bytes',Buffer.byteLength(text),'conflicts',conflicts.size);
if(stats.products<1000)throw Error('Missing or incomplete source dataset');
// Leave space for function sources and API encoding under the 5 MB limit.
if(Buffer.byteLength(text)>3_400_000)throw Error('Repack the catalogue before deploying drink-barcode');
writeFileSync(new URL('../../supabase/functions/drink-barcode/catalogue.json',import.meta.url),text);
