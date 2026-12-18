// Shared by the profile service, medals, scanner and collection views.
// An energy checklist exists before the first vote. Unrated rows have no d.
import {series} from './energy121.mjs?v=1.3.0';
import {brandIndex,brandNames,energyBrand,flavourKey} from './brands121.mjs';
export {brandNames,fold,names,brandIndex,flavourKey} from './brands121.mjs';

const labels=[...brandNames],lookup=new Map();
for(const [idx,rows] of Object.entries(series)){
 rows.forEach(([name,,aliases=[]],i)=>{
  for(const key of [flavourKey(name),...aliases]){
   if(lookup.has(key))throw Error('Ambiguous collection entry '+key);
   lookup.set(key,[Number(idx),i])
  }
 })
}
export const complete=g=>g.rows.length>=2&&g.done===g.rows.length;
export const ownsDrink=(row,d)=>Boolean(d)&&(row.d===d||!!row.matches?.includes(d));
export const gradeFor=(row,peer)=>{
 if(!peer)return;
 if(row.matches){
  for(const d of row.matches)if(peer.grades.has(d))return peer.grades.get(d)
 }else if(row.d)return peer.grades.get(row.d)
};

export function attach(row,d,me){
 (row.matches??=[]).push(d);
 const own=d.ratings.find(r=>r.author===me);
 if(!row.d||own&&!row.mine){row.d=d;row.mine=own}
}
export function collections(all,me){
 const groups=new Map();
 for(const [key,items] of Object.entries(series)){
  const idx=Number(key);
  groups.set(idx,{idx,label:labels[idx],energy:true,done:0,other:[],
   rows:items.map(([name,packs])=>({name,packs}))})
 }
 for(const {items} of all)for(const d of items){
  const energy=d.cat==='Энергетики';
  const slot=energy&&lookup.get(flavourKey(d.name));
  if(slot){
   const group=groups.get(slot[0]),row=group.rows[slot[1]],had=row.mine;
   attach(row,d,me);
   if(!had&&row.mine)group.done++;
   continue
  }
  const idx=brandIndex(d);
  if(idx===undefined)continue;
  if(energyBrand(idx)){
   if(energy)groups.get(idx).other.push(d);
   continue
  }
  if(!groups.has(idx))groups.set(idx,{idx,label:labels[idx],rows:[],done:0});
  const group=groups.get(idx),mine=d.ratings.find(r=>r.author===me);
  group.rows.push({d,mine});
  if(mine)group.done++
 }
 return [...groups.values()].filter(g=>g.energy||g.rows.length>=2)
  .sort((a,b)=>b.rows.length-a.rows.length||a.label.localeCompare(b.label,'ru'))
}
