// Canonical names must match the browser before applying moderator decisions.
const key=x=>x.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/gu,'');
const categories=new Set([
 'Вода','Лимонады','Газированные напитки','Соки','Энергетики','Квас','Морсы','Компоты','Спортивные напитки',
 'Чай','Кофе','Какао','Цикорий',
 'Молоко','Кисломолочные напитки','Растительные напитки',
 'Смузи','Молочные коктейли','Безалкогольные коктейли','Алкогольные коктейли',
 'Пиво','Безалкогольное пиво','Вино','Игристое вино','Сидр','Вермут','Медовуха','Саке',
 'Виски','Водка','Соджу','Ром','Джин','Текила','Коньяк','Бренди','Ликёры','Настойки'
]);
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

// Legacy catalogue partitions. The tag is part of the storage key, never of
// the public name. Decode only on the designated partition, before redirects.
const legacyCategories=new Map([
 ['Газированные напитки',['Лимонады','[UDTL1:G] ']],
 ['Соджу',['Саке','[UDTL1:S] ']],
 ['Цикорий',['Кофе','[UDTL1:C] ']]
]);
export function catalogueEntry(row){
 if(typeof row?.name!=='string'||!row.name.startsWith('[UDTL'))return row;
 if(row.cat==='Вода'){
  const group=row.name.match(/^\[UDTL2:([а-яёa-z0-9 -]{2,32})\] (.+)$/iu);
  if(group)return {...row,cat:group[1],name:group[2]}
 }
 for(const [cat,[base,prefix]] of legacyCategories){
  if(row.cat===base&&row.name.startsWith(prefix)&&row.name.length>prefix.length)
   return {...row,cat,name:row.name.slice(prefix.length)}
 }
 return row
}

