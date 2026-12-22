// Regenerate the offline browser labels from the review manifests.
// Retailer links stay with the build tools. Lookups never query the retailer.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {gtin} from '../../supabase/functions/drink-barcode/product.mjs';
import {retail} from './retail.mjs';
import data from '../../supabase/functions/drink-barcode/catalogue.json' with {type:'json'};
import samples from './reviewed.json' with {type:'json'};
import fronts from './fronts130.json' with {type:'json'};
import thumbs from './thumbs1107.json' with {type:'json'};
import sources from './origins112.json' with {type:'json'};

const file=new URL('../../scanner/labels130.mjs',import.meta.url),current=readFileSync(file,'utf8');
const lists=current.slice(current.indexOf('// HQD Hip-Hop'),current.indexOf('// Only supplier-confirmed'));
assert(lists.includes('export function labelInfo'));
const groups=(arr,n=6)=>arr.reduce((s,x,i)=>s+(i%n?',':i?',\n ':' ')+x,'');
const codes=keys=>groups(keys.sort().map(c=>"'"+c+"'"));
const turns=new Map([['5060608742790',90],['5060895740899',90],['5060895744125',90],['8801056167509',90]]);
for(const [code,,,,,turn] of samples)if(turn&&fronts[code])turns.set(code,({3:180,6:90,8:-90})[turn]);
const rotations=groups([...turns.keys()].sort().map(c=>{
 assert(fronts[c]&&turns.get(c),c);
 return "['"+c+"',"+turns.get(c)+"]"
}),4);

const countries=new Map(),volumes=new Map();
// OFF quantity with an explicit unit on the individual pack. The full
// nutrition table may be incomplete even when the size is unambiguous.
const labelled=new Map([
 ['4600494694202',['Adrenaline Rush','0.449 л',449]],
 ['4600494666612',['Adrenaline Rush Zero Sugar','449 ml',449]],
 ['42117469',['Powerade Blood Orange CL. 50','500 ml',500]],
 ['5940652067028',['Veroni Active Isotonic Sport Drink Multifruit','700 ml',700]],
 ['8719323801394',['Euro Shopper Sport Drink, Isotonic tropical berry flavour','500ml',500]]
]);
for(const block of data.blocks){
 for(const [code,index,name,,flags] of JSON.parse(gunzipSync(Buffer.from(block,'base64')))){
  if(labelled.has(code)){
   const [label,unit,ml]=labelled.get(code);
   assert.equal(name,label,code);
   assert(!(flags&32)&&!sources[code]&&!data.packageMl[code],code);
   assert.equal(Math.round(parseFloat(unit)*(unit.endsWith('л')?1000:1)),ml);
   volumes.set(code,ml)
  }
  if(!Object.hasOwn(sources,code))continue;
  const [cat,label,country,title]=sources[code],source=retail.get(gtin(code));
  assert.deepEqual([data.categories[index],name],[cat,label],code);
  assert(source?.code===code&&source.cat===cat&&source.market==='RU'&&(flags&1)&&!(flags&32),code);
  assert.match(source.source,/^https:\/\/napitki\.ru\/catalog\/items\/[\w.%-]+\/$/);
  assert.match(country,/^[А-ЯЁ][а-яёА-ЯЁ -]{1,39}$/u);
  if(!countries.has(country))countries.set(country,[]);
  countries.get(country).push(code);
  // Only an explicit unit on the individual bottle or can. Never infer
  // a capacity from an unlabelled number or multiply by the case count.
  const sizes=[...title.matchAll(/(?:^|\s)(\d+(?:[.,]\d{1,3})?)\s*(мл|л)(?=$|[\s.*\/])/giu)];
  if(sizes.length!==1)continue;
  const [,n,unit]=sizes[0],ml=Math.round(Number(n.replace(',','.'))*(unit.toLowerCase()==='л'?1000:1));
  assert(ml>=100&&ml<=2000,code);
  // These two Extra labels specify 145 ml. The supplier rounds to 0.15 l.
  // Accept its country only, and require a new review if either size changes.
  if(['8850228003022','8850228003046'].includes(code)){
   assert.deepEqual([country,ml,data.packageMl[code]],['Таиланд',150,145],code);
   continue
  }
  if(data.packageMl[code])assert.equal(data.packageMl[code],ml,code);
  else volumes.set(code,ml)
 }
}
const count=[...countries.values()].flat().length;
for(const c of labelled.keys())assert(volumes.has(c),c);
assert.equal(count,Object.keys(sources).length);
let output='// Local, original OFF photographs. The exact revisions are in tools/catalogue/fronts130.json.\n'+
 '// Do not derive a URL from a search term, a user submission or a product prefix.\n'+
 'export const fronts=new Set([\n'+codes(Object.keys(fronts))+'\n]);\n'+
 'const thumbnails=new Set([\n'+codes(Object.keys(thumbs))+'\n]);\n'+
 '// Correct orientation only at display time.\nconst rotations=new Map([\n'+rotations+'\n]);\n'+lists+
 '// Only supplier-confirmed packaging. Country is independent of the sales market.\nexport const origins=new Map();\n';
for(const [country,items] of [...countries].sort())output+="for(const code of [\n"+codes(items)+"\n])origins.set(code,'"+country+"');\n";
output+='export const extraVolumes=new Map([\n'+groups([...volumes.keys()].sort().map(c=>"['"+c+"',"+volumes.get(c)+"]"),4)+'\n]);\n';
if(process.argv.includes('--check'))assert(output===current,'Rebuild the reviewed labels with node tools/catalogue/labels112.mjs');
else writeFileSync(file,output);
console.log({countries:countries.size,count,local:countries.get('Россия').length,newVolumes:volumes.size,turns:turns.size});
