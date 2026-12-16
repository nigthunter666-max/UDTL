import {createWriteStream} from 'node:fs';
import {once} from 'node:events';
import {partition} from '../../supabase/functions/drink-barcode/seed.mjs';
import {frontURL,archiveURL,gtin} from '../../supabase/functions/drink-barcode/product.mjs';
import {retail} from './retail.mjs';
import markets from './markets.json' with {type:'json'};
import {ref} from '../../supabase/functions/drink-duplicates/reports.mjs';
import data from '../../supabase/functions/drink-barcode/catalogue.json' with {type:'json'};

const rows=[];
for(let i=0;i<data.blocks.length;i++)rows.push(...await partition(i));
rows.sort((a,b)=>(b[4]&1)-(a[4]&1)||a[0].localeCompare(b[0]));
const csv=createWriteStream(process.argv[2]||'UDTL.csv');
const escape=value=>'"'+String(value).replace(/^(?=[=+@-])/,"'").replaceAll('"','""')+'"';
csv.write('\uFEFFШтрихкод;GTIN-14;Категория;Напиток;Ключ UDTL;Рынок РФ;Основание;Open Food Facts (ODbL);Фото (CC BY-SA 3.0);Дополнительный источник\r\n');
for(const [code,index,name,file,flags,raw,label=code] of rows){
 const cat=data.categories[index];
 const record=retail.get(gtin(code));
 const source=record?.source||markets[code]?.source||'';
 const illustrated=flags&16;
 const selection=record?.market==='BY'?'Подборка Беларуси · ':record?.market==='KZ'?'Подборка Казахстана · ':'';
 const fields=[code,gtin(code),cat,name,ref({name,cat}),flags&1?'Да':'',selection+(
  flags&32?'Только по полному коду · иллюстрация UDTL':
  illustrated&&source.startsWith('https://barcode-list.ru/')?'Бренд и название в Barcode-list · иллюстрация UDTL':
  illustrated?(flags&1?'Сверка кода · иллюстрация UDTL':flags&2?'По названию · иллюстрация UDTL':'По тегам · иллюстрация UDTL'):flags&8?'Дополнительная упаковка':flags&4?'Сверка с этикеткой':flags&2?'Категория по названию':'Категория по тегам'),
  illustrated&&source?'':'https://world.openfoodfacts.org/product/'+label,
  illustrated?'':archiveURL(label,raw)||frontURL(label,file),source];
 if(!csv.write(fields.map(escape).join(';')+'\r\n'))await once(csv,'drain')
}
csv.end()
