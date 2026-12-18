import {brandNames,collections} from './collections.mjs';
import {catalogueEntry,catalogueRefs,ref} from '../drink-duplicates/reports.mjs';

export const styleOptions={
 background:['ocean','sunset','grove','citrus','peaks','space'],
 frame:['plain','mint','amber','tide','crystal','crown'],
 title:['none','rookie','taster','scout','gourmet','master','legend']
};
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
  fields.every(k=>styleOptions[k].includes(value[k]))&&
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
 const owned=awardSet(rows,links,records,proof,value.badges.some(isBrand));
 return value.badges.every(id=>owned.has(id)||(isBrand(id)&&proof.receipts?.includes(id)))
}

// Resolve eligibility in one pass for both the profile editor and the private ledger.
export function awardSet(rows,links,records={},proof={},withBrands=true){
 // Use the entire visible catalogue for collection size. Only a self rating counts toward completion.
 const catalogue=withBrands?new Map():null;
 const current=new Map(),categories=new Map();
 const currentRef=catalogueRefs(rows);
 links=Object.fromEntries(Object.entries(links).map(([k,v])=>[currentRef(k),catalogueEntry(v)]));
 for(const raw of rows){
  const r=catalogueEntry(raw);
  if(!r||typeof r.cat!=='string'||typeof r.name!=='string'||!r.name.trim()||
     typeof r.image!=='string'||!r.image.trim()||!/^[SABCDF]$/.test(r.grade))continue;
  const drink=links[ref(r)]||r,key=ref(drink);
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
 const candidates=[...icons,...Object.keys(extras),...Object.keys(quiz),'season3','season6','season10'];
 if(Number.isSafeInteger(proof.serial)&&proof.serial>0)candidates.push('founder-'+proof.serial);
 for(const g of groups)if(g.done===g.rows.length)candidates.push('brand:'+g.label);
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
