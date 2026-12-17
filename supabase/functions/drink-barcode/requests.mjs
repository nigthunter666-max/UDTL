import {categories,catalogueText,catalogueEntry} from '../drink-duplicates/reports.mjs';
import {seededProduct} from './seed.mjs';
import {gtin} from './product.mjs';
import {submissionPhoto,storedPhoto} from './photos.mjs';

// Submitted images never enter the public catalogue until a moderator
// confirms the exact code, label and category. Store no contributor profile.
export async function catalogueRequest(input,store,{actor,isModerator,activity}){
  const files=store.files;
  const code=gtin(input.code);
  const path='pending/'+code+'.json',link='codes/'+code+'.json';
  // A status response never includes unapproved content or a decision ID.
  if(input.op==='status'){
    if(!code)return {error:'invalid_code'};
    const entry=await store.read(link)||await seededProduct(code);
    if(entry){
      const {cat,name}=catalogueEntry(entry);
      return {status:'available',cat,name}
    }
    return {status:await files.read(path)?'pending':'missing'}
  }
  if(input.op==='suggest'){
    if(!code||input.consent!==true)return {error:'invalid'};
    if(await store.read(link))return {status:'exists'};
    if(await files.read(path))return {status:'pending'};
    const image=await submissionPhoto(input.image);
    if(!image)return {error:'photo'};
    const day=new Date().toISOString().slice(0,10);
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(day+'/'+actor));
    const key=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    const id=crypto.randomUUID();
    for(let i=0;i<5;i++){
      const saved=await files.insert('limits/'+day+'/'+key+'/'+i+'.json',{id});
      if(saved.id===id)break;
      if(i===4)return {error:'limit'}
    }
    const row=await files.insert(path,{code,id,...image});
    if(row.id===id)await activity?.('track',{kind:'product',ticket:id,code});
    return {status:row.id===id?'sent':'pending'}
  }
  if(!await isModerator())return {error:'forbidden'};
  if(input.op==='queue'){
    const names=await files.pending();
    const rows=await Promise.all(names.filter(n=>/^\d{14}\.json$/.test(n)).slice(0,5).map(n=>files.read('pending/'+n)));
    return {items:rows.filter(Boolean).map(({code,id,image})=>({code,id,image}))}
  }
  if(!code||!['approve','reject'].includes(input.op))return {error:'invalid'};
  const row=await files.read(path);
  if(!row||row.id!==input.id)return {error:'changed'};
  const {name,cat}=catalogueEntry({name:catalogueText(input.name),cat:input.cat});
  const approve=input.op==='approve';
  if(approve&&(!categories.has(cat)||!/[а-яёa-z]/iu.test(name)||name.length<2||
    name.length>(['Соджу','Цикорий'].includes(cat)?90:100)||/\[UDTL|[<>]|https?:/i.test(name)))return {error:'invalid'};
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
