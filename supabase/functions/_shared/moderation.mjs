// Never use client-supplied recipients, links, messages or bot credentials.
const labels={photo:'Фото напитков',product:'Новые напитки',category:'Заявки на категории',duplicate:'Жалобы на дубли'};
export function ownerMessage(items){
 const lines=Object.entries(labels).flatMap(([kind,label])=>{
  const count=items.filter(item=>item.kind===kind).length;
  return count?[label+' · '+count]:[]
 });
 return ['UDTL · '+(items.length===1?'Новая заявка':'Новые заявки'),...lines,'Профиль → Модерация'].join('\n')
}

export async function deliverAlerts(service,topic,eventId,token,transport=fetch){
 const rpc=(delivered=null)=>service.rpc('udtl_owner_alert',{topic,event_id:eventId,delivered});
 const {data,error}=await rpc();
 if(error)throw Error('queue');
 if(!data?.items?.length||!token||!/^\d+$/.test(data.chat))return;
 const response=await transport('https://api.telegram.org/bot'+token+'/sendMessage',{
  method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(6000),
  body:JSON.stringify({chat_id:data.chat,text:ownerMessage(data.items),
   reply_markup:{inline_keyboard:[[{text:'Открыть UDTL',url:'https://nigthunter666-max.github.io/UDTL/'}]]}})
 });
 if(!response.ok||(await response.json()).ok!==true)throw Error('telegram');
 const ack=await rpc(data.items.map(item=>item.id));
 if(ack.error)throw Error('ack')
}

// Failed deliveries remain queued. Drain on new submissions and owner visits.
export function notifyOwner(service,kind=null,id=null){
 const task=deliverAlerts(service,kind,id,Deno.env.get('TELEGRAM_BOT_TOKEN'))
  .catch(()=>console.warn('UDTL moderation notification deferred'));
 if(typeof EdgeRuntime!=='undefined')EdgeRuntime.waitUntil(task);
 else return task
}
