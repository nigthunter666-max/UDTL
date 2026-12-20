// The same reward rules and cutoffs as the app. A service-only input
// contains sensitive receipts. Never forward a snapshot or a caught error.
import '../../../experience.js';
import {catalogueEntry,catalogueRefs,ref} from '../drink-duplicates/reports.mjs';
const xp=globalThis.udtlXP;

function score(snapshot,links){
 const {entries20,xpHistory,xpNow}=snapshot;
 if(!Array.isArray(entries20)||!Array.isArray(xpHistory)||!Number.isSafeInteger(xpNow)||
    !Number.isSafeInteger(snapshot.xpBonus)||!Array.isArray(snapshot.otherGrants))throw Error('incomplete');
 const currentRef=catalogueRefs(entries20);
 const redirects=new Map(Object.entries(links).map(([k,v])=>[currentRef(k),catalogueEntry(v)]));
 const card=row=>({cat:row.cat,id:ref(row).slice(row.cat.length+1)});
 function canonical(cat,name){
  const row=catalogueEntry({cat,name});
  const direct=redirects.get(ref(row));
  if(direct)return card(direct);
  const base={cat:row.cat,name:xp.packageName(row.name)};
  return card(redirects.get(ref(base))||base)
 }
 const latest=new Map();
 for(const raw of entries20){
  const r=catalogueEntry(raw);
  if(!r.image||!r.name||!r.cat||!/^[SABCDF]$/.test(r.grade))continue;
  const d=canonical(r.cat,r.name);
  if(!d.id)continue;
  const key=d.cat+':'+d.id,prev=latest.get(key);
  if(!prev||xp.timestamp(r.at)>=xp.timestamp(prev.r.at))latest.set(key,{cat:d.cat,d,r:{...r,body:r.body?.trim()||''}})
 }
 const credits=xp.receipts(xpHistory,canonical,catalogueEntry);
 const {xp:total,promotions}=xp.balance([...latest.values()],credits,snapshot,xpNow,canonical,xp.firstTime,true);
 return {xp:total,promotions}
}

export async function levelSummaries(targets,read,decisions){
 if(!Array.isArray(targets)||!targets.length||targets.length>64||
    !targets.every(id=>typeof id==='string'&&/^(self|[1-9][0-9]{8})$/.test(id)))return {error:'invalid'};
 const ids=new Set(targets);
 const rows=await read([...ids]);
 if(!Array.isArray(rows))throw Error('offline');
 if(!rows.length)return {levels:[]};
 const links=await decisions();
 return {levels:rows.filter(r=>ids.has(r.id)).map(({id,snapshot})=>({id,...score(snapshot,links)}))}
}

// Only published entry IDs, the earned level and the selected showcase are public.
// Do not forward the service snapshot, account IDs, receipts or XP totals.
export function publicProfile(card,row,links,look){
 if(!row?.snapshot||row.id!==card.id)return {error:'unknown'};
 const {xp:total}=score(row.snapshot,links);
 const photos=row.snapshot.entries20.map(r=>r.image);
 const style={
  title:typeof look?.title==='string'?look.title:'',
  badges:Array.isArray(look?.badges)?look.badges.filter(b=>typeof b==='string').slice(0,3):[]
 };
 if(typeof look?.pick?.month==='string'&&photos.includes(look.pick.image))
  style.pick={month:look.pick.month,image:look.pick.image};
 const {id,name,status,ticket}=card;
 return {id,name,status,ticket,avatar:row.avatar,photos,level:xp.levelAt(total).level,style}
}
