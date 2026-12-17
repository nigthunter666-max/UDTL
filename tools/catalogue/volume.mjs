// Display only. A single physical volume is usable, a mass, a multipack
// or a range is not. Never guess a bottle size from its brand or GTIN.
export function volumeMl(value){
 const match=/^(\d{1,5}(?:[.,]\d{1,3})?)\s*(ml|мл|cl|l|л)$/iu.exec(String(value??'').trim());
 if(!match)return;
 const scale={ml:1,'мл':1,cl:10,l:1000,'л':1000}[match[2].toLowerCase()];
 const amount=Number(match[1].replace(',','.'))*scale;
 const ml=Math.round(amount);
 if(Math.abs(amount-ml)<1e-6&&ml>=20&&ml<=20000)return ml
}

// Exact package sizes from the corresponding product pages in retail.json.
export const checkedVolumes=new Map([
 ['4602441021031',500],['4602441021093',1000],['4602441022540',500],
 ['4934228903415',720],['4970860778004',720],
 ['4936446001089',720],['4936446001096',300],['4936446010067',720],['4936446010111',300],
 ['8000020000013',1000],['8000020000020',1000],['8000020000044',1000],['8000020175803',1000],
 ['8000020616009',500],['8004400007203',1000],['8011701089135',750],['8412325003383',750],['8427221023939',750],
 ...['8801030000396','8801030000488','8801048101023','8801048178018','8801048178308','8801048181292',
  '8801048181421','8801048921003','8801048921102','8801048941001','8801048951000','8802340112168','8802340112175']
  .map(code=>[code,360])
]);
