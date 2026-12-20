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
