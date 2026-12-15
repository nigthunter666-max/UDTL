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
const fields=Object.keys(styleOptions);
export function validStyle(value){
 return value&&typeof value==='object'&&Object.keys(value).length===4&&
  fields.every(k=>styleOptions[k].includes(value[k]))&&
  Array.isArray(value.badges)&&value.badges.length<=3&&new Set(value.badges).size===value.badges.length&&
  value.badges.every(icon=>icons.has(icon))
}
function time(r){
 const n=Number(r.at);
 return Number.isFinite(n)?n>=1e9&&n<1e11?n*1000:n:Date.parse(r.at)||0
}
export function canWear(value,rows,links){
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
 return value.badges.every(icon=>Object.entries(medals).some(([k,goals])=>counts[k]>=goals[icon]))
}
