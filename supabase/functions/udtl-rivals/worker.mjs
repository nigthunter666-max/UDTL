// Called exclusively by the scheduler. Only the XP board and weekly summary remain.
const base='https://nigthunter666-max.github.io/UDTL/index.html?v=1.8.0#';
const notices={
 passed:['Друг обошёл тебя в недельном рейтинге.','Посмотреть рейтинг','race/week'],
 lead:['Ты на первом месте в недельном рейтинге!','Посмотреть рейтинг','race/week'],
 summary:['Итоги прошлой недели готовы. Посмотри свой результат и поделись карточкой.','Мои итоги','week']
};
export function message(item){
 if(!/^[1-9]\d*$/.test(item.chat))throw Error('recipient');
 const copy=Object.hasOwn(notices,item.kind)&&notices[item.kind];
 if(!copy)throw Error('event');
 return {chat_id:item.chat,text:'UDTL · '+copy[0],link_preview_options:{is_disabled:true},
  reply_markup:{inline_keyboard:[[{text:copy[1],url:base+copy[2]}]]}}
}
export async function notify(batch,send){
 let failed=0;
 for(const item of batch){
  if(item?.kind==='invite')continue;
  try{await send(message(item))}catch{failed++}
 }
 return failed
}
