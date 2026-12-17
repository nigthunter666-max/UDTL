import {categories,catalogueEntry,ref} from '../../supabase/functions/drink-duplicates/reports.mjs';
import {gtin} from '../../supabase/functions/drink-barcode/product.mjs';
import illustrations from '../../supabase/functions/drink-barcode/illustrations.json' with {type:'json'};
import scanOnly from './scan-only.json' with {type:'json'};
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
 /^https:\/\/www\.ladogaspb\.ru\/catalog\/(?:vodka|wine|whiskey|strong|cognac|champagne|liqueurs|other|gin|rum)\/[a-z0-9_-]+\/$/,
 /^https:\/\/marketplace\.pepsico\.digital\/api\/product\/[1-9]\d*$/,
 /^https:\/\/vodovoz\.ru\/catalog\/[a-z\d_-]+\/[1-9]\d*\/$/,
 /^https:\/\/vodaexpress\.ru\/catalog\/(?:voda-v-melkoy-tare|napitki_soki_limonady\/limonady)\/[a-z\d_-]+\/[a-z\d_-]+\/$/
];
export const retail=new Map();
// Older rows describe the Russian selection. Keep the optional selection
// separate from the GS1 prefix, which cannot identify a sales market.
for(const [code,cat,name,source,market='RU'] of records){
 if(!['RU','BY','KZ'].includes(market))throw Error('Check market '+code);
 const id=gtin(code),art=byCategory.get(cat);
 if(!id||retail.has(id)||!categories.has(cat)||!Object.hasOwn(illustrations,art)||
    name.length>90||catalogueEntry({cat,name}).name!==name||ref({cat,name}).endsWith(':')||
    /[<>]|\[UDTL|https?:|�/i.test(name))throw Error('Check retail label '+code);
 const off='https://world.openfoodfacts.org/product/'+code;
 // The directory may list an EAN under its zero-padded GTIN-14.
 const barcodeList=number=>'https://barcode-list.ru/barcode/RU/barcode-'+number+'/'+encodeURIComponent('Поиск.htm');
 const scanned=market==='RU'&&['Вермут','Саке','Соджу'].includes(cat)&&
  source==='https://www.alcoplaza.ru/ajaxall/find_product.php?barcode='+code;
 const cocoa=market==='RU'&&cat==='Какао'&&
  /^https:\/\/korshop\.ru\/catalog\/napitki_chay_kofe_zhenshen\/kakao\/[a-z0-9_]+\/$/.test(source);
 if(!scanned&&!cocoa&&source!==off&&source!==barcodeList(code)&&source!==barcodeList(id)&&!sources.some(pattern=>pattern.test(source)))throw Error('Check source '+source);
 retail.set(id,{code,cat,name,source,art,market})
}

// A pack with one known flavour opens its existing drink only on an exact
// scan. Keep the actual GTIN for photo verification. Never derive a unit
// code by stripping a prefix or recomputing a check digit.
for(const [code,unit,source] of scanOnly){
 const id=gtin(code),item=retail.get(gtin(unit));
 if(!id||retail.has(id)||!item||item.unit||item.code!==unit)throw Error('Check scan alias '+code);
 const directory='https://barcode-list.ru/barcode/RU/barcode-'+code+'/'+encodeURIComponent('Поиск.htm');
 if(source!==directory&&source!=='https://napitki.ru/catalog/sport_i_energetiki/energiticheskie_napitki/brand/lit_energy/')throw Error('Check source '+source);
 retail.set(id,{...item,code,unit,source})
}
