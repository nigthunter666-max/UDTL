import {categories,catalogueText,catalogueEntry} from '../drink-duplicates/reports.mjs';
import {seededProduct} from './seed.mjs';
import {gtin} from './product.mjs';
import {submissionPhoto,storedPhoto} from './photos.mjs';

// Submitted images never enter the public catalogue until a moderator
// confirms the exact code, label and category. Store no contributor profile.
export const productReasons={blur:'Не видно название или вкус',wrong:'Упаковка не совпадает с кодом',duplicate:'Уже есть в каталоге',text:'Исправь текст отзыва',privacy:'В кадре есть личные данные',other:'Не подходит для каталога'};
export function validLabel(name,cat){
  return categories.has(cat)&&typeof name==='string'&&/[а-яёa-z]/iu.test(name)&&name.length>=2&&
    name.length<=(['Соджу','Цикорий'].includes(cat)?90:100)&&!/\[UDTL|[<>]|https?:/i.test(name)
}
export async function catalogueRequest(input,store,{actor,isModerator,activity,reviews,validatePhoto,notify,inbox}){
  const files=store.files;
  const code=gtin(input.code);
  const path='pending/'+code+'.json',link='codes/'+code+'.json';
  if(input.op==='my_products'){
    const data=await inbox('mine',{});
    if(!Array.isArray(data.items))throw Error('history');
    const items=[],seen=new Set();
    // A competing upload may have lost the unique Storage insert after tracking.
    // Never show someone else's submission as the current user's pending item.
    for(let i=0;i<data.items.length&&items.length<20;i+=5){
      const batch=await Promise.all(data.items.slice(i,i+5).map(async r=>{
        if(!gtin(r.code))return;
        if(!r.resolved){
          const row=await files.read('pending/'+r.code+'.json');
          if(row?.id!==r.ticket)return;
        }
        return r
      }));
      for(const row of batch)if(row&&!seen.has(row.code)&&items.length<20){seen.add(row.code);items.push(row)}
    }
    return {items}
  }
  if(input.op==='edit_product')return inbox('edit',{ticket:input.ticket});
  if(input.op==='catalogue_additions')return reviews('catalogue',{});
  // A status response never includes unapproved content or a decision ID.
  if(input.op==='status'){
    if(!code)return {error:'invalid_code'};
    const entry=await store.read(link)||await recoverReview(code,store,reviews)||await seededProduct(code);
    if(entry){
      const {cat,name}=catalogueEntry(entry);
      return {status:'available',cat,name,...(entry.review?{review:true}:{})}
    }
    return {status:await files.read(path)?'pending':'missing'}
  }
  if(input.op==='suggest'||input.op==='suggest_review'){
    if(!code||input.consent!==true)return {error:'invalid'};
    // Separate operation so an old deployment can never silently drop a review.
    const combined=input.op==='suggest_review';
    if(reviews&&!combined)return {error:'review_required'};
    const body=typeof input.body==='string'?input.body.trim():'';
    if(combined&&(!reviews||!activity||typeof input.grade!=='string'||!/^[FDCBAS]$/.test(input.grade)||
      !body||input.body.length>1200||body.includes('\0')))return {error:'review_required'};
    const name=typeof input.name==='string'?catalogueText(input.name):'';
    const cat=categories.has(input.cat)?input.cat:'';
    if(combined&&(name.length>90||name&&!validLabel(name,cat||'Вода')||input.cat&&!cat))return {error:'invalid'};
    const hint=combined&&(name||cat)?{name,cat}:{};
    const clientId=combined&&typeof input.clientId==='string'&&/^[a-f0-9]{32}$/.test(input.clientId)?input.clientId:null;
    if(clientId&&inbox&&(await inbox('receipt',{code,clientId})).done)return {status:'sent'};
    if(await store.read(link)||combined&&await seededProduct(code))return {status:'exists'};
    const pending=await files.read(path);
    if(pending&&!combined)return {status:'pending'};
    const image=await submissionPhoto(input.image);
    if(!image)return {error:'photo'};
    // A response can be lost after the private upload. Confirm only an
    // identical submission from the same verified account. The owner alert
    // uses the ticket's unique key, so retrying it is also safe.
    const fingerprint=combined?await digest(JSON.stringify([actor,code,image.sha,input.grade,body,...(name||cat?[name,cat]:[])])):null;
    async function confirm(row){
      if(row.fingerprint!==fingerprint)return {status:'pending'};
      await notify?.(row.id);
      return {status:'sent'}
    }
    if(pending)return confirm(pending);
    if(combined&&validatePhoto&&!validatePhoto(image.image))return {error:'photo'};
    const day=new Date().toISOString().slice(0,10);
    const key=await digest(day+'/'+actor);
    const id=crypto.randomUUID();
    for(let i=0;i<5;i++){
      const saved=await files.insert('limits/'+day+'/'+key+'/'+i+'.json',{id});
      if(saved.id===id)break;
      if(i===4)return {error:'limit'}
    }
    // Bind the verified account before exposing a ticket to the queue. Neither
    // its author nor their access token is stored with the package or review.
    if(combined)await activity('track',{kind:'product',ticket:id,code,sha:image.sha,...hint,...(clientId?{clientId}:{})});
    const row=await files.insert(path,{code,id,...image,...hint,...(combined?{fingerprint,review:{grade:input.grade,body}}:{})});
    if(combined)return confirm(row);
    if(row.id===id)await activity?.('track',{kind:'product',ticket:id,code});
    return {status:row.id===id?'sent':'pending'}
  }
  if(!await isModerator())return {error:'forbidden'};
  if(input.op==='queue'){
    const names=await files.pending();
    const rows=await Promise.all(names.filter(n=>/^\d{14}\.json$/.test(n)).slice(0,5).map(n=>files.read('pending/'+n)));
    const tickets=rows.filter(r=>r?.review).map(r=>r.id);
    const labels=tickets.length&&inbox?await inbox('labels',{tickets}):{items:{}};
    if(labels.error)return labels;
    return {items:rows.filter(Boolean).map(({code,id,image,review,name,cat})=>({code,id,image,
      ...(name||cat?{name,cat}:{}),...(review?{review,revision:0,...labels.items[id]}:{})}))}
  }
  if(!code||!['approve','reject'].includes(input.op))return {error:'invalid'};
  const row=await files.read(path);
  if(!row||row.id!==input.id)return {error:'changed'};
  const {name,cat}=catalogueEntry({name:catalogueText(input.name),cat:input.cat});
  const approve=input.op==='approve';
  if(approve&&!validLabel(name,cat))return {error:'invalid'};
  const reason=input.reason??'other';
  if(!approve&&!Object.hasOwn(productReasons,reason))return {error:'reason'};
  if(row.review){
    if(!reviews)return {error:'unavailable'};
    if(approve){
      const current=await store.read(link);
      if(current&&(!current.review||current.sha!==row.sha))return {error:'changed'};
      const photo=await storedPhoto(row.image,row.sha);
      if(!photo)throw Error('photo');
      await files.insert('photos/'+photo.sha+'.json',photo)
    }
    // Read the immutable payload, never grade, text or actor from the decision.
    const args={ticket:row.id,code,sha:row.sha,...(approve?
      {name,cat,image:row.image,grade:row.review.grade,body:row.review.body}:
      {reason,draft:{code,name:row.name,cat:row.cat,image:row.image,...row.review}})};
    const result=inbox?await inbox('decide',{...args,decision:input.op,...(Number.isInteger(input.revision)?{revision:input.revision}:{})}):await reviews(input.op,args);
    if(result.error)return {error:result.error};
    if(!['approved','rejected'].includes(result.status))throw Error('unconfirmed');
    if(result.status==='approved')await pinReview(store,code,{sha:row.sha,cat:result.cat,name:result.name});
    if((await files.read(path))?.id===row.id)await files.remove(path);
    return {status:result.status,review:true}
  }
  // First moderator wins. Replaying a decision after an interrupted write
  // completes that same decision, never the second moderator's proposed label.
  const decision=await files.insert('decisions/'+row.id+'.json',approve?{approve,name,cat}:{approve});
  let status='rejected';
  if(decision.approve){
    const photo=await storedPhoto(row.image,row.sha);
    if(!photo)throw Error('photo');
    await files.insert('photos/'+photo.sha+'.json',photo);
    const saved=await store.insert(link,{udtl:code,name:decision.name,cat:decision.cat,sha:photo.sha});
    status=saved.udtl===code&&saved.sha===row.sha?'approved':'exists'
  }
  await activity?.('audit',{kind:'product',ticket:row.id,code,name:decision.name||code,outcome:status});
  if((await files.read(path))?.id===row.id)await files.remove(path);
  return {status}
}

async function digest(text){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
async function pinReview(store,code,{name,cat,sha}){
  const entry=await store.insert('codes/'+code+'.json',{udtl:code,cat,name,sha,review:true});
  if(entry.udtl!==code||entry.sha!==sha||entry.cat!==cat||entry.name!==name)throw Error('changed');
  return entry
}

// SQL is authoritative. If the connection dropped after commit but before
// the cache write, the next scan can restore the pin without another save.
export async function recoverReview(code,store,reviews,pending){
  if(!reviews||!store.files)return null;
  const row=pending??await store.files.read('pending/'+code+'.json');
  if(!row?.review)return null;
  const item=await reviews('lookup',{code});
  if(item?.udtl!==code||item.sha!==row.sha)return null;
  return pinReview(store,code,item)
}
