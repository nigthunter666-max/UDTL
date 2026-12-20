import '../../../experience.js';
// Keep reading pre-1.10.2 IDs, but never expose or store a manually chosen pair.
// The client derives the actual finish from the profile's own progress.
export const byLevel=style=>({...style,background:'level',frame:'level'});

import {brandNames,collections,complete} from './collections.mjs';
import {catalogueEntry,catalogueRefs,ref} from '../drink-duplicates/reports.mjs';

export const styleOptions={
 background:['ocean','sunset','grove','citrus','peaks','space'],
 frame:['plain','mint','amber','tide','crystal','crown'],
 title:['none','rookie','taster','scout','gourmet','master','legend']
};
// Item IDs are stored on the profile. Rarity and eligibility always come from
// the server, including for a save with no pinned medals.
const requirements={
 background:{
  deep:['drinks',5,1,'Оцени 5 разных напитков'],
  neon:['reviews',3,2,'Оставь отзывы на 3 разных напитка'],
  ice:['bestRun',7,2,'Собери серию из 7 дней'],
  marble:['weeks',1,3,'Займи первое место в недельном рейтинге XP']
 },
 frame:{
  facets:['drinks',10,1,'Оцени 10 разных напитков'],
  blaze:['bestRun',3,1,'Собери серию из 3 дней'],
  chrome:['reviews',5,2,'Оставь отзывы на 5 разных напитков'],
  arc:['bestRun',7,2,'Собери серию из 7 дней'],
  royal:['owner',1,4,'Только для владельца UDTL'],
  laurel:['weeks',1,3,'Займи первое место в недельном рейтинге XP'],
  venom:['monster',1,3,'Собери российскую линейку Monster Energy']
 },
 title:{
  rookie:['drinks',1,0,'Оцени первый напиток'],
  taster:['drinks',10,1,'Оцени 10 разных напитков'],
  scout:['categories',4,1,'Оцени напитки из 4 категорий'],
  gourmet:['depth',10,1,'Оцени 10 напитков одной категории'],
  explorer:['drinks',50,2,'Оцени 50 разных напитков'],
  critic:['reviews',25,2,'Оставь отзывы на 25 разных напитков'],
  photographer:['photos',10,2,'Получи одобрение 10 фото для каталога'],
  resolute:['bestRun',30,3,'Собери серию из 30 дней'],
  champion:['weeks',1,3,'Займи первое место в недельном рейтинге XP'],
  monster:['monster',1,3,'Собери российскую линейку Monster Energy'],
  master:['drinks',100,3,'Оцени 100 разных напитков'],
  legend:['drinks',500,3,'Оцени 500 разных напитков'],
  founder:['owner',1,4,'Только для владельца UDTL']
 }
};
const rule=(field,id)=>Object.hasOwn(requirements[field],id)?requirements[field][id]:null;
export const metricsFor=value=>Object.keys(requirements).map(k=>rule(k,value[k])?.[0]).filter(Boolean);
export function wardrobe(rows,links,records,proof){
 const scores={};
 awardSet(rows,links,records,proof,true,scores);
 return Object.fromEntries(Object.entries(requirements).map(([field,rules])=>[field,
  Object.fromEntries(Object.entries(rules).map(([id,[key,min,rarity,hint]])=>{
   const goal=key==='monster'?scores.total:min;
   const current=Math.min(goal,scores[key]);
   return [id,{current,goal,rarity,hint,earned:current>=goal}]
  }))
 ]))
}
export const medals={
 drinks:{cup:1,star:5,trophy:25},reviews:{chat:1,pen:5,book:20},
 categories:{compass:2,map:4,globe:8},depth:{gem:3,medal:10,crown:30}
};
const icons=new Set(Object.values(medals).flatMap(Object.keys));
// Extra medals can only be earned on the server. Never trust a client count.
export const extras={
 fire3:['bestRun',3],fire7:['bestRun',7],fire30:['bestRun',30],
 photo1:['photos',1],photo5:['photos',5],photo10:['photos',10],photo25:['photos',25],photo50:['photos',50],
 winner:['won',1],weekly:['weeks',1],monthly:['months',1]
};
export const isExtra=key=>typeof key==='string'&&Object.hasOwn(extras,key);
const quiz={lens99:['finished',1],target99:['hits',10],ace99:['perfect',1]};
export const isGame=id=>Object.hasOwn(quiz,id)||/^season(3|6|10)$/.test(id);
export const isFounder=id=>/^founder-[1-9]\d{0,14}$/.test(id);
const isBrand=id=>id.startsWith('brand:')&&brandNames.has(id.slice(6));
const validPick=p=>p&&typeof p.image==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(p.image)&&
 typeof p.month==='string'&&/^\d{4}-(0[1-9]|1[012])$/.test(p.month)&&Object.keys(p).length===2;
