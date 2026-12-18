const base='https://nigthunter666-max.github.io/UDTL/index.html?v=1.0.1#duel-result/';
export function message({chat,kind,event}){
 if(!/^[1-9]\d*$/.test(chat)||!(/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(event))||
    kind!=='finish')throw Error('invalid event');
 return {chat_id:chat,text:'UDTL · Дуэль завершена! Посмотри свой результат.',
  link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:[[{text:'Итоги дуэли',url:base+event}]]}}
}
export async function notify(batch,send){
 let failed=0;
 for(const item of batch){
  if(item?.kind==='tasting')continue;
  try{await send(message(item))}catch{failed++}
 }
 return failed
}
