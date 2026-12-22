// An exact search should not decode the full index. Check the real worker
// protocol, including moderated additions, stale responses and cached pages.
import assert from 'node:assert/strict';
import data from '../supabase/functions/drink-barcode/catalogue.json' with {type:'json'};
const posted=[];
let blocks=0,loads=0;
globalThis.self={postMessage:r=>posted.push(r)};
globalThis.fetch=async url=>{
 assert(url.pathname.endsWith('/drink-barcode/catalogue.json'));
 loads++;
 return {json:async()=>({...data,blocks:new Proxy(data.blocks,{get(target,key){
  if(typeof key==='string'&&/^\d+$/.test(key))blocks++;
  return target[key]
 }})})}
};
await import('../scanner/catalogue.mjs');
const send=(id,query,params={})=>self.onmessage({data:{id,query,...params}});
const additions=[{code:'04006381333931',name:'Тестовая вода',cat:'Вода'}];
await send(1,'5060639123582',{additions});
assert.equal(blocks,1);
assert.equal(posted[0].items[0].name,'Monster Energy Pipeline Punch');
assert.equal(posted[0].items[0].ml,500);
await send(10,'5060639123582');
assert.equal(blocks,1,'an immediate repeat uses the cached page');
assert.equal(posted.pop().id,10);
await send(2,'4006381333931');
assert.equal(posted.at(-1).items[0].name,'Тестовая вода');
await send(3,'5060639123582',{cat:'Кофе'});
assert.equal(posted.at(-1).total,0);
await Promise.all([send(4,'монстр'),send(5,'тестовая вода')]);
assert.equal(posted.length,4);
assert.equal(posted.at(-1).id,5);
assert.equal(posted.at(-1).items[0].name,'Тестовая вода');
await send(6,'5060639123582',{additions:[]});
assert.deepEqual(posted.at(-1).items,posted[0].items);
const decoded=blocks;
await send(7,'5060639123582');
assert.equal(posted.at(-1).id,7);
assert.equal(blocks,decoded);
await send(8,'5060639123582',{additions:[{code:'05060639123582',cat:'Соки',name:'Тестовая замена'}]});
assert.equal(posted.at(-1).items[0].name,'Тестовая замена');
await send(9,'5060639123582',{additions:[]});
assert.equal(posted.at(-1).items[0].name,'Monster Energy Pipeline Punch');
assert.equal(loads,1);
console.log('PASS cold exact GTIN reads one range, filters, additions, latest request and warm parity');
let next=30;
async function lookup(query,filters={}){
 await send(next++,query,filters);
 const response=posted.at(-1);
 assert(!response.error);
 return response
}
for(const [code,country,ml] of [
 ['54490451','Грузия',330],['54490703','Египет',330],['4860001880010','Грузия',500],
 ['4602441005093','Россия',2000],['5060608742196','Россия',449],['5060896621968','Ирландия',500],
 ['4062139017911','Великобритания',330]
]){
 const local=country==='Россия',origin=local?'local':'import';
 const item=(await lookup(code,{ru:true,origin})).items[0];
 assert.deepEqual([item?.code,item?.country,item?.ml],[code,country,ml]);
 assert.equal((await lookup(code,{ru:true,origin:local?'import':'local'})).total,0);
 assert.equal((await lookup(code)).total,1)
}
const unknown='4607042438776';
const juice=(await lookup(unknown,{photo:true})).items[0];
assert.deepEqual([juice.front,juice.name,juice.display],[unknown,'Добрый Апельсининовый нектар','Добрый Апельсиновый нектар']);
assert((await lookup('добрый апельсиновый нектар',{photo:true})).items.some(x=>x.code===unknown));
for(const origin of ['local','import'])assert.equal((await lookup(unknown,{origin})).total,0);
const local=await lookup('',{origin:'local'}),imported=await lookup('',{origin:'import'});
assert.deepEqual([local.total,imported.total],[245,122]);
for(const offset of [0,20,40]){
 const page=await lookup('',{origin:'import',photo:true,offset});
 assert.equal(page.total,46);
 assert(page.items.every(i=>i.front===i.code&&i.country&&i.country!=='Россия'))
}
assert.equal((await lookup('',{photo:true})).total,1521);
for(const [code,country,ml] of [['5449000344724','Великобритания',330],['8850228000106','Таиланд',150],
 ['8850228003022','Таиланд',145],['8850228003046','Таиланд',145],['8855790000028','Таиланд',250]]){
 const item=(await lookup(code,{origin:'import'})).items[0];
 assert.deepEqual([item?.country,item?.ml],[country,ml],code)
}
assert.equal((await lookup('',{edition:'limited'})).total,8);
const archive=await lookup('',{edition:'discontinued'});
assert.deepEqual(archive.items.map(i=>i.code),['0070847014102']);
assert.equal((await lookup('Ghost Energy Raspberry Cream')).references.length,1);
assert.deepEqual((await lookup('Ghost Energy Raspberry Cream',{photo:true})).references,[]);
const replaced=await lookup('54490703',{additions:[{code:'00000054490703',name:'Тестовая замена',cat:'Соки'}]});
assert.deepEqual(replaced.items,[{code:'54490703',name:'Тестовая замена',cat:'Соки'}]);
for(const filters of [{origin:'import'},{photo:true}])assert.equal((await lookup('54490703',filters)).total,0);
assert.equal((await lookup('54490703',{additions:[]})).items[0].country,'Египет');
console.log('PASS country, market, edition, front, pagination, volume and exact replacement');
