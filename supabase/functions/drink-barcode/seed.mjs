// A barcode lookup decompresses one small range on the server.
import illustrations from './illustrations.json' with {type:'json'};
import data from './catalogue.json' with {type:'json'};
import {frontURL,gtin,archiveURL} from './product.mjs';

export const catalogueStats=data.stats;
export const catalogueRevision=data.revision;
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
  const rows=await new Response(stream).json();
  for(const row of rows){
    if(typeof row[3]==='number'){
      const file=data.files?.[row[3]];
      if(typeof file!=='string')throw Error('Missing catalogue image reference');
      row[3]=file
    }
  }
  return rows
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

// The packaged snapshot is immutable for the life of this worker. Keep
// at most one range, shared by concurrent reads of neighbouring barcodes.
let latest;
export async function seededProduct(code){
  if(!code||gtin(code)!==code)return null;
  const index=partitionIndex(code);
  if(latest?.index!==index)latest={index,rows:partition(index)};
  const range=latest;
  let entries;
  try{entries=await range.rows}
  catch(error){if(latest===range)latest=null;throw error}
  const item=entries.find(([off])=>off.padStart(14,'0')===code);
  if(!item)return null;
  const [off,category,name,file,flags,raw,label]=item;
  if(flags&16){
    const cat=data.categories[category];
    if(!cat||!Object.hasOwn(illustrations,file)||gtin(off)!==code)throw Error('catalogue');
    return {name,cat,udtl:code,art:file}
  }
  const cat=data.categories[category],url=frontURL(label||off,file);
  if(!cat||gtin(off)!==code||(!url&&!(file==='archive'&&archiveURL(off,raw))))throw Error('catalogue');
  // Keep the scanned package ID for publish-rating and the OFF credit separate.
  return {cat,name,url,...(label?{udtl:code,label}:{off,flavour:''}),...(raw?{raw}:{})}
}

// A category illustration is not a photograph of the brand. Bind its exact
// bytes to the scanned code, so two cans cannot authorize each other's JPEG.
export function illustrationJPEG({art,udtl},temporary=false){
  if(!Object.hasOwn(illustrations,art)||!udtl||gtin(udtl)!==udtl)throw Error('illustration');
  const bytes=Uint8Array.from(atob(illustrations[art]),c=>c.charCodeAt(0));
  const tag=new TextEncoder().encode((temporary?'UDTL-TMP:':'UDTL-ART:')+udtl);
  const jpeg=new Uint8Array(bytes.length+tag.length+4);
  jpeg.set([255,216,255,254,0,tag.length+2]);
  jpeg.set(tag,6);jpeg.set(bytes.subarray(2),6+tag.length);
  return jpeg
}

// Pages use a stable absolute row cursor; never copy packaging images into the listing.
export async function missingPage(cursor,exclude,term=''){
 const query=String(term).trim().toLowerCase().slice(0,64);
 if(!Number.isSafeInteger(cursor)||cursor<0||cursor>data.blocks.length*10000)throw Error('cursor');
 const rows=[];
 let start=Math.floor(cursor/10000),end=start;
 for(;end<data.blocks.length&&end<start+6;end++){
  const block=await partition(end);
  for(let i=end===start?cursor%10000:0;i<block.length;i++){
   const [off,category,name,,flags]=block[i];
   if(!(flags&16)||!name||!data.categories[category])continue;
   const code=off.padStart(14,'0'),cat=data.categories[category];
   if(query&&!(name+' '+cat+' '+code).toLowerCase().includes(query))continue;
   rows.push({code,cat,name,next:end*10000+i+1});
   if(rows.length===100)break
  }
  if(rows.length===100)break
 }
 const available=rows.length?new Set(await exclude(rows.map(r=>r.code))):new Set();
 const items=rows.filter(r=>available.has(r.code)).slice(0,12);
 const next=items.length===12?items.at(-1).next:rows.length===100?rows.at(-1).next:end<data.blocks.length?end*10000:null;
 return {items,next}
}
