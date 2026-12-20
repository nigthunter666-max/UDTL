import {catalogueRequest,productReasons,validLabel} from '../drink-barcode/requests.mjs';
import {catalogueStore} from '../drink-barcode/storage.mjs';
import {categories,catalogueText} from '../drink-duplicates/reports.mjs';

const ticketPattern=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/;
const root='https://nigthunter666-max.github.io/UDTL/#queue/product';
const open={text:'Открыть в UDTL',url:root};
function buttons(id,rev,choose=false){
 const key=(action,text)=>({text,callback_data:'drink-'+action+':'+id+':'+rev});
 const actions=choose?[...Object.entries(productReasons).map(([v,text])=>[key(v,text)]),[key('back','Назад')]]:
   [[key('yes','Одобрить'),key('edit','Исправить')],[key('no','Отклонить'),open]];
 return {inline_keyboard:actions}
}
function caption(row){
 const {cat,name,review,code}=row;
 const title=[name||'Название не указано',cat||'Категория не выбрана'].join(' · ');
 const text='UDTL · Новый напиток\n'+title+'\n'+code+'\n\nОценка '+review.grade+'\n'+review.body;
 return {long:text.length>1000,text:text.length<=1000?text:text.slice(0,945).replace(/[\ud800-\udbff]$/,'')+'…\nПолный текст ниже'}
}
// Like the app, the bot only selects a label. The user's photo and review
// can only come from the matching private object, never Telegram text.
export function productBot(service,store=null){
 async function inbox(actor,action,args){
  const res=await service.rpc('udtl_proposal_inbox',{actor,action,args});
  if(res.error||!res.data)throw Error('product');
  return res.data
 }
 async function load(chat,ticket){
  if(!ticketPattern.test(ticket))return {error:'changed'};
  const data=await inbox(null,'bot',{chat:String(chat),ticket});
  if(data.error)return data;
  if(!data.owner||!/^\d{14}$/.test(data.code))return {error:'changed'};
  store??=catalogueStore(service.storage);
  const row=await store.files.read('pending/'+data.code+'.json');
  if(!row?.review||row.id!==ticket||row.code!==data.code)return {error:'changed'};
  return {...data,row:{...row,...data.label}}
 }
 async function preview(send,chat,ticket){
  const data=await load(chat,ticket);
  if(data.error||data.closed)return false;
  const {row,revision}=data;
  const {text,long}=caption(row);
  const common={chat_id:chat,protect_content:true};
  const reply_markup=buttons(ticket,revision);
  await send('sendPhoto',{...common,photo:row.image,caption:text,...(!long?{reply_markup}:{})});
  if(long)await send('sendMessage',{...common,text:'Полный отзыв\n'+row.review.body});
  if(long)await send('sendMessage',{...common,text:'Решение по коду '+row.code,reply_markup});
  return true
 }
 async function press(q,send){
  const chat=q?.message?.chat;
  if(!q?.id||chat?.type!=='private'||chat.id!==q.from?.id)return;
  const [action,ticket,version,...extra]=String(q.data).slice(6).split(':');
  if(extra.length||!ticketPattern.test(ticket)||!/^\d{1,10}$/.test(version))return;
  const answer=text=>send('answerCallbackQuery',{callback_query_id:q.id,text});
  const data=await load(chat.id,ticket);
  if(data.error)return answer(data.error==='forbidden'?'Только для владельца':'Заявка закрыта');
  const {row,owner,revision}=data;
  const target={chat_id:chat.id,message_id:q.message.message_id};
  if(!data.closed&&revision!==Number(version))return answer('Открой обновлённую заявку');
  if(!data.closed&&['no','back'].includes(action)){
   await answer(action==='no'?'Укажи причину':'Заявка');
   return send('editMessageReplyMarkup',{...target,reply_markup:buttons(ticket,revision,action==='no')})
  }
  if(!data.closed&&(action==='edit'||action==='yes'&&!validLabel(row.name,row.cat))){
   await answer('Укажи название и категорию');
   return send('sendMessage',{chat_id:chat.id,protect_content:true,text:'Ответь на это сообщение в формате «Название | Категория».\nНапример, Манго | Соки\n\n'+[...categories].join(', ')+'\nUDTL #'+ticket+':'+revision,
    reply_markup:{force_reply:true,selective:true,input_field_placeholder:'Название | Категория'}})
  }
  const approve=action==='yes';
  if(!approve&&!Object.hasOwn(productReasons,action))return;
  const result=await catalogueRequest({op:approve?'approve':'reject',code:row.code,id:ticket,revision,
    reason:approve?undefined:action,name:row.name,cat:row.cat},store,
    {isModerator:async()=>true,reviews:()=>{throw Error('unsupported')},inbox:(op,args)=>inbox(owner,op,args)});
  if(result.error)return answer(({stale:'Открой обновлённую заявку',already_rated:'У автора уже есть оценка. Проверь вкус в UDTL.',invalid:'Проверь название и категорию',changed:'Заявка изменилась'})[result.error]||'Проверь заявку в UDTL');
  const text=result.status==='approved'?'Напиток и отзыв опубликованы':'Заявка отклонена';
  await answer(text);
  // A stale inline keyboard cannot take another decision even if editing fails.
  if(action==='privacy'&&q.message.photo){
   try{return await send('deleteMessage',target)}catch{}
  }
  const photo=!!q.message.photo;
  await send(photo?'editMessageCaption':'editMessageText',{...target,[photo?'caption':'text']:'UDTL · '+text,reply_markup:{inline_keyboard:[[open]]}})
 }
 async function reply(m,send){
  const chat=m?.chat,original=m?.reply_to_message;
  if(chat?.type!=='private'||m.from?.id!==chat.id||m.from.is_bot||!original?.from?.is_bot||typeof m.text!=='string')return;
  const [,ticket,number]=original.text?.match(/\nUDTL #([0-9a-f-]{36}):(\d{1,10})$/)||[];
  const revision=Number(number);
  if(!ticketPattern.test(ticket))return;
  const data=await load(chat.id,ticket);
  if(data.error||data.closed)return;
  if(data.revision!==revision)return send('sendMessage',{chat_id:chat.id,text:'Название уже обновлено. Используй последнюю карточку.'});
  const parts=m.text.split('|');
  const name=catalogueText(parts[0]),cat=[...categories].find(c=>c.toLowerCase()===parts[1]?.trim().toLowerCase());
  if(parts.length!==2||name.length>90||!validLabel(name,cat))
   return send('sendMessage',{chat_id:chat.id,text:'Проверь название и категорию. Ответь ещё раз, например «Манго | Соки».\nUDTL #'+ticket+':'+revision,reply_markup:{force_reply:true}});
  const result=await inbox(null,'rename',{chat:String(chat.id),ticket,name,cat,revision});
  if(!result.error)await preview(send,chat.id,ticket)
 }
 return {preview,press,reply}
}
