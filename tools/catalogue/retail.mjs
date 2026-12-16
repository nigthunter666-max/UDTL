import {categories,catalogueEntry,ref} from '../../supabase/functions/drink-duplicates/reports.mjs';
import {gtin} from '../../supabase/functions/drink-barcode/product.mjs';
import illustrations from '../../supabase/functions/drink-barcode/illustrations.json' with {type:'json'};
import records from './retail.json' with {type:'json'};

// Only the offline tools see retailer URLs. Neither the camera nor the
// server sends a scanned barcode, a photo or a search to a retailer.
const pictograms={
 water:['Вода'],fizzy:['Газированные напитки','Безалкогольные коктейли'],
 juice:['Соки'],sport:['Спортивные напитки'],energy:['Энергетики'],
 berry:['Морсы','Компоты','Сидр'],malt:['Квас','Пиво','Безалкогольное пиво','Медовуха'],
 milk:['Молоко','Кисломолочные напитки'],plant:['Растительные напитки'],
 smoothie:['Молочные коктейли','Смузи'],tea:['Чай'],coffee:['Кофе','Какао','Цикорий'],
 wine:['Вино','Вермут'],sparkling:['Игристое вино'],
 clear:['Водка','Джин','Саке','Соджу','Текила'],spirit:['Ликёры','Виски','Ром','Коньяк','Настойки','Бренди','Алкогольные коктейли']
};
export const byCategory=new Map(Object.entries(pictograms).flatMap(([art,cats])=>cats.map(cat=>[cat,art])));
const sources=[
 /^https:\/\/lavka\.yandex\.ru\/good\/[a-z\d._%-]+$/i,
 /^https:\/\/napitki\.ru\/catalog\/items\/[a-z\d._%-]+\/$/i,
 /^https:\/\/www\.ladogaspb\.ru\/catalog\/[a-z]+\/\d+\/$/i,
 /^https:\/\/marketplace\.pepsico\.digital\/api\/product\/[1-9]\d*$/,
 /^https:\/\/vodovoz\.ru\/catalog\/[a-z\d_-]+\/[1-9]\d*\/$/,
 /^https:\/\/vodaexpress\.ru\/catalog\/(?:voda-v-melkoy-tare|napitki_soki_limonady\/limonady)\/[a-z\d_-]+\/[a-z\d_-]+\/$/
];
export const retail=new Map();
for(const [code,cat,name,source] of records){
 const id=gtin(code),art=byCategory.get(cat);
 if(!id||retail.has(id)||!categories.has(cat)||!Object.hasOwn(illustrations,art)||
    name.length>90||catalogueEntry({cat,name}).name!==name||ref({cat,name}).endsWith(':')||
    /[<>]|\[UDTL|https?:|�/i.test(name))throw Error('Check retail label '+code);
 const off='https://world.openfoodfacts.org/product/'+code;
 // The directory may list an EAN under its zero-padded GTIN-14.
 const barcodeList=number=>'https://barcode-list.ru/barcode/RU/barcode-'+number+'/'+encodeURIComponent('Поиск.htm');
 if(source!==off&&source!==barcodeList(code)&&source!==barcodeList(id)&&!sources.some(pattern=>pattern.test(source)))throw Error('Check source '+source);
 retail.set(id,{code,cat,name,source,art})
}
