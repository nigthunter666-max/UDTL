const base='https://nigthunter666-max.github.io/UDTL/index.html?v=0.99.0#';
export function message({chat,kind,event}){
 if(!/^[1-9]\d*$/.test(chat)||!(/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(event))||
    !['tasting','finish'].includes(kind))throw Error('invalid event');
 const invite=kind==='tasting';
 return {chat_id:chat,text:invite?'UDTL · Друг приглашает тебя на совместную дегустацию.':'UDTL · Дуэль завершена! Посмотри свой результат.',
  link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:[[{text:invite?'Открыть дегустацию':'Итоги дуэли',
  url:base+(invite?'tasting/':'duel-result/')+event}]]}}
}
export async function notify(batch,send){
 let failed=0;
 for(const item of batch){
  try{await send(message(item))}catch{failed++}
 }
 return failed
}
