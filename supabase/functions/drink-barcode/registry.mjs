import {catalogueEntry,catalogueText} from '../drink-duplicates/reports.mjs';

import {catalogueRevision,seededProduct,packagedPhoto,archiveJPEG,illustrationJPEG} from './seed.mjs';
import {encodePhoto,storedPhoto} from './photos.mjs';
import {catalogueRequest} from './requests.mjs';
import {gtin,identify,photoURL,archiveURL} from './product.mjs';
export {catalogueRevision,seededProduct};
export {trackMisses} from './misses.mjs';
export {gtin, identify} from './product.mjs';
const fields='code,product_name_ru,product_name,product_name_en,generic_name,brands,quantity,categories_tags,flavors,flavors_tags,image_front_url,image_front_small_url';
const headers={'User-Agent':'UDTL/0.84 (https://github.com/nigthunter666-max/UDTL)'};
async function request(url,limit,photo=false){
  const res=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(6500)});
  if(res.status===404)return null;
  if(!res.ok||!res.body)throw Error('catalogue');
  if(photo&&!res.headers.get('content-type')?.toLowerCase().startsWith('image/jpeg'))return null;
  const reader=res.body.getReader(),out=new Uint8Array(limit);
  let length=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    if(length+value.length>limit){
      await reader.cancel();
      if(!photo)throw Error('catalogue');
      return null
    }
    out.set(value,length);length+=value.length
  }
  return out.subarray(0,length)
}
async function photo(url){
  if(!photoURL(url))return null;
  return encodePhoto(await request(url,115000,true))
}
async function download(drink){
  if(drink.art)return encodePhoto(illustrationJPEG(drink));
  const label=drink.label||drink.off;
  const bundled=packagedPhoto(label);
  if(bundled){
    const image=await encodePhoto(Uint8Array.from(atob(bundled),c=>c.charCodeAt(0)));
    if(image&&(!drink.sha||drink.sha===image.sha))return image
  }
  const archive=archiveURL(label,drink.raw);
  if(archive){
    // Both endpoints are controlled by OFF. Never use a caller-provided URL.
    const bytes=await request(archive,115000,true).catch(()=>null);
    const image=await encodePhoto(archiveJPEG(label,bytes));
    if(image&&(!drink.sha||drink.sha===image.sha))return image
  }
  if(!drink.url)return null;
  let image;
  try{image=await photo(drink.url)}
  catch(e){if(drink.sha||!drink.url.endsWith('.400.jpg'))throw e}
  if(!image&&!drink.sha&&drink.url.endsWith('.400.jpg')){
    drink.url=drink.url.replace('.400.jpg','.200.jpg');
    image=await photo(drink.url)
  }
  return image
}
function visible(drink){
  if(!drink)return null;
  const {name,cat,flavour,off,udtl}=catalogueEntry(drink);
  if(udtl)return {name,cat,udtl,...(drink.label?{label:drink.label}:{})};
  return off?{name,cat,flavour:catalogueText(flavour),off}:{name,cat}
}
// Misses are telemetry, never a prerequisite for scanning or moderation.
async function note(context,method,code,reason){
  if(!context?.misses)return;
  const task=context.misses[method](code,reason).catch(()=>{});
  if(context.defer)context.defer(task);
  else await task
}
// Existing UDTL links have priority. Only catalogue data can create a new link.
// The upload service checks the pinned SHA-256 of the exact catalogue JPEG.
export async function resolveCode(input,store,context) {
  if(input?.op==='misses'){
    if(!await context?.isModerator?.())return {error:'forbidden'};
    if(!context.misses)return {error:'unavailable'};
    const page=await context.misses.page(input.page);
    return page.error?page:{...page,revision:catalogueRevision}
  }
  if(context&&['status','suggest','queue','approve','reject'].includes(input?.op)){
    const result=await catalogueRequest(input,store,context);
    if(input.op==='approve'&&['approved','exists'].includes(result.status))
      await note(context,'resolved',input.code);
    return result
  }
  const code=gtin(input?.code);
  if(!code||!['lookup','product','link'].includes(input.op))return {error:'invalid_code'};
  const path='codes/'+code+'.json';
  let drink=await store.read(path);
  if(input.op==='link'&&!drink)return {error:'scan_required'};
  if(input.op!=='product'||(drink&&!drink.off&&!drink.udtl))return {drink:visible(drink)};
  let image;
  if(drink?.sha&&store.files){
    const cached=await store.files.read('photos/'+drink.sha+'.json').catch(()=>null);
    if(cached)image=await storedPhoto(cached.image,drink.sha);
    if(image)return {drink:visible(drink),image:image.image}
  }
  if(drink?.udtl&&!drink.label&&!drink.art)return {error:'no_photo'};
  const fresh=!drink;
  if(fresh)drink=await seededProduct(code);
  const unknown=!drink;
  if(context?.offline&&drink&&!drink.art)return {error:'no_photo'};
  async function miss(error){
    if(unknown)await note(context,'report',code,error);
    return {error}
  }
  if(fresh&&drink){
    image=await download(drink);
    // A stale export can reference a removed revision. Retry from live metadata.
    if(!image&&!context?.offline)drink=null
  }
  if(!drink){
    // A temporary outage in the proposals bucket must not block live lookups.
    if(context&&store.files&&await store.files.read('pending/'+code+'.json').catch(()=>null))return {error:'pending'};
    if(context?.offline)return miss('not_found');
    const number=code.startsWith('000000')?code.slice(-8):code.startsWith('0')?code.slice(1):code;
    const raw=await request('https://world.openfoodfacts.org/api/v2/product/'+number+'.json?fields='+fields,250000);
    if(!raw)return miss('not_found');
    const data=JSON.parse(new TextDecoder().decode(raw));
    if(data.status===0)return miss('not_found');
    if(data.status!==1||gtin(data.product?.code)!==code)throw Error('catalogue');
    drink=identify(data.product,code);
    if(drink.error)return miss(drink.error)
  }
  image??=await download(drink);
  if(!image)return miss('no_photo');
  if(!drink.sha)drink=await store.insert(path,{...drink,sha:image.sha});
  if(drink.sha!==image.sha)return {error:'changed'};
  if(unknown)await note(context,'resolved',code);
  if(store.files)await store.files.insert('photos/'+image.sha+'.json',image).catch(()=>{});
  return {drink:visible(drink),image:image.image}
}

export {missingPage} from './seed.mjs';
