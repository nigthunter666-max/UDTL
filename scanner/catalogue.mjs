// The optional text browser uses the public UDTL and OFF snapshot. No query leaves
// the worker. Search spelling must never define the identity of a rating.
import {labelInfo,fronts,limited,discontinued,origins,extraVolumes} from './labels130.mjs?v=1.11.8';
import {brandIndex,brandNames,names,fold} from '../supabase/functions/profile-style/brands121.mjs';
import {series} from '../supabase/functions/profile-style/energy121.mjs';

// Group only verified packages, never fuzzy matches.
const packLines=new Map(),brands=[...brandNames],filterBrand=new WeakMap();
for(const [brand,flavours] of Object.entries(series)){
 flavours.forEach(([,packs],flavour)=>{
  for(const pack of packs.split(' '))packLines.set(pack.split(':')[0],{brand:+brand,flavour})
 })
}
function brandFor(row){
 if(!filterBrand.has(row)){
  const pack=row.custom?null:packLines.get(row.code);
  filterBrand.set(row,pack?.brand??brandIndex(row))
 }
 return filterBrand.get(row)
}
// Only explicit label claims. An unknown sugar content is never treated as zero.
const sugarLabels={
 zero:/(?:^|[^a-zа-яё])(?:без\s+сахара|зеро|sugar[ -]?free|zero(?:\s+sugar)?|no\s+sugar|0\s*г\s*сахара)(?![a-zа-яё])/iu,
 less:/(мало сахара|пониженн\S* содержани\S* сахара|меньше сахара|low sugar|reduced sugar|less sugar)/iu,
 added:/(без (?:добавления|добавленного) сахара|no added sugar)/iu
};
export function lineFor(query){
 const term=fold(query||'');
 if(!term||/^\d+$/.test(term))return;
 const idx=names.findIndex(words=>words.includes(term));
 if(idx>=0)return idx
}

