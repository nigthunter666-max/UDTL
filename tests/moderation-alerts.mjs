import {strict as assert} from 'node:assert';
import {api,callback,dispatch,keyboard} from '../supabase/functions/udtl-notifications/worker.mjs';
import {reasons,activityAction} from '../supabase/functions/_shared/moderation.mjs';
const ticket='ac9f024a-7521-4812-afe4-01c9c624e409';
const owner=['photo','category','product','duplicate','issue'].map((kind,id)=>({id,kind,ticket,code:'04680232932629',image:'/9j/',note:'private'}));
const member=[{kind:'comment',id:10,chat:'88',note:'private'}];
const ack=new Set(),requests=[];
const rpc=async(action,args)=>{
 if(action==='owner')return {chat:'77',items:owner.filter(x=>!ack.has(x.id))};
 if(action==='personal')return {items:member.filter(x=>!ack.has(x.id))};
 assert.equal(action,args.id<10?'owner_ack':'ack');
 ack.add(args.id)
};
const lookup=async()=>({name:'Лайм',cat:'Напитки',art:'can'});
assert.throws(()=>api(''),/configuration/);
const send=api('test',async(url,request)=>{
 assert.equal(request.redirect,'error');
 const form=request.body instanceof FormData;
 assert.equal(url,'https://api.telegram.org/bottest/'+(form?'sendPhoto':'sendMessage'));
 const body=form?Object.fromEntries(request.body):JSON.parse(request.body);
 assert(!JSON.stringify(body).includes('private'));
 if(form){
  assert.equal(body.chat_id,'77');assert.equal(body.protect_content,'true');
  assert.equal(body.photo.size,3);assert.deepEqual(JSON.parse(body.reply_markup),keyboard(ticket))
 }else{
  const path=body.reply_markup.inline_keyboard[0][0].url;
  assert(path.endsWith(body.chat_id==='88'?'#inbox':'#queue/'+owner.find(o=>path.endsWith(o.kind))?.kind))
 }
 requests.push(body);
 return {ok:true,json:async()=>({ok:true})}
});
assert.equal((await dispatch(rpc,api('test',async()=>({ok:false})),lookup)).failed,6);
assert.equal((await dispatch(rpc,api('test',async()=>({ok:true,json:async()=>({ok:false})})),lookup)).failed,6);
assert.equal(ack.size,0);
assert.deepEqual(await dispatch(rpc,send,lookup),{failed:0});
assert.equal(ack.size,6);
await dispatch(rpc,send,lookup);assert.equal(requests.length,6);
// The scanner can accept a new cover before the Telegram worker receives
// the same snapshot. The server-side owner queue is authoritative.
const queued={...owner[0],code:'04600682054016'};
for(const find of [
 async()=>({name:'Flash Up Zero Mode Peach Bilberry',cat:'Энергетики',off:'4600682054016'}),
 async()=>null,
 async()=>{throw Error('catalogue unavailable')}
]){
 const events=[];
 const claim=async(op,args)=>{
  if(op==='personal')return {};
  if(op==='owner')return {chat:'77',items:events.includes('ack')?[]:[queued]};
  assert.equal(op,'owner_ack');assert.equal(args.id,queued.id);events.push('ack')
 };
 const deliver=async(method,body)=>{
  assert.equal(method,'sendPhoto');assert.equal(body.chat_id,'77');
  assert.equal(body.photo,queued.image);assert.equal(body.protect_content,true);
  assert.deepEqual(body.reply_markup,keyboard(ticket));
  assert(body.caption.includes(queued.code));assert(!body.caption.includes('private'));
  events.push('photo')
 };
 assert.deepEqual(await dispatch(claim,deliver,find),{failed:0});
 await dispatch(claim,deliver,find);
 assert.deepEqual(events,['photo','ack'])
}
const closed=[];
await dispatch(async op=>{
 if(op==='owner')return {chat:'77',items:[{...queued,image:null,code:null}]};
 if(op==='owner_ack')closed.push('closed');
 return {}
},async()=>closed.push('unexpected photo'),lookup);
assert.deepEqual(closed,['closed']);
console.log('PASS photo notifications survive older, missing and unreadable catalogue entries and omit closed requests');
for(const [button] of keyboard(ticket,true).inline_keyboard.slice(0,-1)){
 assert(Buffer.byteLength(button.callback_data)<=64)
}
const events=[],answers=[];
let pending=true;
const processCallback=async(op,args)=>{
 events.push(op);
 if(args.chat!=='77')return {error:'forbidden'};
 assert.equal(args.ticket,ticket);
 if(op==='review'){
  pending=false;
  if(args.decision==='reject'){assert(['wrong','privacy'].includes(args.reason));return {status:'rejected'}}
  assert.equal(args.decision,'approve');assert(!args.reason);return {status:'approved'}
 }
 assert.equal(op,'check');return {pending}
};
const invoke=(action,chat=77,from=chat,type='private')=>callback({id:'cb',from:{id:from},
 message:{chat:{type,id:chat},message_id:33},data:action+':'+ticket},processCallback,async(method,body)=>answers.push({method,...body}));
await invoke('approve',77,88);await invoke('approve',77,77,'group');await invoke('unknown');assert(!events.length);
await invoke('approve',88);assert.equal(answers.at(-1).text,'Только для владельца');
await invoke('reject');assert.deepEqual(answers.at(-1).reply_markup,keyboard(ticket,true));
await invoke('back');assert.deepEqual(answers.at(-1).reply_markup,keyboard(ticket));
assert(!events.includes('review'));
await invoke('wrong');assert(answers.at(-1).caption.includes(reasons.wrong));
await invoke('approve');assert.equal(events.filter(x=>x==='review').length,1);
pending=true;await invoke('approve');assert.match(answers.at(-1).caption,/одобрено/);
pending=true;await invoke('privacy');assert.equal(answers.at(-1).method,'deleteMessage');
assert.equal(activityAction({op:'feed',seen:['spoof']}),undefined);
assert.equal(activityAction({op:'undo',id:'invalid'}),undefined);
console.log('PASS mock Telegram transport, private callbacks, buttons, owner identity, deduplication, retries and opt-in');