const fields=Object.keys(styleOptions);
export function validStyle(value){
 return value&&typeof value==='object'&&Object.keys(value).length===(Object.hasOwn(value,'pick')?5:4)&&
  (!Object.hasOwn(value,'pick')||validPick(value.pick))&&
  fields.every(k=>typeof value[k]==='string'&&(styleOptions[k].includes(value[k])||k!=='title'&&value[k]==='level'||rule(k,value[k])))&&
  Array.isArray(value.badges)&&value.badges.length<=3&&new Set(value.badges).size===value.badges.length&&
  value.badges.filter(id=>typeof id==='string'&&isFounder(id)).length<=1&&
  value.badges.every(icon=>typeof icon==='string'&&(icons.has(icon)||isExtra(icon)||isGame(icon)||isFounder(icon)||isBrand(icon)))
}
function time(r){
 const n=Number(r.at);
 return Number.isFinite(n)?n>=1e9&&n<1e11?n*1000:n:Date.parse(r.at)||0
}
export function canWear(value,rows,links,records={},now=Date.now(),proof={}){
 if(value.pick){
  const month=at=>new Date(at+10800000).toISOString().slice(0,7);
  const rating=rows.find(r=>r.author==='self'&&r.image===value.pick.image);
  if(!rating||month(now)!==value.pick.month||month(time(rating))!==value.pick.month)return false
 }
 const scores={};
 const owned=awardSet(rows,links,records,proof,value.badges.some(isBrand)||metricsFor(value).includes('monster'),scores);
 for(const field of fields){
  const gate=rule(field,value[field]);
  if(!gate)continue;
  const [key,min]=gate;
  if(key==='monster'?scores.monster<scores.total:scores[key]<min)return false
 }
 return value.badges.every(id=>owned.has(id)||(isBrand(id)&&proof.receipts?.includes(id)))
}

// Resolve eligibility in one pass for both the profile editor and the private ledger.
export function awardSet(rows,links,records={},proof={},withBrands=true,scores=null){
 // Use the entire visible catalogue for collection size. Only a self rating counts toward completion.
 const catalogue=withBrands?new Map():null;
 const current=new Map(),categories=new Map();
 const currentRef=catalogueRefs(rows);
 links=Object.fromEntries(Object.entries(links).map(([k,v])=>[currentRef(k),catalogueEntry(v)]));
 for(const raw of rows){
  const r=catalogueEntry(raw);
  if(!r||typeof r.cat!=='string'||typeof r.name!=='string'||!r.name.trim()||
     typeof r.image!=='string'||!r.image.trim()||!/^[SABCDF]$/.test(r.grade))continue;
  const base={cat:r.cat,name:globalThis.udtlXP.packageName(r.name)};
  const drink=links[ref(r)]||links[ref(base)]||base,key=ref(drink);
  if(catalogue){
   if(!catalogue.has(key))catalogue.set(key,{cat:drink.cat,name:drink.name,ratings:[]});
   if(r.author==='self')catalogue.get(key).ratings.push(r)
  }
  if(r.author!=='self')continue;
  const old=current.get(key);
  if(!old||time(r)>=time(old.r))current.set(key,{r,cat:drink.cat})
 }
 let depth=0,reviews=0;
 for(const {r,cat} of current.values()){
  if(typeof r.body==='string'&&r.body.trim())reviews++;
  const n=(categories.get(cat)||0)+1;
  categories.set(cat,n);depth=Math.max(depth,n)
 }
 const counts={drinks:current.size,reviews,categories:categories.size,depth};
 const groups=catalogue?collections([{items:[...catalogue.values()]}],'self'):[];
 if(scores){
  const series=groups.find(g=>g.label==='Monster Energy');
  const total=series?.rows.length||1;
  const verified=key=>Number.isSafeInteger(records[key])&&records[key]>0?records[key]:0;
  Object.assign(scores,counts,{bestRun:verified('bestRun'),weeks:verified('weeks'),photos:verified('photos'),
   owner:proof.owner===true?1:0,total,
   monster:proof.receipts?.includes('brand:Monster Energy')?total:series?.done||0})
 }
 const candidates=[...icons,...Object.keys(extras),...Object.keys(quiz),'season3','season6','season10'];
 if(Number.isSafeInteger(proof.serial)&&proof.serial>0)candidates.push('founder-'+proof.serial);
 for(const g of groups)if(complete(g))candidates.push('brand:'+g.label);
 return new Set(candidates.filter(icon=>{
  if(isFounder(icon))return Number.isSafeInteger(proof.serial)&&icon==='founder-'+proof.serial;
  if(isBrand(icon))return true;
  if(isGame(icon)){
   if(Object.hasOwn(quiz,icon)){
    const [field,min]=quiz[icon];
    return Number.isSafeInteger(proof.earned?.[field])&&proof.earned[field]>=min
   }
   const league=proof.league,required=Number(icon.slice(6));
   return [league?.table?.find(r=>r.me),...league?.awards||[]].some(r=>Number.isSafeInteger(r?.wins)&&r.wins>=required)
  }
  if(!isExtra(icon))return Object.entries(medals).some(([k,goals])=>counts[k]>=goals[icon]);
  const [field,min]=extras[icon];
  return Number.isSafeInteger(records[field])&&records[field]>=min
 }))
}
export function receipts(rows,links,records,proof){
 return Array.from(awardSet(rows,links,records,proof),id=>isFounder(id)?'founder':id)
}