const latin=['a','b','v','g','d','e','zh','z','i','y','k','l','m','n','o','p','r','s','t','u','f','h','ts','ch','sh','sch','','y','','e','yu','ya'];
function spelling(s){
 const base=s.toLowerCase().normalize('NFKD').replace(/и\u0306/g,'й').replace(/\p{M}/gu,'')
 // Skip the Cyrillic aliases for labels already written in Latin script.
 const label=/[а-я]/.test(base)?base
  .replace(/энерджи|енерджи/g,'energy').replace(/монст[еэ]?р(?=$|[^а-я])/g,'monster')
  .replace(/(?<![а-яa-z])(?:ашку[дd]и|ашкьюди|нqd)(?![а-яa-z])/gu,'hqd')
  .replace(/(?<![а-яa-z])бай(?=\s+баста)/gu,'by')
  .replace(/фл[еэ]ш(?:[ -]?ап)?/g,m=>m.length>4?'flashup':'flash')
  .replace(/драйв(?:[ -]?ми)?/g,m=>m.length>5?'driveme':'drive')
  .replace(/(?<![а-я])берн(?=$|[^а-я])/g,'burn').replace(/рок[ -]?стар/g,'rockstar')
  .replace(/(?<![а-я])р[еэ]д[ -]?булл?(?![а-я])/g,'redbull')
  .replace(/(?<![а-я])горил{1,2}а(?![а-я])/g,'gorilla')
  .replace(/джастер/g,'juster').replace(/грин(?=$|[^а-я])/g,'green').replace(/буст/g,'boost')
  .replace(/джин[ -]?ро/g,'jinro').replace(/чамисуль?/g,'chamisul')
  .replace(/(?<![а-я])леру(?=$|[^а-я])/g,'leroux').replace(/чикоре[ -]?латте/g,'chicoreelatte')
  .replace(/[а-я]/g,c=>latin[c.charCodeAt(0)-1072]):base;
 return label.replace(/[^\p{L}\p{N}]+/gu,'')
  .replace(/adrenaline?(?:rash|rush)?/g,'adrenalin').replace(/redbull?/g,'redbull')
  .replace(/dobr(?:iy|yi|yy|y)/g,'dobry').replace(/koka|coca/g,'coca')
  .replace(/sodzh[au]/g,'soju').replace(/kola/g,'cola').replace(/sprait|sprayt/g,'sprite').replace(/bezsahara/g,'zero')
  .replace(/adrenalinsilver(?:energy)?/g,'adrenalinzero')
}
// LIT prints English names on cans and lists these flavours in Russian.
// Only expand a branded query. Keep distinct drinks such as Blueberry and
// Blueberry Donut separate, including when searching across categories.
const litFlavours=new Map([
 ['манго кокос','Mango Coconut'],['классик','Classic'],['ориджинал','Original'],
 ['оригинал','Original'],['оригинал зеро','Original Zero Sugar'],['турбо','Turbo Zero'],
 ['турбо зеро','Turbo Zero'],['клубничная жвачка','Strawberry Bubblegum'],
 ['малина','Raspberry'],['персик','Peach Mango'],['черника','Blueberry'],
 ['цитрусовый удар','Citrus Punch'],['Blueberry Donut','Черничный пончик']
].map(([alias,name])=>[spelling(alias),spelling(name)]));
const yuzuNames=new Set(['юдзу сушняк','юджу сушняк','юзу сушняк','сушняк'].map(spelling));
// A label can combine the Latin brand with a Russian flavour, or vice versa.
// Only expand words in branded energy searches, never in rating or GTIN keys.
const energyBrands=new Set(['adrenalin','monster','burn','tornado','volt','hqd','basta','flash','flashup','gorilla','redbull','rockstar','drive','driveme']);
const energyWords=new Map([
 ['шторм','storm'],['сторм','storm'],['айс','ice'],['айсберри','iceberry'],
 ['кофе','coffee'],['актив','active'],['скилл','skill'],['макс','max'],['батл','battle'],
 ['кокос','coconut'],['кактус','cactus'],['бабл','bubble'],['арбуз','watermelon'],
 ['банан','banana'],['блэк','black'],['блек','black'],['голд','gold'],['раш','rush'],
 ['стронг','strong'],['манго','mango'],['локо','loco'],['ультра','ultra'],['панч','punch'],
 ['пасифик','pacific'],['экзотик','exotic'],['классик','classic'],['зеро','zero'],
 ['оригинал','original'],['пауэр','power'],['энержи','energy'],['бай','by'],['ап','up'],
 ['апельсин','orange'],['экстра','extra'],['яблоки','apples'],['пинк','pink'],
 ['гам','gum'],['виолет','violet'],['пунш','punch'],['червячки','worms'],
 ['раззберри','razzberry'],['разберри','razzberry'],['нейчер','nature'],
 ['гейм','game'],['мод','mode'],['хр','xp'],['мр','mp'],
 ['нитро','nitro'],['блю','blue'],['рио','rio'],['монарх','monarch'],
 ['пайплайн','pipeline'],['вайт','white'],['парадайз','paradise'],['гуава','guava'],
 ['персик','peach'],['маракуйя','passionfruit'],['клубника','strawberry'],['зиро','zero'],
 ['лайм','lime'],['тропикал','tropical'],['дикий','wild'],['ягоды','berries'],
 ['вайолет','violet'],['pineapple','ananas']
].map(([word,alias])=>[spelling(word),alias]));
// Extra words printed on these specific cans. Never change the stored
// product name or turn a flavour match into an alias for a different GTIN.
const energyLabelWords=new Map([
 ['4600682055020','MP'],
 ['4600721023560','голубика гранат']
]);
// Search-only spellings for foreign labels common on the Russian market.
// Expand a whole brand at the start of the query. A lone flavour or a GTIN
// must never be translated, and these aliases don't define rating keys.
const labelNames=[
 ['аква минерале','Aqua Minerale'],['аква панна','Acqua Panna'],
 ['сан бенедетто','San Benedetto'],['сан пеллегрино','San Pellegrino'],
 ['боржоми','Borjomi'],['перье','Perrier'],['эвиан','Evian'],
 ['старбакс','Starbucks'],['старбар','StarBar'],['лаймон фреш','Laimon Fresh'],
 ['джинро','Jinro'],['дзинро','Jinro'],['сунхари','Soonhari'],['сун хари','Soonhari'],
 ['чинзано','Cinzano'],['мартини','Martini'],['акаши тай','Akashi-Tai'],['акаси тай','Akashi-Tai'],
 ['дассай','Dassai'],['дасай','Dassai'],['нанбу','Nanbu'],
 ['сангария','Sangaria'],['бурбон','Bourbon'],['геккейкан','Gekkeikan'],['хакуцуру','Hakutsuru'],
 ['неко дринкс','Neko Drinks'],['тропи боба','Tropi Boba'],['фанта','Fanta']
].map(([label,brand])=>[spelling(label),spelling(brand)]);
const labelFlavours=new Map([
 ['персик','Peach'],['виноград','Grape'],['яблоко','Apple'],['апельсин','Orange'],
 ['клубника','Strawberry'],['вишня','Cherry'],['ананас','Pineapple'],
 ['лимон','Lemon'],['голубика','Blueberry'],['какао','Cocoa'],
 ['слива','Plum'],['сливовый','Plum'],['грейпфрут','Grapefruit'],['клубничный','Strawberry'],
 ['черника','Blueberry'],['манго','Mango'],['яблочный','Apple'],['зелёный','Green'],
 ['бьянко','Bianco'],['бианко','Bianco'],['россо','Rosso'],['экстра','Extra'],['драй','Dry'],
 ['матча','Matcha'],['фраппучино','Frappuccino'],['фрапучино','Frappuccino']
].map(([word,label])=>[spelling(word),spelling(label)]));
function labelQuery(term){
 if(!/[а-яё]/i.test(term))return null;
 const parts=term.split(/[\s-]+/).map(spelling).filter(Boolean);
 for(let count=Math.min(2,parts.length);count>0;count--){
  const start=parts.slice(0,count).join('');
  const pair=labelNames.find(([local,brand])=>start===local||start===brand);
  if(pair)return {prefix:pair[1],words:parts.slice(count).map(word=>[word,labelFlavours.get(word)])}
 }
 return null
}
function queryKey(term){
 const q=spelling(term).replace(/^litenerzhi/,'litenergy');
 // The campaign name is commonly used without the brand.
 if(yuzuNames.has(q.replace(/^litenergy/,'')))return spelling('Lit Energy Лайм-юдзу');
 if(!q.startsWith('litenergy'))return q;
 const flavour=litFlavours.get(q.slice('litenergy'.length));
 return flavour?'litenergy'+flavour:q
}
const filters140=new Map([
 ['Цитрус','лимон|лайм|апельсин|грейпфрут|мандарин|юдзу|цитрус|lemon|orange|lime|citrus|grapefruit|yuzu|mandarin'],
 ['Тропики','манго|маракуй|ананас|гуав|киви|кокос|тропик|mango|pineapple|tropic|guava|coconut|kiwi|passion ?fruit'],
 ['Ягоды','клубник|малин|смородин|клюкв|вишн|черник|голубик|ежевик|ягод|berr(?:y|ies)|cherry|currant'],
 ['Садовые фрукты','яблок|груш|персик|абрикос|слив[аы]|apple|pear|peach|apricot|plum'],['Мята','мят|mint'],['Ваниль','ванил|vanilla'],['Шоколад','шоколад|какао|choco|cocoa']
].map(([label,pattern])=>[label,new RegExp(pattern,'iu')]));
async function unpack(block){
 const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(block):Uint8Array.from(atob(block),c=>c.charCodeAt(0));
 const stream=new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream).json()
}
// Market evidence newer than the signed scanner snapshot. Match both the
// reviewed front and the exact label. See markets.json for the producer.
function marketFlags(code,name,flags){
 return code==='4630372408003'&&(flags&4)&&name==='Reckful Energy Orange Blast Zero Sugar'?flags|1:flags
}
// Reviewed labels for search and display only. Keep the original name and
// category as the identity of the rating, including on an exact scan.
const labelFixes=new Map([
 ['4600494687587',['Adrenaline Rush со вкусом Гуанабана-Лацм','Adrenaline Rush Гуанабана-Лайм']],
 ['4600721000196',['VOLT ENERGY ЯГОДНОЕ ДЖАЖЕ','Volt Energy Ягодное драже']],
 ['5060608742707',['Burn Берн тропический микс','Burn Тропический микс']],
 ['5060639125395',['Black Monster Monster energy ultra','Black Monster Energy Ultra']],
 ['5056784915660',['Monster Energy Energy Drink Ultra Peachy Keen','Monster Energy Ultra Peachy Keen']],
 ['5060639121700',['Monster Energy Monster Monster Juice Mango','Monster Energy Juice Mango']],
 ['4607042438776',['Добрый Апельсининовый нектар','Добрый Апельсиновый нектар']],
 ['4600682051329',['Энергетический напиток FLASH UP Blueberry Donut','Flash Up Blueberry Donut']],
 ['4600721023560',['Энергетический напиток VOLT Energy','Volt Energy']],
 ['4601501161144',['ОПХ Напиток Solar Power энергетический','Solar Power']],
 ['4640273940021',['Энергетик HQD Energy Classic Power','HQD Energy Classic Power']],
 ['4650243875581',['Gorilla Berry bloom','Gorilla Berry Bloom']],
 ['4660676061369',['TORNADO BERRYCREAM','Tornado Berrycream']],
 ['5056784906798',['Monster Energy Monster ultra peachy keen','Monster Energy Ultra Peachy Keen']],
 ['5060639128518',['Monster Energy Monster mango loco','Monster Energy Mango Loco']],
 ['4602441005116',['Черноголовка Напиток безалкогольный сильногазированный «Тархун»','Черноголовка Тархун']],
 ['4602441013418',['Черноголовка Напиток сильногазированный «Байкал»','Черноголовка Байкал']],
 ['4600494600531',['Lipton Напиток безалкогольный негазированный «Холодный чай «Липтон» со вкусом персика»','Lipton Холодный чай Персик']],
 ['4603334003639',['Напиток безалкогольный «святой источник» с ароматом лимона и лайма, газированный','Святой Источник Лимон и лайм газированный']]
]);
// Match complete leading words only. Never change a flavour or translate a brand.
const casing=new Map(['Добрый','Черноголовка','Святой Источник','ВкусВилл','Любимый','Агуша','Боржоми',
 'Fanta','Sprite','Lipton','Burn','Gorilla','Monster','Drive Me','Tornado','Volt Energy','Evervess','Cool Cola',
 'Red Bull Sugarfree','Monster Energy','Coca-Cola Classic','Coca-Cola Zero Sugar','Fuse Tea','Nestea',
 'Adrenaline Rush','HQD Energy','Rich','J7','Schweppes','Mirinda'].map(n=>[n.toLowerCase(),n]));
