import {strict as assert} from 'node:assert';
import {deliverAlerts} from '../supabase/functions/_shared/moderation.mjs';
const items=['photo','category','product','duplicate'].map((kind,id)=>({id,kind,note:'private'}));
let calls=0,acks=0;
const service={async rpc(fn,args){
 assert.equal(fn,'udtl_owner_alert');
 if(args.delivered){
  assert.deepEqual(args.delivered,[0,1,2,3]);acks++;
  return {data:{}}
 }
 return {data:{chat:'123',items:acks?[]:items}}
}};
const transport=async(url,request)=>{
 calls++;
 assert.equal(url,'https://api.telegram.org/bottest/sendMessage');
 assert.equal(request.redirect,'error');
 const {text,chat_id}=JSON.parse(request.body);
 assert.equal(chat_id,'123');
 for(const label of ['Фото напитков','Новые напитки','Заявки на категории','Жалобы на дубли'])assert(text.includes(label+' · 1'));
 assert(!request.body.includes('private'));
 return {ok:true,json:async()=>({ok:true})}
};
const notify=(token='test',send=transport)=>deliverAlerts(service,'photo','submission',token,send);
await notify('');
assert.equal(calls,0);
await assert.rejects(notify('test',async()=>({ok:false})),/telegram/);
await assert.rejects(notify('test',async()=>({ok:true,json:async()=>({ok:false})})),/telegram/);
assert.equal(acks,0);
await notify();await notify();
assert.equal(calls,1);
assert.equal(acks,1);
console.log('PASS private owner summaries, no real sends, retry and delivery acknowledgement');
