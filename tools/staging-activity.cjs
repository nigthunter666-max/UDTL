// Each browser gets its own two accounts. No public links, live jobs, tokens or external requests.
module.exports=function activitySession(room,owner,{personalMessage,ownerMessage,missingPage,seededProduct}){
 const {notices,covers,proposals,alerts}=room;
 const log=room.log??=[],issues=room.issues??=[],prefs=room.prefs??=[[],[]],tickets=room.tickets??=new Map();
 const inbox=room.inbox??=[notices,[]],messages=room.messages??=[[],[]],recovery=room.recovery??=new Map();
 const stamp=row=>({...row,id:crypto.randomUUID(),seen:false,created_at:new Date().toISOString()});
 function notice(to,data){
  inbox[+to].unshift(stamp(data));
  if(prefs[+to].includes(data.kind))messages[+to].unshift(personalMessage(data))
 }
 function alert(kind,row){
  alerts.unshift({kind,text:ownerMessage([{kind}]),ticket:row?.id});alerts.length=Math.min(30,alerts.length)
 }
 function audit(data,recipient){
  const entry=stamp(data);log.unshift(entry);
  if(recipient!=null)notice(recipient,data);
  return entry
 }
 function record(row,outcome,reason=null){
  const event=audit({kind:'photo',code:row.code,name:row.name,outcome,reason,ticket:row.id},false);
  if(reason!=='privacy'&&outcome!=='other')recovery.set(event.id,row)
 }
 async function activity(op,data){
  if(op==='track')tickets.set(data.ticket,owner);
  if(op==='audit')audit(data,tickets.get(data.ticket))
 }
 const error={error:'forbidden'};
 async function handle(args,stats){
  const {op}=args;
  for(const [id] of recovery){
   const event=log.find(e=>e.id===id);
   if(!event||Date.parse(event.created_at)+86400000<=Date.now())recovery.delete(id)
  }
  if(op==='missing_photos')return missingPage(args.cursor||0,async codes=>codes.filter(k=>!covers.has(k)&&!proposals.has(k)&&!room.external?.get(k)?.image),args.term);
  if(op==='settings'){
   prefs[+owner]=args.topics.filter(k=>['friend','reaction','comment','category','product','photo','issue'].includes(k));
   return {topics:prefs[+owner]}
  }
  if(op==='feed'||op==='history'){
   if(op==='history'&&!owner)return error;
   if(op==='feed')for(const e of inbox[+owner])if(args.seen?.includes(e.id))e.seen=true;
   const rows=op==='history'?log:inbox[+owner];
   return {items:rows.filter(e=>!args.before||e.created_at<args.before).slice(0,50).map(e=>({...e,undo:recovery.has(e.id)})),
    topics:prefs[+owner],testMessages:messages[+owner].slice(0,10),...stats()}
  }
  if(!owner)return error;
  if(op==='issues')return {count:issues.length,items:issues.map(({by,...data})=>data)};
  if(op==='resolve_issue'){
   const i=issues.findIndex(row=>row.ticket===args.ticket);
   if(i<0)return {error:'changed'};
   const {by,...row}=issues.splice(i,1)[0];
   audit({...row,kind:'issue',outcome:args.outcome},by);
   return {status:'ok'}
  }
  if(op==='undo'){
   const row=recovery.get(args.id),idx=log.findIndex(e=>e.id===args.id),e=log[idx];
   if(!row||!e||proposals.has(row.code)||proposals.size>=5||log.slice(0,idx).some(l=>l.code===row.code)
      ||(e.outcome==='approved'?covers.get(row.code)?.image!==row.image:covers.has(row.code)))return {error:'changed'};
   covers.delete(row.code);recovery.delete(e.id);e.withdrawn=true;
   for(const n of notices)if(n.ticket===row.id)n.withdrawn=true;
   const next={...row,id:crypto.randomUUID()};proposals.set(row.code,next);alert('photo',next);
   audit({kind:'photo',code:row.code,name:row.name,outcome:'reopened'},false);
   return {status:'reopened'}
  }
 }
 async function external(name,args,response){
  const data=response.data;
  if(!data||data.error)return response;
  if(name==='community'){
   if(args.op==='suggest'&&data.requests?.[0]){tickets.set(data.requests[0].id,owner);alert('category')}
   if(data.decision){
    audit({kind:'category',...data.decision},tickets.get(data.decision.ticket));delete data.decision
   }
  }
  if(name==='drink-duplicates'){
   if(data.issue){
    if(issues.some(i=>i.source===data.issue.source&&i.by===owner))return {data:{status:'pending'}};
    issues.push({...data.issue,ticket:crypto.randomUUID(),by:owner,created_at:new Date().toISOString()});
    alert('issue');return {data:{status:'sent'}}
   }
   if(args.op==='report'&&data.status==='sent')alert('duplicate');
   if(['edited','merged','rejected','reopened'].includes(data.status)){
    const state=[...room.reports.entries()].filter(([k])=>k.startsWith('decisions/')).sort().at(-1)?.[1];
    audit({kind:['merge','reject'].includes(args.op)?'duplicate':'card',name:data.title||state?.restore?.name,outcome:data.status,version:data.version})
   }
  }
  return response
 }
 function telegram(){
  return alerts.map(({kind,text,ticket})=>{
   const row=kind==='photo'&&[...proposals.values()].find(e=>e.id===ticket);
   return {kind,text,ticket,...(row?{image:row.image,name:row.name,code:row.code}:{})}
  })
 }
 return {notice,alert,record,activity,audit,handle,external,telegram,count:()=>issues.length}
}
