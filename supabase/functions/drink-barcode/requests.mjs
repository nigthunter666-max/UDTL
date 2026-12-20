import {categories,catalogueText,catalogueEntry} from '../drink-duplicates/reports.mjs';
import {seededProduct} from './seed.mjs';
import {gtin} from './product.mjs';
import {submissionPhoto,storedPhoto} from './photos.mjs';

// Submitted images never enter the public catalogue until a moderator
// confirms the exact code, label and category. Store no contributor profile.
export async function catalogueRequest(input,store,{actor,isModerator,activity,reviews,validatePhoto,notify}){
  const files=store.files;
  const code=gtin(input.code);
  const path='pending/'+code+'.json',link='codes/'+code+'.json';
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
    if(await store.read(link))return {status:'exists'};
    const pending=await files.read(path);
    if(pending&&!combined)return {status:'pending'};
    const image=await submissionPhoto(input.image);
    if(!image)return {error:'photo'};
    // A response can be lost after the private upload. Confirm only an
    // identical submission from the same verified account. The owner alert
    // uses the ticket's unique key, so retrying it is also safe.
    const fingerprint=combined?await digest(JSON.stringify([actor,code,image.sha,input.grade,body])):null;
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
    if(combined)await activity('track',{kind:'product',ticket:id,code,sha:image.sha});
    const row=await files.insert(path,{code,id,...image,...(combined?{fingerprint,review:{grade:input.grade,body}}:{})});
    if(combined)return confirm(row);
    if(row.id===id)await activity?.('track',{kind:'product',ticket:id,code});
    return {status:row.id===id?'sent':'pending'}
  }
  if(!await isModerator())return {error:'forbidden'};
  if(input.op==='queue'){
    const names=await files.pending();
    const rows=await Promise.all(names.filter(n=>/^\d{14}\.json$/.test(n)).slice(0,5).map(n=>files.read('pending/'+n)));
    return {items:rows.filter(Boolean).map(({code,id,image,review})=>({code,id,image,...(review?{review}:{})}))}
  }
  if(!code||!['approve','reject'].includes(input.op))return {error:'invalid'};
  const row=await files.read(path);
  if(!row||row.id!==input.id)return {error:'changed'};
  const {name,cat}=catalogueEntry({name:catalogueText(input.name),cat:input.cat});
  const approve=input.op==='approve';
  if(approve&&(!categories.has(cat)||!/[а-яёa-z]/iu.test(name)||name.length<2||
    name.length>(['Соджу','Цикорий'].includes(cat)?90:100)||/\[UDTL|[<>]|https?:/i.test(name)))return {error:'invalid'};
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
    const result=await reviews(input.op,{ticket:row.id,code,sha:row.sha,...(approve?
      {name,cat,image:row.image,grade:row.review.grade,body:row.review.body}:{})});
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
