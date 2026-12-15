// One small partition per lookup. Never send the catalogue to the phone.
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

export async function seededProduct(code){
  if(!code||gtin(code)!==code)return null;
  const entries=await partition(Number(code)%data.blocks.length);
  const item=entries.find(([off])=>off.padStart(14,'0')===code);
  if(!item)return null;
  const [off,category,name,file]=item;
  const cat=data.categories[category],url=frontURL(off,file);
  if(!url||!cat||gtin(off)!==code)throw Error('catalogue');
  return {cat,name,flavour:'',off,url}
}
