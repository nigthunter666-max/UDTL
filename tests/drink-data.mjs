import assert from 'node:assert/strict';
import {trend,digest,nutrients} from '../workshop/drink.mjs';

const at=Date.UTC(2026,0,1);
const series=trend([{at:at+2000,grade:0},{at:0,grade:0},{at,grade:100},{at:at+2000,grade:80},
 {at:NaN,grade:0},{at:Infinity,grade:80}],r=>r.at,g=>g);
assert.deepEqual(series,[{at,value:100,count:1},{at:at+2000,value:60,count:3}]);
const report=digest([{body:'Манго, манго и немного лайма.',grade:'S'},
 {body:'По сравнению с «Лимон» не такой сладкий',grade:'B'},{body:'  ',grade:'A'}]);
assert.equal(report.total,2);assert.equal(report.high,1);
assert.deepEqual(report.mentions.map(t=>t.n),[1,1,1]);
assert.equal(digest([]).total,0);
const code='9002490100070';
const source={code,nutrition_data_per:'100ml',nutriments:{sugars_100g:0,caffeine_100g:.032,'energy-kcal_100g':46}};
const read=(p={})=>nutrients({status:1,product:{...source,...p}},code);
assert.deepEqual(read().items.map(([,v])=>v),['0 г','32 мг','46 ккал']);
assert.equal(read().unit,'100 мл');
assert.equal(read({code:'0'+code,nutrition_data_per:'100g'}).unit,'100 г');
assert.equal(read({code:'4006381333931'}),null);
assert.equal(read({data_quality_errors_tags:['en:invalid']}),null);
assert.equal(read({nutrition_data_per:'serving'}),null);
assert.equal(read({nutriments:{sugars_100g:null,caffeine_100g:'32','energy-kcal_100g':-1}}),null);
assert.equal(read({nutriments:{sugars_100g:105,caffeine_100g:32,'energy-kcal_100g':Infinity}}),null);
assert.deepEqual(read({nutriments:{sugars_100g:.5,sugars_modifier:'<'}}).items.map(([,v])=>v),['<0,5 г',null,null]);
console.log('PASS dated averages, grouped votes, distinct review topics, GTIN, units, missing and malformed labels');
