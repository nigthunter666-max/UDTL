// Service storage is private. All identity, visibility and moderation checks
// use the caller's own authenticated catalogue and friendship RPCs.
const key=x=>x.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/gu,'');
const builtin=new Set(['вода','лимонады','газированныенапитки','соки','энергетики','квас','морсы','компоты','спортивныенапитки','чай','кофе','какао','цикорий','молоко','кисломолочныенапитки','растительныенапитки','смузи','молочныекоктейли','безалкогольныекоктейли','алкогольныекоктейли','пиво','безалкогольноепиво','вино','игристоевино','сидр','вермут','медовуха','саке','виски','водка','соджу','ром','джин','текила','коньяк','бренди','ликеры','настойки','газировка','soju']);
const idPattern=/^[1-9][0-9]{8}$/;
const validPhoto=x=>typeof x==='string'&&x.length===36;
const lists=['favorites','wishlist'];
const visible=s=>s.requests.filter(x=>x.status==='approved').map(({name,section})=>({name,section}));
async function update(store,path,initial,change){
 for(let attempt=0;attempt<5;attempt++){
  const state=await store.latest(path)||structuredClone(initial);
  const out=change(state);
  if(!out.write||await store.insert(path,state))return out.value
 }
 return {error:'busy'}
}
const empty={requests:[]};
const maxCupLevel=20;
export async function community(body,{actor,store,catalog,social,authorId}){
 const {op}=body||{};
 if(op==='sync'){
  // Clients identify the local cache, never the destination account.
  if(body.account!==actor)return {error:'account'};
  const {changes=[],views=[]}=body;
  if(!Array.isArray(changes)||changes.length>200||!Array.isArray(views)||views.length>maxCupLevel||
   changes.some(c=>!lists.includes(c?.list)||typeof c.id!=='string'||c.id.length>220||c.id.indexOf(':')<1||
    typeof c.saved!=='boolean'||!Number.isSafeInteger(c.rev)||c.rev<0)||
   views.some(v=>!Number.isInteger(v?.level)||v.level<1||v.level>maxCupLevel||![1,2,3].includes(v.stage)))return {error:'invalid'};
  const [data,registry]=await Promise.all([
   update(store,'personal/'+actor,{items:[],views:{},rev:0},s=>{
    const before=s.rev,items=new Map(s.items.map(x=>[x.list+':'+x.id,x]));
    for(const {list,id,saved,rev} of changes){
     const k=list+':'+id,prev=items.get(k);
     // Keep deletion markers. Importing an old browser uses revision zero.
     if((prev?.rev||0)!==rev||prev?.saved===saved)continue;
     items.set(k,{list,id,saved,rev:++s.rev})
    }
    for(const {level,stage} of views)if(stage>(s.views[level]||0)){s.views[level]=stage;s.rev++}
    if(items.size>10000)return {value:{error:'limit'}};
    if(before!==s.rev)s.items=[...items.values()].sort((a,b)=>b.rev-a.rev);
    return {write:before!==s.rev,value:{items:s.items,views:s.views}}
   }),store.latest('categories')]);
  return {...data,maxCupLevel,categories:visible(registry||empty)}
 }
 if(op==='moderation_count'){
  if((await catalog()).mod!==true)return {error:'forbidden'};
  const registry=await store.latest('categories')||empty;
  return {count:registry.requests.filter(r=>r.status==='pending').length}
 }
 if(['categories','mine','suggest','queue','approve','reject','reopen'].includes(op)){
  const review=['queue','approve','reject','reopen'].includes(op);
  const snapshot=review?await catalog():null;
  if(review&&snapshot.mod!==true)return {error:'forbidden'};
  return update(store,'categories',empty,s=>{
   let decision;
   const fail=error=>({value:{error}});
   if(op==='suggest'){
    const name=typeof body.name==='string'?body.name.trim().replace(/ +/g,' '):'';
    const slug=key(name),section=body.section;
    if(name.length>32||slug.length<2||!/^[а-яёa-z0-9][а-яёa-z0-9 -]*[а-яёa-z0-9]$/iu.test(name)||
       !Number.isInteger(section)||section<0||section>5)return fail('invalid');
    if(builtin.has(slug)||s.requests.some(r=>r.status!=='rejected'&&key(r.name)===slug))return fail('duplicate');
    const now=Date.now();
    if(s.requests.filter(r=>r.by===actor&&now-r.at<86400000).length>=5)return fail('limit');
    s.requests.unshift({id:crypto.randomUUID(),by:actor,name,section,status:'pending',at:now})
   }else if(review&&op!=='queue'){
    const row=s.requests.find(r=>r.id===body.id&&(op==='reopen'?r.status!=='pending':r.status==='pending'));
    if(!row)return fail('changed');
    if(op==='reopen'&&row.status==='approved'&&snapshot.entries20.some(r=>
      r.cat===row.name||r.name?.startsWith('[UDTL2:'+row.name+'] ')))return fail('in_use');
    if(op==='reopen'&&s.requests.some(r=>r!==row&&r.status!=='rejected'&&key(r.name)===key(row.name)))return fail('changed');
    row.status=op==='reopen'?'pending':op==='approve'?'approved':'rejected';
    decision={ticket:row.id,name:row.name,outcome:row.status==='pending'?'reopened':row.status}
   }
   const requests=op==='categories'?[]:s.requests.filter(r=>review?r.status==='pending':r.by===actor)
     .slice(0,100).map(({id,name,section,status,at})=>({id,name,section,status,at}));
   return {write:(review&&op!=='queue')||op==='suggest',value:{categories:visible(s),requests,...(decision?{decision}:{})}}
  })
 }
 if(op==='register'){
  const [people,snapshot]=await Promise.all([social('list'),catalog()]);
  if(!idPattern.test(people.id))return {error:'unknown'};
  const photos=[...new Set(snapshot.entries20.filter(r=>r.author==='self'&&validPhoto(r.image)).map(r=>r.image))].sort();
  return update(store,'contacts',{people:{}},s=>{
   const write=JSON.stringify(s.people[people.id]||[])!==JSON.stringify(photos);
   s.people[people.id]=photos;
   return {write,value:{ok:true}}
  })
 }
 if(op==='author'){
  const photo=body.photo,reply=body.reply??null;
  if(reply!==null&&(!authorId||!Number.isSafeInteger(reply)||reply<1))return {error:'unknown'};
  if(!validPhoto(photo))return {error:'unknown'};
  // Read published ownership directly, even before the author's next contact sync.
  // The offline demo and older fixtures only have a contact index.
  let id;
  if(authorId)id=await authorId(photo,reply);
  else{
   const index=await store.latest('contacts');
   const matches=Object.entries(index?.people||{}).filter(([,photos])=>photos.includes(photo));
   if(matches.length===1)id=matches[0][0]
  }
  if(!idPattern.test(id))return {error:'unknown'};
  const authors=new Set((await catalog()).entries20.filter(r=>r.image===photo).map(r=>r.author));
  if(authors.size!==1||reply===null&&authors.has('self')||authors.has(null)||authors.has(undefined))return {error:'unknown'};
  return social('view',id)
 }
 if(op==='feed'){
  const [list,index]=await Promise.all([social('list'),store.latest('contacts')]);
  if(!Array.isArray(list.items))return {error:'offline'};
  const friends=[];
  for(const p of list.items){
   if(p.status!=='friend'||!idPattern.test(p.id))continue;
   let photos=index?.people[p.id];
   // Members who have not opened this release yet still have a friend profile.
   if(!photos){
    const card=await social('view',p.id);
    if(card.status!=='friend'||card.ticket!==p.ticket)continue;
    photos=card.photos
   }
   friends.push({id:p.id,name:p.name,photos:photos||[]})
  }
  return {friends}
 }
 return {error:'invalid'}
}
