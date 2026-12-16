// Offline triage only. Never send the moderation list to a source or import
// unreviewed names into the rating index.
import {createReadStream,readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {pathToFileURL} from 'node:url';
import {publicCode} from '../../supabase/functions/drink-barcode/misses.mjs';
import {seededProduct} from '../../supabase/functions/drink-barcode/seed.mjs';

// Accept either a plain list of numbers or the moderator's two-column
// selection. Repeated copies of a page must not inflate demand.
export function readSelection(text){
 const raw=text.trim();
 if(!raw)throw Error('Empty code list');
 const [header,...lines]=raw.split(/\r?\n/);
 if(header!=='GTIN\tЗапросы')return raw.split(/\s+/).map(code=>({code}));
 if(!lines.length)throw Error('Empty selection');
 const totals=new Map();
 for(const line of lines){
  const [number,hits,...extra]=line.split('\t');
  const code=publicCode(number);
  if(!code||extra.length||!/^[1-9]\d*$/.test(hits)||!Number.isSafeInteger(+hits))throw Error('Invalid selection row');
  totals.set(code,Math.max(totals.get(code)||0,+hits))
 }
 return [...totals].map(([code,hits])=>({code,hits})).sort((a,b)=>b.hits-a.hits)
}

export function matchCodes(values){
 const results=new Map();
 for(const number of values){
  const code=publicCode(number);
  if(!code)throw Error('Invalid public GTIN: '+number);
  if(!results.has(code))results.set(code,new Map())
 }
 function add(number,label,url){
  const hits=results.get(publicCode(number));
  if(!hits||typeof label!=='string')return;
  const title=label.replace(/\s+/gu,' ').trim();
  if(!title)return;
  const checkPack=/(?:[хx×*]\s*(?:[2-9]|\d{2,})|(?<!\d)(?:[2-9]|\d{2,})\s*(?:шт|[хx×](?![а-яa-z]))|мультипак|набор)/iu.test(title);
  hits.set(JSON.stringify([url,title]),{title,url,checkPack})
 }
 function card(raw){
  if(/^\s*</u.test(raw)){
   const url=raw.match(/rel="canonical"\s+href="(https:\/\/napitki\.ru\/catalog\/items\/[a-z\d_%-]+\/?)"/i)?.[1];
   const codes=[...raw.matchAll(/GTIN:\s*<b>(\d+)<\/b>/gi)];
   if(!url||codes.length!==1)throw Error('Expected one Napitki.ru product');
   add(codes[0][1],raw.match(/<h1[^>]*>([^<]+)<\/h1>/i)?.[1],url.replace(/\/?$/,'/'));
   return
  }
  const p=JSON.parse(raw);
  if(Array.isArray(p)&&/^https:\/\/barcode-list\.ru\//.test(p[0])&&Array.isArray(p[2])){
   for(const [code,title] of p[2]){
    if(!/^\d+$/.test(code))continue;
    add(code,title,'https://barcode-list.ru/barcode/RU/barcode-'+code+'/'+encodeURIComponent('Поиск.htm'))
   }
  }else if(/^https:\/\/lavka\.yandex\.ru\/good\/[a-z\d._%-]+$/i.test(p.url)&&Array.isArray(p.gtin)){
   if(p.gtin.length===1)add(p.gtin[0],p.title,p.url)
  }else if(Number.isSafeInteger(p.id)&&p.id>0&&typeof p.gtin==='string'&&p.gtin_name){
   add(p.gtin,p.gtin_name,'https://marketplace.pepsico.digital/api/product/'+p.id)
  }else throw Error('Unsupported source card')
 }
 async function file(path){
  if(!path.endsWith('.jsonl'))return card(readFileSync(path,'utf8'));
  for await(const line of createInterface({input:createReadStream(path),crlfDelay:Infinity})){
   if(!line.trim())continue;
   const {code,title,brands}=JSON.parse(line);
   if(title)add(code,[brands,title].filter(Boolean).join(' '),'https://world.openfoodfacts.org/product/'+code)
  }
 }
 async function* rows(){
  for(const [code,hits] of results){
   const item=await seededProduct(code);
   yield {code,current:item?.name??null,candidates:[...hits.values()]}
  }
 }
 return {card,file,rows}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [list,...paths]=process.argv.slice(2);
 if(!list)throw Error('Usage: node tools/catalogue/match.mjs codes.txt [source ...]');
 const input=readSelection(readFileSync(list,'utf8'));
 const hits=new Map(input.map(item=>[item.code,item.hits]));
 const matches=matchCodes(input.map(item=>item.code));
 for(const path of paths)await matches.file(path);
 for await(const row of matches.rows())console.log(JSON.stringify({...row,hits:hits.get(row.code)}))
}
