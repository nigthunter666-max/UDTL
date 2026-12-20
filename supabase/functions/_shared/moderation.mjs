export const labels={photo:'Фото напитков',product:'Новые напитки',category:'Заявки на категории',duplicate:'Жалобы на дубли',issue:'Ошибки в карточках'};
export const reasons={wrong:'Другой напиток или вкус',blur:'Размыто или темно',crop:'Не видна этикетка',privacy:'Лица или личные данные',other:'Не подходит для каталога'};
export function ownerMessage(items){
 const lines=Object.entries(labels).flatMap(([kind,label])=>{
  const count=items.filter(item=>item.kind===kind).length;
  return count?[label+' · '+count]:[]
 });
 return ['UDTL · '+(items.length===1?'Новая заявка':'Новые заявки'),...lines,'Профиль → Модерация'].join('\n')
}
export async function hub(service,actor,action,args={}){
 const {data,error}=await service.rpc('udtl_hub94',{actor,action,args});
 if(error||!data)throw Error('hub');
 return data
}
/**
 * @param {string | null} [topic]
 * @param {string | null} [ticket]
 */
export async function notifyOwner(service,topic=null,ticket=null){
 // Photo and issue submissions already enqueue transactionally. The scheduled job handles retries.
 if(!topic)return;
 const {error}=await service.rpc('udtl_bot94',{action:'enqueue',args:{topic,ticket}});
 if(error)throw Error('enqueue')
}
export function activityAction(input){
 const {op}=input;
 if(op==='feed'||op==='history'){
  const {seen=[],before}=input;
  if(!Array.isArray(seen)||seen.length>50||seen.some(v=>!isUUID(v))||
   (before&&(!Number.isFinite(Date.parse(before))||typeof before!=='string')))return;
  return {seen,...(before?{before}:{})}
 }
 if(op==='settings'&&Array.isArray(input.topics)&&input.topics.length<=7)return {topics:input.topics};
 if(op==='issues')return {};
 if(op==='undo'&&isUUID(input.id))return {id:input.id};
 if(op==='resolve_issue'&&isUUID(input.ticket)&&['fixed','dismissed'].includes(input.outcome))
  return {kind:'issue',ticket:input.ticket,outcome:input.outcome};
}
const isUUID=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