export const ref=drink=>drink.cat+':'+drinkId(drink.cat,drink.name);
const publicView=s=>({version:s.version,links:s.links});
const snapshot=()=>({version:0,links:{},resolved:{}});
async function hash(text){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
function indexOfDrinks(rows,links){
 const drinks=new Map(),groups=new Map();
 for(const raw of rows){
  const row=catalogueEntry(raw);
  if(typeof row?.cat!=='string'||!row.cat||row.cat.length>100||typeof row.name!=='string'||
     !key(row.name)||row.name.length>100||!row.image||row.author==null||!/^[SABCDF]$/.test(row.grade))continue;
  const drink=links[ref(row)]||{cat:row.cat,name:row.name};
  const id=ref(drink);
  drinks.set(id,drink);
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(row)
 }
 return {drinks,groups}
}
const validRef=id=>typeof id==='string'&&id.length>0&&id.length<=201;
const ticketPattern=/^[a-f0-9]{64}$/;
// A rating's timestamp and photo may both change. Once the post is claimed,
// only the authenticated account can update it, including after a new photo.
function time(row){
 const n=Number(row.at);
 return Number.isFinite(n)?n>=1e9&&n<1e11?n*1000:n:Date.parse(row.at)||0
}
function creator(rows,pin,account){
 const current=new Map();
 for(const r of rows){
  const prev=current.get(r.author);
  if(!prev||time(r)>=time(prev))current.set(r.author,r)
 }
 if(pin){
  if(pin.account===account)return current.get('self');
  const match=rows.filter(r=>r.image===pin.photo);
  if(!match.length||match.some(r=>r.author!==match[0].author))return;
  if(pin.account&&match[0].author==='self')return;
  return current.get(match[0].author)
 }
 if(current.size===1){
  const only=current.values().next().value;
  if(only.xpMeta?.first&&only.xpMeta.added===false)return;
  return only
 }
 // Never infer permission on a shared legacy card from a mutable timestamp.
 const added=[...current.values()].filter(r=>r.xpMeta?.added===true);
 if(added.length===1&&new Set(rows.map(ref)).size===1)return added[0]
}
function redirect(state,ids,target){
 // Keep the entire equivalence class flat, including chains across categories.
 for(const [source,drink] of Object.entries(state.links)){
  if(ids.includes(ref(drink)))state.links[source]=target
 }
 for(const id of ids)state.links[id]=target
}
async function publish(store,state){
 state.version++;
 // Exactly one writer can commit this version.
 return store.insert('decisions/'+String(state.version).padStart(12,'0')+'.json',state)
}
export async function reports(input,store,actor,getCatalogue){
 const op=input?.op;
 if(!['links','report','queue','merge','reject','pin','correct'].includes(op))return {error:'invalid'};
 const state=await store.latest()||snapshot();
 if(op==='links'&&(!input.posts||!state.owners))return input.posts?{...publicView(state),posts:{}}:publicView(state);
 const catalogue=await getCatalogue();
 if(['queue','merge','reject'].includes(op)&&catalogue.mod!==true)return {error:'forbidden'};
 if(!Array.isArray(catalogue.entries20))throw Error('catalogue');
 const {drinks,groups}=indexOfDrinks(catalogue.entries20,state.links);
 const canonical=id=>state.links[id]?ref(state.links[id]):id;
 const account=await hash('post:'+actor);
 function view(){
  const data=publicView(state);
  if(input.posts){
   data.posts={};
   // Return only references already visible to this caller, never account IDs.
   for(const [id,pin] of Object.entries(state.owners||{})){
    const rows=groups.get(id);
    if(rows)data.posts[id]=creator(rows,pin,account)?.image||null
   }
  }
  return data
 }
 if(op==='links')return view();
 if(op==='pin'||op==='correct'){
  const source=input.source;
  if(!validRef(source)||!groups.has(source))return {error:'stale'};
  const rows=groups.get(source),pin=state.owners?.[source];
  const author=creator(rows,pin,account);
  if(!author||typeof author.image!=='string'||author.image.length!==36)return {error:'forbidden'};
  // Before the second rating, a reader can anchor the sole original photo.
  // Only its server-verified owner can bind an account or change the post.
  const mine=author.author==='self';
  if(!mine&&(op!=='pin'||pin||new Set(rows.map(r=>r.author)).size!==1))return {error:'forbidden'};
  const owner={photo:author.image,account:mine?account:null};
  state.owners??={};
  if(op==='pin'){
   if(pin?.account===account&&pin.photo===owner.photo)return {...view(),status:'pinned'};
   state.owners[source]=owner
  }else{
   if(input.version!==state.version)return {error:'stale'};
   const {cat,name}=input;
   if(catalogueEntry(input)!==input||typeof cat!=='string'||(!categories.has(cat)&&!await store.approvedCategory?.(cat))||
      typeof name!=='string'||!key(name)||name.length>100||
      /[\u0000-\u001f\u007f]/u.test(name))return {error:'invalid'};
   const target={cat,name:name.trim()},dest=ref(target);
   if(canonical(dest)!==source&&(drinks.has(dest)||state.links[dest]||state.owners[dest]))return {error:'occupied'};
   if(drinks.get(source).name===target.name&&dest===source)return {error:'invalid'};
   const day=new Date().toISOString().slice(0,10);
   if(!await store.reserve('corrections/'+await hash(actor+':'+day),String(state.version)))return {error:'limit'};
   redirect(state,[source,dest],target);
   delete state.owners[source];state.owners[dest]=owner;
   groups.set(dest,rows)
  }
  if(!await publish(store,state))return {error:'stale'};
  return {...view(),status:op==='pin'?'pinned':'corrected'}
 }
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
  return {...view(),items:items.slice(0,20)}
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
  redirect(state,[a,b],keep);
  if(state.owners)delete state.owners[input.keep===a?b:a]
 }
 state.resolved[input.id]=op;
 if(!await publish(store,state))return {error:'stale'};
 return {...view(),status:op==='merge'?'merged':'rejected'}
}
