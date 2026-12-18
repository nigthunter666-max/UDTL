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
const validPick=p=>p&&typeof p.image==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(p.image)&&
 typeof p.month==='string'&&/^\d{4}-(0[1-9]|1[012])$/.test(p.month)&&Object.keys(p).length===2;
const fields=Object.keys(styleOptions);
export function validStyle(value){
 return value&&typeof value==='object'&&Object.keys(value).length===(Object.hasOwn(value,'pick')?5:4)&&
  (!Object.hasOwn(value,'pick')||validPick(value.pick))&&
  fields.every(k=>styleOptions[k].includes(value[k]))&&
  Array.isArray(value.badges)&&value.badges.length<=3&&new Set(value.badges).size===value.badges.length&&
  value.badges.every(icon=>icons.has(icon)||isExtra(icon))
}
function time(r){
 const n=Number(r.at);
 return Number.isFinite(n)?n>=1e9&&n<1e11?n*1000:n:Date.parse(r.at)||0
}
export function canWear(value,rows,links,records={},now=Date.now()){
 if(value.pick){
  const month=at=>new Date(at+10800000).toISOString().slice(0,7);
  const rating=rows.find(r=>r.author==='self'&&r.image===value.pick.image);
  if(!rating||month(now)!==value.pick.month||month(time(rating))!==value.pick.month)return false
 }
 const current=new Map(),categories=new Map();
 const currentRef=catalogueRefs(rows);
 links=Object.fromEntries(Object.entries(links).map(([k,v])=>[currentRef(k),catalogueEntry(v)]));
 for(const raw of rows){
  const r=catalogueEntry(raw);
  if(r?.author!=='self'||typeof r.cat!=='string'||typeof r.name!=='string'||!r.name.trim()||
     typeof r.image!=='string'||!r.image.trim()||!/^[SABCDF]$/.test(r.grade))continue;
  const drink=links[ref(r)]||r,key=ref(drink);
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
 return value.badges.every(icon=>{
  if(!isExtra(icon))return Object.entries(medals).some(([k,goals])=>counts[k]>=goals[icon]);
  const [field,min]=extras[icon];
  return Number.isSafeInteger(records[field])&&records[field]>=min
 })
}
