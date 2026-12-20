// Intentionally small, exact GTIN overrides. No normalisation rule can merge
// a rating. The two sides of each pair were checked against both OFF fronts.
import {volumeMl} from './volume.mjs';
import retailSizes from './sizes1107.json' with {type:'json'};
export const pairs=[
 ['5410316442558','5410316967686','Водка','Smirnoff Nº21 Vodka','Smirnoff No.21 Vodka'],
 ['8410261719221','8410261719214','Соки','Auchan Zumo + Leche ＴＲＯＰＩＣＡＬ','Auchan Zumo + Leche Tropical']
];
const names=new Map(pairs.map(([code,,cat,from,to])=>[code,{cat,from,to}]));
export function originalLabel(code,name){
 const item=names.get(code);
 return item?.to===name?item.from:name
}
export function reviewedLabel(code,cat,name){
 const item=names.get(code);
 if(!item)return name;
 if(item.cat!==cat||item.from!==name)throw Error('Recheck label '+code);
 return item.to
}
// Extract one stated unit only. Ignore totals, multipacks, ranges, weights
// and multiple declarations. Uncertain sizes stay absent.
export function sizeOnLabel(label){
 const m=/^(.+?)\s+(\(?)([1-9]\d{0,4}(?:[.,]\d{1,3})?|0[.,]\d{1,3})\s*(мл|ml|л|l|cl)(\)?)(?:\s+(?:PET|пэт|can|ж\/б|ст\/б))?$/iu.exec(label);
 if(!m||Boolean(m[2])!==Boolean(m[5])||!/\p{L}/u.test(m[1]))return;
 if(/(?:\d\s*[xх×*"]|\bpack\b|\d\s*(?:cl|ml|мл|[lл])\b)|(?:^|\s)\d+$|[\/+.,(–-]$/iu.test(m[1]))return;
 return volumeMl(m[3]+m[4])
}
export function extraSize(code,name){
 const source=retailSizes[code];
 if(source){
  if(name!==source[0])throw Error('Recheck size '+code);
  return source[1]
 }
 // Printed near the base of this exact No.21 bottle.
 if(code==='5410316967686'&&name==='Smirnoff No.21 Vodka')return 350;
 return sizeOnLabel(name)
}
