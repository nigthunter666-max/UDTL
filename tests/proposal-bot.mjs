// Isolated webhook, Storage and OFF. No client chooses a published photo or account.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {productBot,dispatch} from '../supabase/functions/udtl-notifications/worker.mjs';
import {catalogueRequest} from '../supabase/functions/drink-barcode/requests.mjs';
import {resolveCode,missingPage} from '../supabase/functions/drink-barcode/registry.mjs';
const jpeg=readFileSync('tests/fixtures/catalogue/4600494223013.jpg');
const chat={id:5347,type:'private'};
const messages=[],send=async(method,body)=>{messages.push({method,...body})};
for(const approve of [true,false]){
 const entries=new Map();
 const store={read:async key=>entries.get(key),insert:async(key,value)=>{
  if(!entries.has(key))entries.set(key,value);
  return entries.get(key)
 },remove:async key=>entries.delete(key)};
 store.files=store;
 const body=approve?'С кислинкой':'Я'.repeat(1200);
 const code='04690363226269',owner='test-owner';
 const state={owner,code,revision:0};
 let decision,ticket;
 const service={async rpc(fn,{actor,action,args}){
  assert.equal(fn,'udtl_proposal_inbox');
  assert.equal(args.ticket,ticket);
  if(action==='decide'){
   assert.equal(actor,owner);
   assert.equal(args.revision,state.revision);
   assert(!decision);
   decision=args;
   return {data:{status:approve?'approved':'rejected',name:args.name,cat:args.cat}}
  }
  assert.equal(actor,null);
  if(args.chat!==String(chat.id))return {data:{error:'forbidden'}};
  if(action==='rename'){
   state.label={name:args.name,cat:args.cat};state.revision++
  }else assert.equal(action,'bot');
  return {data:{...state}}
 }};
 const products=productBot(service,store);
 const result=await catalogueRequest({op:'suggest_review',code,grade:'A',body,consent:true,image:jpeg.toString('base64'),
  name:'Апельсин',cat:'Соки'},store,{actor:'test-user',reviews:true,activity:async(_,args)=>{ticket=args.ticket}});
 assert.equal(result.status,'sent');
 const log=[];
 const rpc=async op=>{log.push(op);return op==='owner'?{chat:String(chat.id),items:[{kind:'product',ticket,id:1}]}:{}};
 assert.deepEqual(await dispatch(rpc,send,null,products),{failed:0});
 assert(log.includes('owner_ack'));
 const preview=messages.findLast(m=>m.method==='sendPhoto');
 assert(preview.protect_content&&preview.photo&&preview.caption.includes('Оценка A'));
 assert(preview.caption.length<1024);
 if(!approve)assert(messages.some(m=>m.text?.includes(body)));
 const pick=action=>messages.at(-1).reply_markup.inline_keyboard.flat().find(b=>b.callback_data?.startsWith('drink-'+action+':')).callback_data;
 const press=(data,who=chat)=>products.press({data,id:'callback',from:{id:who.id},message:{chat:who,photo:[{}],message_id:4}},send);
 const initial=pick('yes'),edit=pick('edit'),no=pick('no');
 assert(initial.length<65);
 await press(initial,{type:'private',id:6000});assert(!decision);
 await press(initial,{...chat,type:'group'});assert(!decision);
 if(approve){
  await press(edit);
  const prompt=messages.at(-1);
  assert(prompt.reply_markup.force_reply);
  await products.reply({chat,from:{id:chat.id},text:'Яблоко | Соки',reply_to_message:{from:{is_bot:true},text:prompt.text}},send);
  assert(messages.at(-1).caption.includes('Яблоко'));
  const current=pick('yes');
  await press(initial);assert(!decision);
  await press(current);
  assert.equal(decision.name,'Яблоко');
  assert.equal(decision.grade,'A');assert.equal(decision.body,body);
  assert.equal(decision.image,preview.photo);
  assert.equal(entries.get('codes/'+code+'.json').name,'Яблоко');
  await press(current);
  assert.equal(messages.at(-1).text,'Заявка закрыта')
 }else{
  await press(no);
  await press(pick('text'));
  assert.equal(decision.reason,'text');
  assert.equal(decision.draft.body,body);
  assert.equal(decision.draft.image,preview.photo);
  assert(!entries.has('codes/'+code+'.json'))
 }
 assert(!entries.has('pending/'+code+'.json'))
}
console.log('PASS private owner approval, stale Telegram buttons, edit, decline, long review and replay');

const {items:[{code}]}=await missingPage(0,async codes=>codes);
assert.equal((await catalogueRequest({op:'suggest_review',code,grade:'B',body:'Отзыв',consent:true},
 {read:async()=>null},{reviews:true,activity:true})).status,'exists');
const originalFetch=globalThis.fetch;
try{
 let written,wrong=false;
 const url='https://images.openfoodfacts.org/images/products/460/049/422/3013/front_ru.7.400.jpg';
 globalThis.fetch=async target=>{
  if(target===url)return new Response(jpeg,{headers:{'Content-Type':'image/jpeg'}});
  assert(target.startsWith('https://world.openfoodfacts.org/api/v2/product/'));
  return Response.json({status:1,product:{code:wrong?'4006381333931':code,product_name:'Лимонад',
   categories_tags:['en:lemonades'],image_front_url:url}})
 };
 const ctx={isModerator:async()=>true,validatePhoto:x=>x.startsWith('/9j/'),
  inbox:async(action,args)=>{
   if(action==='skipped')return {items:{}};
   assert.equal(action,'off');written=args;return {status:'published'}
  }};
 const query={op:'find_covers',codes:[code]};
 assert.equal((await resolveCode(query,{}, {...ctx,isModerator:async()=>false})).error,'forbidden');
 const [candidate]=(await resolveCode(query,{},ctx)).items;
 assert(candidate?.image&&candidate.digest.length===64);
 const decision={op:'decide_cover_source',code,image:'untrusted',digest:candidate.digest,decision:'publish'};
 assert.equal((await resolveCode({...decision,digest:'0'.repeat(64)},{},ctx)).error,'changed');
 assert(!written);
 assert.equal((await resolveCode(decision,{},ctx)).status,'published');
 assert.equal(written.image,candidate.image);
 wrong=true;
 assert.equal((await resolveCode(query,{},ctx)).items.length,0);
 console.log('PASS exact barcode, owner-only cover preview, revalidation and digest binding')
}finally{globalThis.fetch=originalFetch}
