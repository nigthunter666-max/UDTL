import assert from 'node:assert/strict';
import {coverage} from '../tools/catalogue/coverage.mjs';
import catalogue from '../supabase/functions/drink-barcode/catalogue.json' with {type:'json'};
import {matchCodes,readSelection} from '../tools/catalogue/match.mjs';
import {retail} from '../tools/catalogue/retail.mjs';
const a='4690228017834',box='4690228017841',b='4660214330292',c='4607017055434',missing='4690363226269';
const batch=matchCodes([a,'0'+a,box,b,c,missing]);
assert.throws(()=>matchCodes(['4690363226268']),/Invalid/);
batch.card(JSON.stringify({id:214,gtin:'0'+a,gtin_name:'БиоМакс Чернсл 2.7% 300г БП'}));
batch.card(JSON.stringify({id:266,gtin:'0'+box,gtin_name:'БиоМакс Чернсл 2.7% 300г х15 БП'}));
const shop={url:'https://lavka.yandex.ru/good/napitok-gazirovannyj-aziano-apple-350-millilitre',title:'Aziano Apple',gtin:[b]};
batch.card(JSON.stringify(shop));
batch.card(JSON.stringify({...shop,gtin:[b,missing]}));
batch.card('<link rel="canonical" href="https://napitki.ru/catalog/items/vips/"><h1>VIPS Клубника-лаванда 0,5л*12шт</h1>GTIN: <b>'+c+'</b>');
batch.card(JSON.stringify(['https://barcode-list.ru/barcode/RU/','молоко',[[a,'БиоМакс'],[a,'БиоМакс'],[a,'Другая этикетка']]]));
assert.throws(()=>batch.card(JSON.stringify({...shop,url:'https://example.test/good/foo'})),/Unsupported/);
const rows=await Array.fromAsync(batch.rows());
assert.deepEqual(rows.map(row=>row.candidates.length),[3,1,1,1,0]);
assert.deepEqual(rows.map(row=>row.candidates[0]?.checkPack),[false,true,false,true,undefined]);
assert.match(rows[0].current,/БиоМакс/);
assert.equal(rows[1].current,null);
assert.equal(rows[2].current,'Aziano Apple без сахара');
assert.equal(rows[3].current,'VIPS Клубника-лаванда');
assert.equal(rows[4].current,null);
// The directory lists this EAN-13 in its padded form. Retain the source
// number in the link while matching either scan to the same entry.
const water='4630171620071',id='0'+water;
const padded=matchCodes([water,id]);
padded.card(JSON.stringify(['https://barcode-list.ru/barcode/RU/','вода',[[id,'Жемчужина Крыма']]]));
const links=await Array.fromAsync(padded.rows());
assert.equal(links.length,1);
assert.equal(links[0].code,id);
assert.equal(retail.get(id).code,water);
assert.equal(links[0].candidates[0].url,retail.get(id).source);
assert.match(retail.get(id).source,/\/barcode-04630171620071\//);
console.log('PASS isolated supplier, manufacturer, shop and directory matching, duplicate labels and pack warnings')

const header='GTIN\tЗапросы\n';
assert.deepEqual(readSelection(a+' '+b+'\n'),[{code:a},{code:b}]);
assert.deepEqual(readSelection(header+a+'\t3\n0'+a+'\t4\n'+b+'\t9\r\n'),[
 {code:'0'+b,hits:9},{code:'0'+a,hits:4}
]);
for(const line of [a+'\t-1',b+'\t0',b+'\t3\tuser','4690363226268\t1',b+'\t999999999999999999'])
 assert.throws(()=>readSelection(header+line),/Invalid/);
console.log('PASS ranked scan misses, deduplication and plain code selection')

const empty={upperBounds:[],blocks:[],categories:[]};
const selection=header+a+'\t3\n0'+a+'\t4\n'+missing+'\t9';
const gain=await coverage(selection,empty,catalogue);
assert.deepEqual(gain.total,{codes:2,requests:13});
assert.deepEqual(gain.added,{codes:1,requests:4});
assert.deepEqual(gain.absent,{codes:1,requests:9});
assert.deepEqual((await coverage(selection,catalogue,empty)).lost,gain.added);
assert.deepEqual((await coverage(selection,catalogue,catalogue)).unchanged,gain.added);
assert.deepEqual((await coverage(selection,catalogue,{...catalogue,categories:catalogue.categories.map(k=>k+'!')})).changed,gain.added);
await assert.rejects(coverage(a,catalogue,catalogue),/columns/);
await assert.rejects(coverage(header+a+'\t9007199254740991\n'+missing+'\t1',catalogue,catalogue),/total/);
console.log('PASS coverage of a fixed request sample, regressions and duplicate scans')
