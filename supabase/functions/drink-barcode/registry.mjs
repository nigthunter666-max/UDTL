import {catalogueEntry,catalogueText} from '../drink-duplicates/reports.mjs';

import {catalogueRevision,seededProduct,packagedPhoto,archiveJPEG,illustrationJPEG} from './seed.mjs';
import {encodePhoto,storedPhoto,submissionPhoto} from './photos.mjs';
import {catalogueRequest,recoverReview} from './requests.mjs';
import {gtin,identify,photoURL,archiveURL,byCategory,reviewedBinding,excludedPack} from './product.mjs';
export {catalogueRevision,seededProduct};
export {trackMisses} from './misses.mjs';
export {gtin, identify} from './product.mjs';
const fields='code,product_name_ru,product_name,product_name_en,generic_name,brands,quantity,categories_tags,flavors,flavors_tags,image_front_url,image_front_small_url';
const headers={'User-Agent':'UDTL/0.84 (https://github.com/nigthunter666-max/UDTL)'};
async function request(url,limit,photo=false,signal=AbortSignal.timeout(6500)){
  const res=await fetch(url,{headers,redirect:'error',signal});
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
async function photo(url,signal){
  if(!photoURL(url))return null;
  let bytes;
  try{bytes=await request(url,115000,true,signal)}
  catch{return {error:'photo_unavailable'}}
  return encodePhoto(bytes)
}
async function download(drink,signal){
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
    const bytes=await request(archive,115000,true,signal).catch(()=>null);
    const image=await encodePhoto(archiveJPEG(label,bytes));
    if(image&&(!drink.sha||drink.sha===image.sha))return image
  }
  if(!drink.url)return null;
  // Both sizes use the same host. Don't restart the timeout after a stall.
  if(signal.aborted)return {error:'photo_unavailable'};
  const image=await photo(drink.url,signal);
  if((!image||image.error)&&!signal.aborted&&!drink.sha&&drink.url.endsWith('.400.jpg')){
    const small=drink.url.replace('.400.jpg','.200.jpg');
    const retry=await photo(small,signal);
    if(retry?.sha)drink.url=small;
    return retry??image
  }
  return image
}
function visible(drink){
  if(!drink)return null;
  const {name,cat,flavour,off,udtl}=catalogueEntry(drink);
  if(udtl)return {name,cat,udtl,...(drink.label?{label:drink.label}:{})};
  return off?{name,cat,flavour:catalogueText(flavour),off}:{name,cat}
}
async function liveProduct(code,signal){
  const number=code.startsWith('000000')?code.slice(-8):code.startsWith('0')?code.slice(1):code;
  const raw=await request('https://world.openfoodfacts.org/api/v2/product/'+number+'.json?fields='+fields,250000,false,signal);
  if(!raw)return {error:'not_found'};
  const data=JSON.parse(new TextDecoder().decode(raw));
  if(data.status===0)return {error:'not_found'};
  if(data.status!==1||gtin(data.product?.code)!==code)throw Error('catalogue');
  return identify(data.product,code,true)
}
// Candidates are never installed in the signed scan registry. Fetch the
// provider's own front label again when approving, never bytes from a client.
export async function coverCandidate(code,validatePhoto){
  if(!(await seededProduct(code))?.art)return;
  const signal=AbortSignal.timeout(4800);
  const item=await liveProduct(code,signal);
  if(!item.url||gtin(item.off)!==code||!photoURL(item.url))return;
  const downloaded=await download(item,signal);
  const clean=await submissionPhoto(downloaded?.image);
  if(clean&&validatePhoto(clean.image))return {code,image:clean.image,digest:clean.sha,source:item.off}
}
async function externalCover(input,{isModerator,inbox,validatePhoto,offline,candidate}){
  if(!await isModerator())return {error:'forbidden'};
  const find=candidate||(offline?async()=>null:code=>coverCandidate(code,validatePhoto));
  if(input.op==='find_covers'){
    const codes=input.codes;
    if(!Array.isArray(codes)||!codes.length||codes.length>3||codes.some(code=>!code||gtin(code)!==code))
      return {error:'invalid'};
    const skip=await inbox('skipped',{codes});
    if(skip.error)return skip;
    const results=await Promise.allSettled([...new Set(codes)].map(code=>find(code)));
    const items=results.flatMap(({value})=>value&&skip.items[value.code]!==value.digest?[value]:[]);
    return {items,partial:results.some(x=>x.status==='rejected')}
  }
  const {code,digest,decision}=input;
  if(!code||gtin(code)!==code||!/^[a-f0-9]{64}$/.test(digest)||!['publish','skip'].includes(decision)||
     !(await seededProduct(code))?.art)return {error:'invalid'};
  if(decision==='skip')return inbox('off',{code,digest});
  const item=await find(code);
  if(!item||item.digest!==digest)return {error:'changed'};
  return inbox('off',{code,digest,image:item.image})
}
async function cachedPhoto(store,sha){
  if(!store.files||!sha)return null;
  const cached=await store.files.read('photos/'+sha+'.json').catch(()=>null);
  return cached?storedPhoto(cached.image,sha):null
}
// One immutable secondary pin binds the other rendition to the same GTIN
// and primary digest. Old drafts remain valid after the photo recovers.
const alternate=(code,drink)=>'alternates/'+code+'/'+drink.sha+'.json';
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
  if(context&&['find_covers','decide_cover_source'].includes(input?.op))return externalCover(input,context);
  if(input?.op==='misses'){
    if(!await context?.isModerator?.())return {error:'forbidden'};
    if(!context.misses)return {error:'unavailable'};
    const page=await context.misses.page(input.page);
    return page.error?page:{...page,revision:catalogueRevision}
  }
  if(context&&['my_products','edit_product','status','suggest','suggest_review','catalogue_additions','queue','approve','reject'].includes(input?.op)){
    const result=await catalogueRequest(input,store,context);
    if(input.op==='approve'&&['approved','exists'].includes(result.status))
      await note(context,'resolved',input.code);
    return result
  }
  const code=gtin(input?.code);
  if(!code||!['lookup','product','link'].includes(input.op))return {error:'invalid_code'};
  const path='codes/'+code+'.json';
  let drink=reviewedBinding(await store.read(path));
  if(!drink&&excludedPack(code))return {error:'category'};
  if(input.op==='link'&&!drink)return {error:'scan_required'};
  if(input.op!=='product'||(drink&&!drink.off&&!drink.udtl))return {drink:visible(drink)};
  const fresh=!drink;
  if(fresh)drink=await seededProduct(code);
  const unknown=!drink;
  if(unknown){
    const pending=context&&store.files&&await store.files.read('pending/'+code+'.json').catch(()=>null);
    if(pending){
      const restored=await recoverReview(code,store,context.reviews,pending);
      if(!restored)return {error:'pending'};
      return product(restored,code,store,context)
    }
    drink=context?.offline?{error:'not_found'}:await liveProduct(code);
    if(drink.error){
      await note(context,'report',code,drink.error);
      return drink
    }
  }
  return product(drink,code,store,context,unknown)
}

