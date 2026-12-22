// Public, versioned data loaded only on a product page. Reviews never leave the device.
import {facts,lines} from './labels113.mjs?v=1.11.3';

const byCode=new Map(facts.map(([code,cat,unit,items])=>[code.padStart(14,'0'),{code,cat,unit,items}]));
export function nutritionFor(cat,code){
 if(!/^(?:\d{8}|\d{12,14})$/.test(code))return;
 const label=byCode.get(code.padStart(14,'0'));
 return label?.cat===cat?label:undefined
}

// Count mentions, not sentiment. One current review per person, even when
// the same author repeats several synonyms or has a previous tasting.
const notes=[
 ['Сладость',/^слад(?:к|ост)/u],
 ['Цитрус',/^(?:апельсин|лайм|лимон(?!ад)|мандарин|грейпфрут|цитрус|юдзу)/u],
 ['Кислинка',/^(?:кислин|кислот|кисл[аыоуе])/u],
 ['Ягоды',/^(?:ягод|малин|ежевик|клубник|смородин|черник|вишн|клюкв)/u],
 ['Тропические фрукты',/^(?:тропик|тропич|манго|маракуй|гуав|ананас|киви)/u],
 ['Горчинка',/^(?:гореч|горьк|горчин)/u],
 ['Мята',/^мят(?:[ауые]|н)/u],['Ваниль',/^ванил/u],['Яблоко',/^ябло[кч]/u],['Персик',/^персик/u],
 ['Карамель',/^карамел/u],['Шоколад',/^(?:шоколад|какао)/u],['Кофе',/^кофе(?!ин)/u]
];
export function mentions(ratings){
 const authors=new Set(),counts=new Map();
 for(const {author,body} of ratings){
  if(!author||authors.has(author))continue;
  authors.add(author);
  if(!body)continue;
  const found=new Set();
  for(const sentence of body.toLowerCase().split(/[.!?;,\n]/u)){
   const words=sentence.match(/[а-яё]+/gu)||[];
   for(const [i,word] of words.entries()){
    if(words.slice(Math.max(0,i-3),i).some(w=>/^(не|ни|нет|без|мало|никакой|отсутствие)$/.test(w)))continue;
    if(/^(нет|отсутствует)$/.test(words[i+1]))continue;
    for(const [name,re] of notes)if(re.test(word))found.add(name)
   }
  }
  for(const note of found)counts.set(note,(counts.get(note)||0)+1)
 }
 return [...counts].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]).slice(0,3)
}

const fold=name=>name.toLowerCase().replaceAll('ё','е').replace(/[^a-zа-я0-9]/gu,'');
const known=new Map();
for(const [cat,brand,rows] of lines){
 for(const row of rows){
  const [name,,...aliases]=row;
  const item={brand,row,rows};
  for(const label of [name,...aliases]){
   const k=cat+':'+fold(label);
   if(known.has(k)&&known.get(k)!==item)known.set(k,null);
   else known.set(k,item)
  }
 }
}
export function otherFlavours(cat,name){
 const item=known.get(cat+':'+fold(name));
 if(!item)return [];
 return item.rows.filter(row=>row!==item.row).map(([title,pack])=>({name:title,cat,...pack}))
}
