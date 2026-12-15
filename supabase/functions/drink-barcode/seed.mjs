// A barcode lookup decompresses one small range on the server.
import data from './catalogue.json' with {type:'json'};
import {frontURL,gtin} from './product.mjs';

export const catalogueStats=data.stats;
export async function partition(n){
  const packed=data.blocks[n];
  if(!packed)return [];
  const bytes=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));
  const stream=new Response(bytes).body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json()
}

// The keys are inclusive GTIN-14 upper bounds. Padding makes lexical order
// identical to numeric order, even for UPC and EAN-8 with leading zeroes.
export function partitionIndex(code){
  let lo=0,hi=data.upperBounds.length;
  while(lo<hi){
    const mid=Math.floor((lo+hi)/2);
    if(data.upperBounds[mid]<code)lo=mid+1;
    else hi=mid
  }
  return lo
}

export async function seededProduct(code){
  if(!code||gtin(code)!==code)return null;
  const entries=await partition(partitionIndex(code));
  const item=entries.find(([off])=>off.padStart(14,'0')===code);
  if(!item)return null;
  const [off,category,name,file]=item;
  const cat=data.categories[category],url=frontURL(off,file);
  if(!url||!cat||gtin(off)!==code)throw Error('catalogue');
  return {cat,name,flavour:'',off,url}
}
