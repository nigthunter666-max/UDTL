// Canonical names must match the browser before applying moderator decisions.
const key=x=>x.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/gu,'');
const aliases=new Map();
for(const [cat,...names] of [
 ['Энергетики','Adrenaline Rush','Adrenalin Rush','Адреналин Раш','Адреналин Rush','Adrenaline Раш','Адреналин','Adrenaline','Adrenalin'],
 ['Энергетики','Red Bull','Ред Булл','Ред Бул'],
 ['Энергетики','Burn','Бёрн'],
 ['Энергетики','Monster Energy','Монстр Энерджи'],
 ['Лимонады','Coca-Cola','Кока-Кола'],
 ['Лимонады','Pepsi','Пепси'],
 ['Лимонады','Sprite','Спрайт'],
 ['Лимонады','Fanta','Фанта']
]){
 const forms=names.map(key);
 for(const form of forms){
  aliases.set(cat+':'+form,forms);
 }
}
function drinkId(cat,name){
 const id=key(name);
 return aliases.get(cat+':'+id)?.[0]??id
}

export const ref=drink=>drink.cat+':'+drinkId(drink.cat,drink.name);
const publicView=s=>({version:s.version,links:s.links});
const snapshot=()=>({version:0,links:{},resolved:{}});
async function hash(text){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
function indexOfDrinks(rows,links){
 const drinks=new Map();
 for(const row of rows){
  if(typeof row?.cat!=='string'||!row.cat||row.cat.length>100||typeof row.name!=='string'||
     !key(row.name)||row.name.length>100||!row.image||row.author==null||!/^[SABCDF]$/.test(row.grade))continue;
  const drink=links[ref(row)]||{cat:row.cat,name:row.name};
  drinks.set(ref(drink),drink)
 }
 return drinks
}
const validRef=id=>typeof id==='string'&&id.length>0&&id.length<=201;
const ticketPattern=/^[a-f0-9]{64}$/;
export async function reports(input,store,actor,getCatalogue){
 const op=input?.op;
 if(!['links','report','queue','merge','reject'].includes(op))return {error:'invalid'};
 if(op==='links')return publicView(await store.latest()||snapshot());
 const catalogue=await getCatalogue();
 if(op!=='report'&&catalogue.mod!==true)return {error:'forbidden'};
 if(!Array.isArray(catalogue.entries20))throw Error('catalogue');
 const state=await store.latest()||snapshot();
 const drinks=indexOfDrinks(catalogue.entries20,state.links);
 const canonical=id=>state.links[id]?ref(state.links[id]):id;
 if(op==='report'){
  const {a,b,note=''}=input;
  if(!validRef(a)||!validRef(b)||a===b||typeof note!=='string'||note.length>180)return {error:'invalid'};
  if(!drinks.has(a)||!drinks.has(b))return {error:'stale'};
  const id=await hash(JSON.stringify([a,b].sort()));
  if(state.resolved[id])return {status:'reviewed'};
  const path='reports/'+id+'.json';
  if(await store.read(path))return {status:'pending'};
  const date=new Date().toISOString();
  const limit='daily/'+await hash(actor+':'+date.slice(0,10));
  if(!await store.reserve(limit,id))return {error:'limit'};
  const created=await store.insert(path,{a,b,note:note.trim(),date});
  return {status:created?'sent':'pending'}
 }
 if(op==='queue'){
  const items=[];
  for await(const ids of store.batches()){
   const pending=ids.filter(id=>ticketPattern.test(id)&&!state.resolved[id]);
   for(let i=0;i<pending.length&&items.length<20;i+=5){
    const rows=await Promise.all(pending.slice(i,i+5).map(async id=>{
     const row=await store.read('reports/'+id+'.json');
     if(!row)return null;
     const a=canonical(row.a),b=canonical(row.b);
     if(a===b||!drinks.has(a)||!drinks.has(b))return null;
     return {id,a:drinks.get(a),b:drinks.get(b),note:row.note,date:row.date}
    }));
    items.push(...rows.filter(Boolean))
   }
   if(items.length>=20)break
  }
  return {...publicView(state),items:items.slice(0,20)}
 }
 if(typeof input.id!=='string'||!ticketPattern.test(input.id))return {error:'invalid'};
 if(state.resolved[input.id])return {error:'reviewed'};
 if(input.version!==state.version)return {error:'stale'};
 const report=await store.read('reports/'+input.id+'.json');
 if(!report)return {error:'stale'};
 const a=canonical(report.a),b=canonical(report.b);
 if(a===b)return {error:'stale'};
 if(!drinks.has(a)||!drinks.has(b))return {error:'stale'};
 if(op==='merge'){
  if(input.keep!==a&&input.keep!==b)return {error:'invalid'};
  const keep=drinks.get(input.keep);
  // Keep the entire equivalence class flat, including chains across categories.
  for(const [source,drink] of Object.entries(state.links)){
   if([a,b].includes(ref(drink)))state.links[source]=keep
  }
  state.links[a]=keep;state.links[b]=keep
 }
 state.resolved[input.id]=op;
 state.version++;
 // Exactly one moderator can commit this version. Never overwrite another decision.
 if(!await store.insert('decisions/'+String(state.version).padStart(12,'0')+'.json',state))return {error:'stale'};
 return {...publicView(state),status:op==='merge'?'merged':'rejected'}
}
