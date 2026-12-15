// A barcode lookup decompresses one small range on the server.
import data from './catalogue.json' with {type:'json'};
import {frontURL,gtin} from './product.mjs';

export const catalogueStats=data.stats;
export const packagedPhoto=label=>gtin(label)?data.photos?.[label]:undefined;
// Some archive JPEGs predate the rotation of the selected OFF cover.
// Apply a minimal EXIF orientation tag before hashing, without recompressing
// the image or changing the uploaded pixels. Leave processed covers alone.
export function archiveJPEG(label,bytes){
  const orientation=data.orientation?.[label];
  if(!orientation||!bytes||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)return bytes;
  const exif=Uint8Array.of(255,225,0,34,69,120,105,102,0,0, // APP1, Exif
    77,77,0,42,0,0,0,8,0,1,1,18,0,3,0,0,0,1,orientation>>8,orientation,0,0,0,0,0,0);
  const jpeg=new Uint8Array(bytes.length+exif.length);
  jpeg.set(bytes.subarray(0,2));jpeg.set(exif,2);jpeg.set(bytes.subarray(2),2+exif.length);
  return jpeg
}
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
  const [off,category,name,file,,raw,label]=item;
  const cat=data.categories[category],url=frontURL(label||off,file);
  if(!url||!cat||gtin(off)!==code)throw Error('catalogue');
  // Keep the scanned package ID for publish-rating and the OFF credit separate.
  return {cat,name,url,...(label?{udtl:code,label}:{off,flavour:''}),...(raw?{raw}:{})}
}
