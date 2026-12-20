import {labels,reasons,ownerMessage} from '../_shared/moderation.mjs';
export {productBot} from './products.mjs';
const home='https://nigthunter666-max.github.io/UDTL/';
const link=(kind,ticket)=>({text:kind==='feed'?'Мои уведомления':labels[kind]||'Открыть UDTL',
 url:home+'#'+(kind==='feed'?'inbox':'queue/'+kind+(ticket?'/'+ticket:''))});
export function keyboard(ticket,choose=false){
 const button=(text,action)=>({text,callback_data:action+':'+ticket});
 return {inline_keyboard:[...(choose?Object.entries(reasons).map(([id,text])=>[button(text,id)]).concat([[button('Назад','back')]]):
  [[button('Одобрить','approve'),button('Отклонить','reject')]]),[{...link('photo',ticket),text:'Открыть заявку'}]]}
}
export function api(token,transport=fetch){
 if(!token)throw Error('configuration');
 return async(method,body)=>{
  const photo=body.photo;
  let content;
  if(photo){
   content=new FormData();
   for(const [k,v] of Object.entries(body))if(k!=='photo')content.set(k,typeof v==='object'?JSON.stringify(v):String(v));
   content.set('photo',new Blob([Uint8Array.from(atob(photo),ch=>ch.charCodeAt(0))],{type:'image/jpeg'}),'drink.jpg')
  }
  const response=await transport('https://api.telegram.org/bot'+token+'/'+method,{
   method:'POST',headers:photo?{}:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(7000),
   body:photo?content:JSON.stringify(body)
  });
  if(!response.ok||(await response.json()).ok!==true)throw Error('telegram')
 }
}
const personal={comment:'Новый комментарий к отзыву',friend:'Новая заявка в друзья',reaction:'Новая реакция на отзыв',issue:'Жалоба рассмотрена',category:'Предложение категории рассмотрено',product:'Заявка на напиток рассмотрена'};
export function personalMessage(row){
 if(row.kind==='photo')return ({approved:'Фото одобрено · +50 XP',rejected:'Фото отклонено',reopened:'Фото снова на проверке',other:'Выбран другой снимок'})[row.outcome];
 return personal[row.kind]
}
export async function dispatch(rpc,send,lookup,products){
 const failures=[];
 const process=async(personal)=>{
  const data=await rpc(personal?'personal':'owner',{});
  for(const item of data.items||[]){
   try{
    const chat_id=personal?item.chat:data.chat;
    if(!/^\d+$/.test(chat_id))throw Error('chat');
    if(personal){
     await send('sendMessage',{chat_id,text:'UDTL · '+personalMessage(item),reply_markup:{inline_keyboard:[[link('feed')]]}});
     await rpc('ack',{id:item.id})
    }else{
     if(item.kind==='photo'){
      if(item.image){
       // Only the owner RPC supplies a pending photo. A separately
       // deployed catalogue can enrich the caption, never veto the alert.
       if(!/^\d{14}$/.test(item.code))throw Error('code');
       let product;
       try{product=await lookup(item.code)}catch{/* Send the GTIN alone. */}
       const label=product?.name&&product.cat?product.name+'\n'+product.cat+' · ':'Код ';
       await send('sendPhoto',{chat_id,photo:item.image,protect_content:true,
        caption:'UDTL · Новая фотография\n'+label+item.code,
        reply_markup:keyboard(item.ticket)})
      }
     }else if(item.kind!=='product'||!products||!await products.preview(send,chat_id,item.ticket)){
       await send('sendMessage',{chat_id,text:ownerMessage([item]),reply_markup:{inline_keyboard:[[link(item.kind)]]}})
     }
     await rpc('owner_ack',{id:item.id})
    }
   }catch{failures.push(item.id)}
  }
 };
 await Promise.all([process(true),process(false)]);
 return {failed:failures.length}
}
export async function callback(q,rpc,send){
 const chat=q?.message?.chat, parts=String(q?.data||'').split(':'),[action,ticket]=parts;
 const answer=text=>send('answerCallbackQuery',{callback_query_id:q.id,text});
 if(!q?.id||chat?.type!=='private'||chat.id!==q.from?.id||parts.length!==2||
  !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(ticket)||
  !(['reject','back','approve'].includes(action)||Object.hasOwn(reasons,action)))return;
 const args={chat:String(chat.id),ticket};
 const check=await rpc('check',args);
 if(check.error)return answer('Только для владельца');
 const target={chat_id:chat.id,message_id:q.message.message_id};
 if(check.pending&&['reject','back'].includes(action)){
  await answer(action==='reject'?'Выбери причину':'Заявка');
  return send('editMessageReplyMarkup',{...target,reply_markup:keyboard(ticket,action==='reject')})
 }
 const result=check.pending?await rpc('review',{...args,decision:action==='approve'?'approve':'reject',reason:reasons[action]&&action}):{};
 const text=result.status==='approved'?'Фото одобрено':result.status==='rejected'?'Отклонено · '+reasons[action]:'Заявку уже рассмотрели';
 await answer(text);
 if(action==='privacy'&&result.status==='rejected'){
  try{await send('deleteMessage',target);return}catch{/* Older Telegram messages may be outside the deletion window. */}
 }
 await send('editMessageCaption',{...target,caption:'UDTL · '+text,reply_markup:{inline_keyboard:[[link('photo')]]}})
}
