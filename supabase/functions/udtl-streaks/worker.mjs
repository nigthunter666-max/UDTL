const home='https://nigthunter666-max.github.io/UDTL/';
// Separate opt-in queue so a reminder failure cannot block photo moderation.
export const streakText='UDTL · Сохрани серию! Оцени новый напиток до полуночи по Москве.';
export async function remindStreaks(claim,send){
 const batch=await claim();
 let failed=0;
 for(const item of batch.items||[]){
  if(!/^[1-9]\d*$/.test(item.chat)){failed++;continue}
  try{
   await send('sendMessage',{chat_id:item.chat,text:streakText,
    reply_markup:{inline_keyboard:[[{text:'Оценить напиток',url:home+'#scans'}]]}})
  }catch{failed++}
 }
 return failed
}
