// Called exclusively by the scheduler. Button links never change match state.
const base='https://nigthunter666-max.github.io/UDTL/index.html?v=0.97.0#';
const notices={
 passed:['Друг обошёл тебя в недельном рейтинге.','Посмотреть рейтинг','race/week'],
 lead:['Ты на первом месте в недельном рейтинге!','Посмотреть рейтинг','race/week'],
 summary:['Итоги прошлой недели готовы. Посмотри свой результат и поделись карточкой.','Мои итоги','week']
};
export function message(item){
 if(!/^[1-9]\d*$/.test(item.chat))throw Error('recipient');
 let copy=Object.hasOwn(notices,item.kind)&&notices[item.kind];
 if(item.kind==='invite'&&/^[\da-f-]{36}$/.test(item.event)&&[1,3,7].includes(item.days)){
  const name=String(item.name||'Друг').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,40);
  const duration={1:'24 часа',3:'3 дня',7:'7 дней'}[item.days];
  copy=[name+' вызывает тебя на дуэль! Кто заработает больше XP за '+duration+'? Приглашение действует сутки.','Ответить на вызов','duels/'+item.event]
 }
 if(!copy)throw Error('event');
 return {chat_id:item.chat,text:'UDTL · '+copy[0],link_preview_options:{is_disabled:true},
  reply_markup:{inline_keyboard:[[{text:copy[1],url:base+copy[2]}]]}}
}
export async function notify(batch,send){
 let failed=0;
 for(const item of batch){
  try{await send(message(item))}catch{failed++}
 }
 return failed
}
