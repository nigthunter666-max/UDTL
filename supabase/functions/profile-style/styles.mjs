import {ref} from '../drink-duplicates/reports.mjs';

// Store only choices. Never use a client-supplied level or award count.
export const unlocks={
 background:{ocean:1,sunset:1,grove:2,citrus:3,peaks:4,space:6},
 frame:{plain:1,mint:1,amber:2,tide:3,crystal:5,crown:8},
 title:{none:1,rookie:1,taster:2,scout:3,gourmet:4,master:6,legend:10}
};
export const medals={
 drinks:{cup:1,star:5,trophy:25},reviews:{chat:1,pen:5,book:20},
 categories:{compass:2,map:4,globe:8},depth:{gem:3,medal:10,crown:30}
};
const icons=new Set(Object.values(medals).flatMap(Object.keys));
const fields=Object.keys(unlocks);
export function validStyle(value){
 return value&&typeof value==='object'&&Object.keys(value).length===4&&
  fields.every(k=>typeof value[k]==='string'&&Object.hasOwn(unlocks[k],value[k]))&&
  Array.isArray(value.badges)&&value.badges.length<=3&&new Set(value.badges).size===value.badges.length&&
  value.badges.every(icon=>icons.has(icon))
}
function time(r){
 const n=Number(r.at);
 return Number.isFinite(n)?n>=1e9&&n<1e11?n*1000:n:Date.parse(r.at)||0
}
export function canWear(value,rows,links){
 const current=new Map(),categories=new Map();
 for(const r of rows){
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
 const xp=10*(counts.drinks+counts.categories)+5*reviews;
 return fields.every(k=>unlocks[k][value[k]]<=Math.floor(Math.sqrt(1+xp/10)))&&
  value.badges.every(icon=>Object.entries(medals).some(([k,goals])=>counts[k]>=goals[icon]))
}