const brandCase=new RegExp('^(?:'+[...casing.keys()].sort((a,b)=>b.length-a.length).join('|')+')(?=\\s|$)','iu');
// Presentation only. Keep the unmodified label for scans, votes and moderation.
export function cleanLabel(name){
 const plain=name.replace(/[\u200B\uFEFF\u00AD]/g,'').replace(/\s+/gu,' ').trim();
 const label=plain
  .replace(/\s+(?:PET|пэт|ст\/б|ж\/б|NRB|BTL)\.?$/iu,'')
  .replace(/(\d\s*(?:cl|ml|l|мл|л))\s+can$/iu,'$1')
  .replace(/\s+[\[(](?:EAN|GTIN)(?:-1[234])?:?\s*\d{8,14}[\])]$/i,'')
  .replace(/\b(energy drink|energy|monster|cola|pepsi|drink)\s+\1\b/ig,'$1')
  .replace(/\b(\d+(?:[.,]\d+)?)\s*(ml|cl|l|мл|л)(?=\)?$)/iu,(_,n,u)=>n.replace('.',',')+' '+({ml:'мл',cl:'cl',l:'л'}[u.toLowerCase()]||u.toLowerCase()))
  .replace(/^coca[ -]?cola(?=\s|$)/i,'Coca-Cola').replace(/^pepsi(?=\s|$)/i,'Pepsi')
  .replace(/^7[ -]?up(?=\s|$)/i,'7UP').replace(/^red[ -]?bull(?=\s|$)/i,'Red Bull')
  .replace(/^monster energy(?=\s|$)/i,'Monster Energy').replace(/^flash[ -]?up(?=\s|$)/i,'Flash Up')
  .replace(/^(Monster Energy|Red Bull|Coca-Cola|Flash Up|Добрый|Черноголовка)\s+\1(?=\s|$)/iu,'$1')
  .replace(/^Monster Energy Monster (?=(?:Ultra|Juice|Mango|Nitro)\b)/i,'Monster Energy ')
  .replace(/^coolcola(?=\s|$)/i,'Cool Cola')
  .replace(brandCase,n=>casing.get(n.toLowerCase())||n)
  .trim();
 return label.length>=2?label:name
}
function indexRow([code,index,name,,flags],categories){
 const row={code,cat:categories[index],name,flags:marketFlags(code,name,flags),key:null};
 const fix=labelFixes.get(code);
 if(fix&&fix[0]===name)row.display=fix[1];
 return row
}
export async function buildIndex({blocks,categories}){
 const rows=[];
 for(let i=0;i<blocks.length;i+=8){
  for(const part of await Promise.all(blocks.slice(i,i+8).map(unpack))){
   for(const row of part)rows.push(indexRow(row,categories))
  }
 }
 // Prefer manually verified labels and products sold in Russia.
 rows.sort((a,b)=>(b.flags&5)-(a.flags&5)||(a.flags&16)-(b.flags&16)||a.name.length-b.name.length||a.code.localeCompare(b.code));
 return rows
}
// Fold lookalikes only inside a mixed-script search word. Never rewrite a saved name.
function searchShortcuts(term){
 const latin={а:'a',в:'b',е:'e',к:'k',м:'m',н:'h',о:'o',р:'p',с:'c',т:'t',у:'y',х:'x'};
 return term.trim().replace(/[а-яёa-z]+/gi,word=>{
  if(!/[a-z]/i.test(word)||!/^[a-zавекмнорстух]+$/i.test(word))return word;
  return word.replace(/[авекмнорстух]/gi,c=>latin[c.toLowerCase()])
 }).replace(/^(рб|rb|кк|cc|мэ|me|ар|ar|бм|флш|чг|фап|адр|дм|рбулл)(?=\s|$)/i,abbr=>({
  ар:'adrenaline rush',ar:'adrenaline rush',адр:'adrenaline rush',бм:'black monster',
  флш:'flash up',фап:'flash up',чг:'черноголовка',дм:'drive me',рбулл:'red bull',
  рб:'red bull',rb:'red bull',кк:'coca-cola',cc:'coca-cola',мэ:'monster energy',me:'monster energy'
 })[abbr.toLowerCase()])
}
// One misspelling in a word or adjacent transposition. Never correct a code.
function nearLabel(needle,text){
 if(!/^[a-z]{5,32}$/.test(needle))return false;
 // At least one of two disjoint ends survives one edit or a swapped pair.
 const n=Math.floor((needle.length-1)/2);
 if(!text.includes(needle.slice(0,n))&&!text.includes(needle.slice(-n)))return false;
 for(let i=0;i<=text.length-needle.length+1;i++){
  if(text[i]!==needle[0]&&text[i]!==needle[1]&&text[i+1]!==needle[0]&&text[i+1]!==needle[1])continue;
  for(let n=needle.length-1;n<=needle.length+1;n++){
   if(i+n<=text.length&&oneTypo(needle,text.slice(i,i+n)))return true
  }
 }
 return false
}

