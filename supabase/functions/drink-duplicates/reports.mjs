// Canonical names must match the browser before applying moderator decisions.
const key=x=>x.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/gu,'');
export const categories=new Set([
 'Вода','Газированные напитки','Соки','Энергетики','Квас','Морсы','Компоты','Спортивные напитки',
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
 ['Газированные напитки','Coca-Cola','Кока-Кола'],
 ['Газированные напитки','Pepsi','Пепси'],
 ['Газированные напитки','Sprite','Спрайт'],
 ['Газированные напитки','Fanta','Фанта']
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
function storageLabel(row){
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
const sodaCategory='Газированные напитки';
// The old LIT Feijoa card was filed under energy drinks. Accept its
// displayed name and its saved ID without changing the stored review.
function publicCategory(cat,name){
 if(cat==='Лимонады'||(cat==='Энергетики'&&/^lit\s*energy\s*фейхоа$/iu.test(name)))return sodaCategory;
 return cat
}
// The provider sometimes returns HTML entities, even in JSON. Decode text only.
// The browser must still escape the result when rendering it.
const catalogueEntities=new Map(Object.entries({
 quot:'"',apos:"'",amp:'&',lt:'<',gt:'>',nbsp:' ',laquo:'«',raquo:'»',
 ldquo:'“',rdquo:'”',bdquo:'„',rsquo:'’',lsquo:'‘',ndash:'–',mdash:'—',hellip:'…'
}));
export function catalogueText(value){
 if(typeof value!=='string')return '';
 let text=value;
 for(let i=0;i<3&&text.includes('&');i++){
  const next=text.replace(/&(#[0-9]{1,7}|#x[\da-f]{1,6}|[a-z]{2,8});/gi,(match,entity)=>{
   if(entity[0]!=='#')return catalogueEntities.get(entity.toLowerCase())??match;
   const n=Number('0'+entity.slice(1));
   return n>0&&n<=0x10ffff&&(n<0xd800||n>0xdfff)?String.fromCodePoint(n):match
  });
  if(next===text)break;
  text=next
 }
 return text.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ')
  .replace(/\s+/gu,' ').trim().replace(/["“„]([^"“”„]+)["”“]/gu,'«$1»')
}
function catalogueName(cat,value){
 const name=catalogueText(value);
 // Omit the repeated category only between a brand and a quoted variety.
 return cat===sodaCategory?name.replace(/^(.+?) газированный напиток (?=«[^»]+»)/iu,'$1 '):name
}
export function catalogueEntry(row){
 if(typeof row?.name!=='string')return row;
 const label=storageLabel(row),cat=publicCategory(label.cat,label.name),name=catalogueName(cat,label.name);
 if(cat===row.cat&&name===row.name)return row;
 return {...row,cat,name}
}
// Old bookmarks and moderation records store punctuation-free IDs. Only
// recover an encoded ID from the actual old label, never by guessing substrings.
export function catalogueRefs(rows){
 const old=new Map();
 for(const raw of rows){
  if(typeof raw?.name!=='string')continue;
  const label=storageLabel(raw.storage||raw),cat=publicCategory(label.cat,label.name);
  const name=catalogueName(cat,label.name);
  if(name!==label.name)old.set(cat+':'+drinkId(cat,label.name),cat+':'+drinkId(cat,name))
 }
 return source=>{
  if(typeof source!=='string')return source;
  const i=source.indexOf(':');
  if(i<1)return source;
  const cat=publicCategory(source.slice(0,i),source.slice(i+1)),id=cat+':'+drinkId(cat,source.slice(i+1));
  return old.get(id)||id
 }
}

export function ref(drink){
 const cat=publicCategory(drink.cat,drink.name);
 return cat+':'+drinkId(cat,catalogueName(cat,drink.name))
}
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
 if(!['links','report','queue','moderation_count','merge','reject','pin','correct','issue','edit_card','restore_card'].includes(op))return {error:'invalid'};
 const state=await store.latest()||snapshot();
 const linksOnly=op==='links'&&(!input.posts||!state.owners);
 const catalogue=linksOnly?{entries20:[]}:await getCatalogue();
 if(['queue','moderation_count','merge','reject'].includes(op)&&catalogue.mod!==true)return {error:'forbidden'};
 if(!Array.isArray(catalogue.entries20))throw Error('catalogue');
 const currentRef=catalogueRefs(catalogue.entries20);
 state.links=Object.fromEntries(Object.entries(state.links).map(([k,v])=>[currentRef(k),catalogueEntry(v)]));
 if(linksOnly)return input.posts?{...publicView(state),posts:{}}:publicView(state);
 if(state.owners)state.owners=Object.fromEntries(Object.entries(state.owners).map(([k,v])=>[currentRef(k),v]));
 const {drinks,groups}=indexOfDrinks(catalogue.entries20,state.links);
 const canonical=key=>{const id=currentRef(key);return state.links[id]?ref(state.links[id]):id};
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
 if(['edit_card','issue'].includes(op)&&!validRef(input.source))return {error:'invalid'};
 if(op==='issue'){
  const source=canonical(input.source),drink=drinks.get(source),note=input.note||'';
  if(!drink||!['name','flavour','category','photo'].includes(input.problem)||typeof note!=='string'||note.length>180)return {error:'invalid'};
  return {issue:{...drink,source,problem:input.problem,note:note.trim()}}
 }
 if(op==='restore_card'||op==='edit_card'){
  if(!await store.isOwner?.())return {error:'forbidden'};
  if(input.version!==state.version)return {error:'stale'};
  if(op==='restore_card'){
   if(!state.restore)return {error:'stale'};
   const {links,owners,resolved,name}=state.restore;
   Object.assign(state,{links,owners,resolved});delete state.restore;
   if(!await publish(store,state))return {error:'stale'};
   return {...view(),status:'reopened',title:name}
  }
  const source=currentRef(input.source),original=drinks.get(source);
  if(!original)return {error:'stale'};
  const cat=input.cat,name=typeof input.name==='string'?input.name.trim():'';
  if(!categories.has(cat)&&!await store.approvedCategory?.(cat)||!key(name)||name.length>100||/[<>\x00-\x1f]|https?:|\[UDTL/i.test(name))return {error:'invalid'};
  const target={cat,name},dest=ref(target);
  if(canonical(dest)!==source&&(drinks.has(dest)||state.links[dest]||state.owners?.[dest]))return {error:'occupied'};
  state.restore={links:structuredClone(state.links),owners:structuredClone(state.owners||{}),resolved:structuredClone(state.resolved),name:original.name};
  redirect(state,[source,dest],target);
  if(state.owners?.[source]&&source!==dest){state.owners[dest]=state.owners[source];delete state.owners[source]}
  groups.set(dest,groups.get(source));
  if(!await publish(store,state))return {error:'stale'};
  return {...view(),status:'edited',title:original.name+' → '+name}
 }
 if(op==='pin'||op==='correct'){
  const source=currentRef(input.source);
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
  delete state.restore;
  if(!await publish(store,state))return {error:'stale'};
  return {...view(),status:op==='pin'?'pinned':'corrected'}
 }
 if(op==='report'){
  const a=currentRef(input.a),b=currentRef(input.b),note=input.note??'';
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
 if(op==='queue'||op==='moderation_count'){
  const items=[],counting=op==='moderation_count';
  let count=0;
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
    if(counting)count+=rows.filter(Boolean).length;
    else items.push(...rows.filter(Boolean))
   }
   if(items.length>=20)break
  }
  return counting?{count}:{...view(),items:items.slice(0,20)}
 }
 if(typeof input.id!=='string'||!ticketPattern.test(input.id))return {error:'invalid'};
 if(state.resolved[input.id])return {error:'reviewed'};
 if(input.version!==state.version)return {error:'stale'};
 const report=await store.read('reports/'+input.id+'.json');
 if(!report)return {error:'stale'};
 const a=canonical(report.a),b=canonical(report.b);
 if(a===b)return {error:'stale'};
 if(!drinks.has(a)||!drinks.has(b))return {error:'stale'};
 state.restore={links:structuredClone(state.links),owners:structuredClone(state.owners||{}),resolved:structuredClone(state.resolved),name:drinks.get(a).name+' / '+drinks.get(b).name};
 if(op==='merge'){
  const idToKeep=currentRef(input.keep);
  if(idToKeep!==a&&idToKeep!==b)return {error:'invalid'};
  const keep=drinks.get(idToKeep);
  redirect(state,[a,b],keep);
  if(state.owners)delete state.owners[idToKeep===a?b:a]
 }
 state.resolved[input.id]=op;
 if(!await publish(store,state))return {error:'stale'};
 return {...view(),status:op==='merge'?'merged':'rejected'}
}