async function product(drink,code,store,context,unknown=false){
  const path='codes/'+code+'.json';
  const pinned=drink.sha;
  // Never reuse a seller's photo or an illustration from another package.
  if(gtin(drink.udtl||drink.off)!==code)return {error:'changed'};
  const previous=drink.temporary?await store.read(alternate(code,drink)).catch(()=>null):null;
  const real=drink.temporary?previous?.sha:pinned;
  const cached=await cachedPhoto(store,real);
  if(cached)return {drink:visible(drink),image:cached.image};
  if(drink.udtl&&!drink.label&&!drink.art)return {error:'no_photo'};

  // The deadline covers both sizes, the archive, and a possible stale
  // revision check. A verified product never depends on a working CDN.
  const signal=AbortSignal.timeout(3200);
  const source={...drink,sha:real};
  let image;
  if(!context?.offline||source.art){
    image=await download(source,signal);
    if(!image&&!signal.aborted&&!real&&!source.art&&!unknown&&!source.label){
      const live=await liveProduct(code,signal).catch(()=>null);
      if(live?.url&&live.url!==source.url&&!signal.aborted){
        // A refresh may not change an existing registry binding.
        if(!pinned)drink=reviewedBinding(live);
        if(!pinned||live.cat===drink.cat&&live.name===drink.name){
          source.url=live.url;
          image=await download(source,signal)
        }
      }
    }
  }
  const temporary=!image?.sha||(!drink.art&&context?.validatePhoto?.(image.image)===false);
  if(temporary){
    const art=byCategory.get(catalogueEntry(drink).cat);
    if(!art||drink.art||!(drink.off||drink.label))return {error:'no_photo'};
    image=await encodePhoto(illustrationJPEG({art,udtl:code},true));
    if(!image)return {error:'no_photo'}
  }
  if(!pinned){
    const entry={...drink,sha:image.sha};
    if(temporary)entry.temporary=true;
    else if(source.url)entry.url=source.url;
    const winner=await store.insert(path,entry);
    if(winner.sha!==image.sha){
      if(!winner.sha)return {error:'changed'};
      return product(winner,code,store,context)
    }
    drink=winner
  }else if(image.sha!==pinned){
    if(Boolean(drink.temporary)===temporary)return {error:'changed'};
    const pin=previous||await store.insert(alternate(code,drink),{sha:image.sha});
    if(pin.sha!==image.sha)return {error:'changed'}
  }
  if(unknown)await note(context,'resolved',code);
  if(!temporary&&store.files)await store.files.insert('photos/'+image.sha+'.json',image).catch(()=>{});
  return {drink:visible(drink),image:image.image}
}

export {missingPage} from './seed.mjs';