// A flavour may be separated from its brand by other label text. Require
// one intact word and allow at most one typo in the remaining words.
function nearWords(words,text){
 if(words.length<2||words.length>5)return false;
 let missed;
 for(const word of words){
  if(text.includes(word))continue;
  if(missed||word.length<5)return false;
  missed=word
 }
 return !!missed&&words.some(w=>w!==missed&&w.length>=3)&&nearLabel(missed,text)
}
function oneTypo(a,b){
 if(Math.abs(a.length-b.length)>1)return false;
 let i=0;
 while(i<a.length&&a[i]===b[i])i++;
 if(a.length!==b.length)return a.slice(i+Number(a.length>b.length))===b.slice(i+Number(b.length>a.length));
 return a.slice(i+1)===b.slice(i+1)||
  (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))
}
// A number on its own still means a GTIN or prefix. With a name, try a
// four-digit ending only after matching the full label (including a vintage).
// Only a recognisable brand can trigger a keyboard-layout retry.
function layoutRetry(raw){
 const q=raw.toLowerCase().trim();
 const en='qwertyuiop[]asdfghjkl;\'zxcvbnm,.',ru='йцукенгшщзхъфывапролджэячсмитьбю';
 if(q.length<4||q.length>48||/[^a-zа-я ]/u.test(q))return '';
 const [from,to]=/[а-я]/.test(q)?[ru,en]:[en,ru];
 const term=Array.from(q,c=>to[from.indexOf(c)]||c).join('');
 return energyBrands.has(spelling(term))||term.split(' ').some(w=>energyBrands.has(spelling(w)))?term:''
}
function fullCode(term){
 if(!/^[\d -]+$/.test(term))return '';
 const code=term.replace(/[ -]/g,'');
 if(!/^(?:\d{8}|\d{12,14})$/.test(code)||/^0+$/.test(code))return '';
 let sum=0;
 for(let i=0;i<code.length;i++)sum+=Number(code[code.length-1-i])*(i%2?3:1);
 return sum%10?'':code
}
export function search(rows,options){
 const original=options.query||'';
 options={...options,query:searchShortcuts(original)};
 const result=find(rows,options);
 if(result.total)return result;
 const tail=/^(.+?)\s+(\d{4})$/u.exec(options.query?.trim()||'');
 if(tail&&/[\p{L}]/u.test(tail[1]))return find(rows,{...options,query:tail[1]},tail[2]);
 const retry=layoutRetry(original);
 if(retry){
  const matches=find(rows,{...options,query:retry});
  if(matches.total)return matches
 }
 const q=queryKey(original.trim());
 if(!/^[a-z]{5,32}$/.test(q)||/\d/.test(original))return result;
 return find(rows,options,'',true)
}
function find(rows,{query='',cat='',ru=false,offset=0,brand='',taste='',sugar='',origin='',edition='',photo=false},ending='',fuzzy=false){
 const idx=brand?brands.indexOf(brand):-1;
 const flavor=filters140.get(taste);
 const editions=edition==='limited'?limited:edition==='discontinued'?discontinued:null;
 const claim=Object.hasOwn(sugarLabels,sugar)?sugarLabels[sugar]:null;
 const requested=lineFor(query);
 const term=query.trim(),q=queryKey(term),number=/^[0-9\s-]+$/.test(term);
 const code=number?q.padStart(14,'0'):'',exact=number&&fullCode(term);
 const words=term.split(/\s+/).map(spelling).filter(Boolean).slice(0,6);
 const branded=words.some(word=>energyBrands.has(word));
 const related=branded?term.replace(/без\s+сахара/giu,'zero').split(/[\s-]+/).slice(0,6)
  .map(spelling).filter(Boolean)
  // spelling() collapses Adrenaline Rush when indexing the full label.
  .filter((word,i,all)=>!(all[i-1]==='adrenalin'&&(word==='rush'||word==='rash')))
  .map(word=>[word,energyWords.get(word)]):null;
 const translated=fuzzy&&related?related.map(([word,alias])=>alias||word):null;
 const label=labelQuery(term);
 const volt=words[0]==='volt';
 const groups=Array.from({length:8},()=>[]),limit=20;
 let total=0;
 for(const row of rows){
  if(ru&&!(row.flags&1)||cat&&cat!==row.cat)continue;
  if((origin||edition||photo)&&row.custom)continue;
  if(photo&&!fronts.has(row.code)||edition&&!editions?.has(row.code))continue;
  if(origin){
   const country=origins.get(row.code);
   if(!country||(country==='Россия')!==(origin==='local'))continue
  }
  if(ending&&!row.code.endsWith(ending))continue;
  if(brand&&(idx===-1||brandFor(row)!==idx))continue;
  if(flavor&&!flavor.test(row.display||row.name))continue;
  if(claim&&(!claim.test(row.display||row.name)||sugar==='zero'&&sugarLabels.added.test(row.name)))continue;
  // Single-flavour packs should not duplicate cans in browse or prefix results.
  if((row.flags&32)&&(!number||row.code.padStart(14,'0')!==code))continue;
  let rank=0;
  if(term){
   if(!q)continue;
   if(number){
    if(row.code.padStart(14,'0')!==code){
     if(exact||q.length>=12||!row.code.startsWith(q))continue;
     rank=1
    }
   }else{
    // Browsing, barcode lookup and filtered-out rows need no transliteration.
    // Reuse spelling across keystrokes while this search dialog is open.
    if(row.key===null){
     const extra=row.cat==='Энергетики'&&energyLabelWords.get(row.code);
     row.key=spelling(extra?row.name+' '+extra:row.name);
     if(row.display)row.key=spelling(row.display)+' '+row.key
    }
    if(row.key===q||row.display&&spelling(row.display)===q)rank=0;
    else if(requested!==undefined&&(idx===requested||!row.custom&&packLines.get(row.code)?.brand===requested))rank=row.key.startsWith(q)?1:3;
    // HQD Voltage is a flavour of HQD, unrelated to the Volt brand.
    else if(volt&&row.key.includes('voltage')&&!row.key.startsWith('volt'))continue;
    else if(row.key.startsWith(q))rank=row.flags&1?1:2;
    else if(row.key.includes(q))rank=row.flags&1?4:5;
    else if(words.length>1&&words.every(word=>row.key.includes(word)))rank=6;
    else if(label&&row.key.startsWith(label.prefix)&&label.words.every(([word,alias])=>
     row.key.includes(word)||alias&&row.key.includes(alias)))rank=6;
    else if(related&&row.cat==='Энергетики'&&related.every(([word,alias])=>
     row.key.includes(word)||alias&&row.key.includes(alias)))rank=6;
    else if(fuzzy&&(nearLabel(q,row.key)||nearWords(words,row.key)||
     translated&&row.cat==='Энергетики'&&nearWords(translated,row.key)))rank=7;
    else continue
   }
  }
  total++;
  if(groups[rank].length<offset+limit)groups[rank].push(row)
 }
 const items=groups.flat().slice(offset,offset+limit).map(({code,name,cat,display,custom})=>
  custom?{code,name,cat,custom}:display?{code,name,cat,display}:{code,name,cat});
 return {items,total,offset}
}
// Cross-check one failed scan or one moderation page. Only unpack the
// ranges containing those GTINs. Never perform a prefix or name search.
export async function exactCodes({blocks,upperBounds,categories},codes,details=false){
 const ranges=new Map();
 return Promise.all(codes.map(async code=>{
  if(typeof code!=='string'||!/^(?:\d{8}|\d{12,14})$/.test(code))return null;
  const id=code.padStart(14,'0'),i=upperBounds.findIndex(end=>end>=id);
  if(i<0)return null;
  if(!ranges.has(i))ranges.set(i,unpack(blocks[i]));
  const row=(await ranges.get(i)).find(([number])=>number.padStart(14,'0')===id);
  if(row&&details)return indexRow(row,categories);
  return row?{code:row[0],cat:categories[row[1]],name:row[2]}:null
 }))
}
// The reference list is deliberately outside the drink index. It does
// not contribute to drink totals, ranking, pagination or exactCodes().
// Confirmed on https://hqd-energy.ru/ on 2026-12-18, no verified GTIN.
// Do not guess the code or treat DYNAMO as Zero Classic Power.
// Product names checked against the sources below. An index entry is not
// evidence of Russian availability. Do not assign a scannable code here.
const releases=[
 // https://gorillaenergy.ru/catalog/ — producer listings without a verified GTIN.
 ["Gorilla", ["Арбуз-Дыня", "Tropical Punch", "Mojito", "Bananas"]],
 // https://reckful.ru/catalog/energetic
 ["Reckful", ["Вишня без сахара", "Ананасовый экспресс", "Яблочная конфетка без сахара", "Тропическая содовая без сахара"]],
 // https://wolt.com/ru/kaz/almaty/venue/wolt-market-gorniy-gigant/dizzy-extreme-energeticheskij-napitok-st-b-0-33l-itemid-0889ee93b7492df95647179f
 ["Dizzy", ["Extreme"]],
 // https://www.rimi.lv/e-veikals/en/search?query=dynamit
 ["Динамит", ["Dynamit Gummy Bear", "Dynamit Caffeine Free"]],
 // https://www.hype.com/energy
 ["Hype Energy", ["Zero", "Mojito", "Buzz"]],
 // https://www.sinebrychoff.fi/tuotteet/?brand=13386
 ["Battery", ["Jungled", "Burst", "Juiced Euphoria", "Pinkpine", "Nova", "Pixie", "Split", "Sugar Free Mango + Lime"]],
 // https://www.bangenergy.com/en-us/
 ["Bang Energy", ["Blood Orange Sorbet", "Star Blast"]],
 // https://www.drinknos.com/en-us/
 ["NOS Energy", ["Zero Sugar", "Grand Prix Guava"]],
 // https://drinkprime.com/collections/energy
 ["Prime Energy", ["Orange Mango", "Tropical Punch", "Lemon Lime"]],
 // https://www.predatorenergydrink.com/en-za/
 ["Predator Energy", ["Mean Green", "Spicy Ginger", "Tropical"]],
 // https://www.reignbodyfuel.com/en-us/
 ["Reign", ["Watermelon Sour Gummy", "Sour Gummy Worm"]],
 // https://nocco.com/our-products/
 ["NOCCO", ["Peachango", "Guavo", "Cherry Berry", "San Citro", "Juicy Ruby", "Miami Strawberry", "Golden Era", "Focus Cola", "Cola Orange", "Pink Grape"]],
 // https://www.celsius.com/products/celsius/fizz-free-pink-lemonade/
 ["Celsius", ["Fizz-Free Pink Lemonade"]],
 // https://sharkenergy.com/
 ["Shark Energy", ["Zero Calories", "Strawberry × Lime", "Red Berries"]],
 // https://www.rubiconraw.co.uk/
 ["Rubicon Raw", ["Pineapple & Passionfruit"]],
 // https://lucozade.com/ranges/lucozade-energy/
 ["Lucozade Energy", ["Cherry", "Blue Burst"]],
 // https://www.foodcare.pl/brand/black/
 ["Black Energy", ["Apple Mint", "Juicy Peach", "Mango Zero Sugar", "Mojito Zero Sugar", "Wild Strawberry Zero Sugar", "Easy Cherry Boost", "Easy Tropic Boost"]],
 // https://maspex.com/marki/linie/tiger-energy-drink
 ["Tiger Energy", ["Max Mango"]],
 // https://drinkghost.com/pages/energy/
 ["Ghost Energy", ["Sour Strips Appleberry", "A&W Root Beer", "OG Colada", "Bubblicious Original", "Bubblicious Strawberry Splash", "Sour Strips Rainbow", "Raspberry Cream"]]
];
export const pendingEnergy=[
 ...releases.flatMap(([brand,labels])=>labels.map(label=>[brand,brand+' '+label])),
 ['HQD Energy','HQD Energy Mandarin Ginger · Мандарин и имбирь'],
 ['HQD Energy','HQD Energy DYNAMO Power · Сила Динамо без сахара']
];
export function energyReferences({cat,query='',offset}){
 if(offset||/^[\d\s-]+$/u.test(query))return [];
 const words=query.trim().split(/\s+/u).map(spelling).filter(Boolean);
 if(words.join('').length<3)return [];
 // Official LIT lemonades without a verified pack. Keep these out of energy medals.
 // https://litenergy.ru/lemonades
 const names=!cat||cat==='Энергетики'?pendingEnergy.map(([,name])=>name):[];
 if(!cat||cat==='Газированные напитки')names.push('Lit Energy Драгонмикс · лимонад','Lit Energy Тропический · лимонад');
 return names.filter(name=>words.every(w=>spelling(name).includes(w)))
}
export function preparationMatches({preparations={}},{cat='',query=''}){
 const term=query.trim(),key=spelling(term);
 if(cat&&cat!=='Цикорий'||!cat&&!key||term&&!key)return [];
 const numeric=/^[\d\s-]+$/.test(term);
 if(numeric&&key.length<8||!numeric&&key&&key.length<3)return [];
 const words=term.split(/\s+/).map(spelling).filter(Boolean);
 const result=[];
 for(const [code,name] of Object.entries(preparations)){
  if(numeric?code.padStart(14,'0')!==key.padStart(14,'0'):
     !words.every(word=>spelling('Цикорий '+name).includes(word)))continue;
  result.push({code,name})
 }
 return result
}
export function withAdditions(rows,items){
 const added=new Map();
 for(const {code,name,cat} of items){
  if(!/^\d{14}$/.test(code)||!name||!cat)continue;
  const label=code.startsWith('000000')?code.slice(-8):code.startsWith('0')?code.slice(1):code;
  added.set(code,{code:label,name,cat,flags:0,key:null,custom:true})
 }
 return added.size?[...added.values(),...rows.filter(r=>!added.has(r.code.padStart(14,'0')))]:rows
}
if(typeof self!=='undefined'&&typeof document==='undefined'){
 let snapshot,index,latest,merged,version,additions=[];
 // One worker per browsing session. Cache only the small rendered result pages.
 const pages=new Map();
 self.onmessage=async({data})=>{
  try{
   snapshot??=fetch(new URL('../supabase/functions/drink-barcode/catalogue.json?v=1.11.8',import.meta.url))
    .then(res=>res.json());
   if(data.codes){
    const file=await snapshot;
    const note=data.codes.length===1?preparationMatches(file,{query:data.codes[0]})[0]?.name:undefined;
    self.postMessage({matches:await exactCodes(file,data.codes),revision:file.revision,note});
    return
   }
   latest=data.id;
   if(Array.isArray(data.additions)){additions=data.additions;pages.clear()}
   const cacheKey=JSON.stringify([data.query,data.cat,!!data.ru,data.offset||0,data.brand,data.taste,data.sugar,data.origin,data.edition,!!data.photo]);
   const cached=pages.get(cacheKey);
   if(cached){
    pages.delete(cacheKey);pages.set(cacheKey,cached);
    self.postMessage({...cached,id:data.id});return
   }
   const code=fullCode(data.query||'');
   let rows;
   if(code&&!index){
    // A cold barcode lookup needs at most one compressed range, not all 62.
    const hit=await exactCodes(await snapshot,[code],true);
    rows=withAdditions(hit.filter(Boolean),additions)
   }else{
    const base=await (index??=snapshot.then(buildIndex));
    if(data.id!==latest)return;
    if(additions!==version){merged=withAdditions(base,additions);version=additions}
    rows=merged
   }
   if(data.id!==latest)return;
   const result=search(rows,data);
   // Offer one precise way out of an empty market filter. No second
   // lookup for ordinary result pages, and no global rows in Russian results.
   if(data.ru&&!result.total)result.world=search(rows,{...data,ru:false}).total;
   const file=await snapshot,{packageMl}=file;
   const narrowed=data.taste||data.brand||data.sugar||data.origin||data.edition||data.photo;
   result.references=narrowed?[]:energyReferences(data);
   if(!data.origin&&!data.edition&&!data.photo)result.line=data.brand?brands.indexOf(data.brand):lineFor(data.query);
   if(!data.offset)result.brands=brands;
   if(!narrowed&&!data.offset&&(!result.total||data.cat==='Цикорий'))result.preparations=preparationMatches(file,data);
   for(const item of result.items){
    const display=item.display||cleanLabel(item.name);
    if(display!==item.name)item.display=display;
    if(item.custom){delete item.custom;continue}
    const country=origins.get(item.code);
    if(country)item.country=country;
    const label=labelInfo(item.code);
    if(item.cat==='Энергетики'||label.front)Object.assign(item,label);
    const pack=packLines.get(item.code);
    if(pack)item.pack=pack;
    const ml=packageMl?.[item.code]??extraVolumes.get(item.code);
    if(Number.isSafeInteger(ml)&&ml>0&&ml<=20000)item.ml=ml
   }
   if(data.id!==latest)return;
   pages.set(cacheKey,result);
   if(pages.size>12)pages.delete(pages.keys().next().value);
   self.postMessage({...result,id:data.id})
  }catch{pages.clear();snapshot=index=merged=version=null;self.postMessage({id:data.id,error:true})}
 }
}
