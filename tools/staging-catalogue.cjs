// Session-local queue and catalogue. Never call external services from staging.
const fs=require('node:fs');
const path=require('node:path');
const revision=image=>require('node:crypto').createHash('sha256').update(Buffer.from(image,'base64')).digest('hex');
module.exports=async function stageCatalogue({photoOutage=()=>false}={}){
 const {gtin}=await import('../supabase/functions/drink-barcode/product.mjs');
 const {catalogueEntry,ref}=await import('../supabase/functions/drink-duplicates/reports.mjs');
 const {seededProduct,missingPage,catalogueStats,archiveJPEG}=await import('../supabase/functions/drink-barcode/seed.mjs');
 const {resolveCode,trackMisses}=await import('../supabase/functions/drink-barcode/registry.mjs');
 const {encodePhoto}=await import('../supabase/functions/drink-barcode/photos.mjs');
 const samples=new Map();
 for(const [code] of require('./catalogue/reviewed.json')){
  const bytes=fs.readFileSync(path.join(__dirname,'../tests/fixtures/catalogue',code+'.jpg'));
  samples.set(gtin(code),await encodePhoto(archiveJPEG(code,bytes)))
 }
 const {personalMessage}=await import('../supabase/functions/udtl-notifications/worker.mjs');
 const {ownerMessage}=await import('../supabase/functions/_shared/moderation.mjs');
 function session(client,room,owner){
  const {covers,proposals,catalog,notices}=room;
  const hub=require('./staging-activity.cjs')(room,owner,{personalMessage,ownerMessage,missingPage,seededProduct});
  const {alert,record}=hub;
  const tracks=room.productTracks??=new Map(),external=room.external??=new Map();
  async function activity(op,data){
   if(op==='track'&&data.kind==='product')tracks.set(data.ticket,{...data,owner});
   return hub.activity(op,data)
  }
  const start=Date.now();
  let remind=room.activityDemo&&owner;
  const preferences={};
  let pin=room.medallist?50:0,prism=!!room.medallist;
  const awards=new Map([[1,25],[5,50],[10,100],[25,250],[50,500]]);
  function stats(){
   const photoCount=(room.medallist?50:0)+[...covers.values()].filter(row=>row.owner===owner).length;
   const medalXP=[...awards].reduce((sum,[goal,xp])=>sum+(photoCount>=goal?xp:0),0);
   const times=[...covers.values()].filter(r=>r.owner===owner).map(r=>r.at).sort((a,b)=>a-b);
   const photoDates=Object.fromEntries([...awards.keys()].filter(n=>n<=photoCount)
    .map(n=>[n,room.medallist?start-(51-n)*86400000:times[n-1]]));
   return {freezeFrom:Math.floor((start+10800000)/86400000)-45,coverOwner:owner,photoDates,photoCount,medalXP,photoPin:photoCount>=pin?pin:0,photoPrism:prism&&photoCount>=50,xpBonus:photoCount*50+medalXP}
  }
  const rpc=client.rpc;
  client.rpc=async(name,args)=>{
   if(name==='udtl_records98'){
    const demo=room.activityDemo&&owner;
    return {data:{photos:stats().photoCount,bestXP:demo?445:0,bestRun:demo?8:0,bestCount:demo?6:0,
     bestDate:demo?new Date(start-86400000).toISOString().slice(0,10):null,weeks:+demo,months:+demo,
     won:+demo,lost:0,drawn:0}}
   }
   if(name==='udtl_streak96'){
    if(typeof args.remind==='boolean')remind=args.remind;
    return {data:{enabled:remind}}
   }
   if(name==='udtl_preferences97'){
    if(args.kind==='invite')return {data:{error:'invalid'}};
    if(args.kind)preferences[args.kind]=args.enabled;
    return {data:{flags:preferences}}
   }
   if(name==='udtl_duels97')return {data:{error:'closed'}};
   if(name==='udtl_competitions97'||name==='udtl_competitions96'){
    const today=Math.floor((Date.now()+10800000)/86400000),monday=today-(today+3)%7;
    const iso=d=>new Date(d*86400000).toISOString().slice(0,10);
    const demo=room.activityDemo,day=today-monday;
    const bars=Array.from({length:7},(_,i)=>demo&&i<day?[60,60,180,0,90,90][5-(day-i)]||0:0);
    const week=bars.reduce((a,b)=>a+b,0),days=bars.filter(Boolean).length;
    const people=[{name:'Ты',me:true,day:0,week}];
    if(demo)people.push({name:'Мира',day:60,week:day?360:60},{name:'Алиса',day:95,week:day?170:95});
    for(const p of people)for(const k of ['day','week'])p[k+'Rank']=1+people.filter(q=>q[k]>p[k]).length;
    const last=demo?{start:iso(monday-7),rank:1,members:3,days:5,drinks:11,reviews:7,photos:2,xp:835,bars:[100,165,0,270,120,0,180]}:null;
    const monthStart=new Date(today*86400000);monthStart.setUTCDate(1);
    const first=+monthStart/86400000;
    const monthly=(d,end)=>{
     const bars=Array.from({length:end-d+1},(_,i)=>demo?[120,140,0,295,75,0,80,30,220,170,135,0,445][i%13]:0);
     return {start:iso(d),bars,xp:bars.reduce((a,b)=>a+b,0),rank:1,members:demo?3:0,favorite:demo?'Чай':null,
      days:bars.filter(Boolean).length,drinks:demo?23:0,reviews:demo?13:0,photos:demo?3:0}
    };
    const month=monthly(first,today);monthStart.setUTCMonth(monthStart.getUTCMonth()-1);
    const previousMonth=demo?monthly(+monthStart/86400000,first-1):null;
    people.forEach((p,i)=>{p.month=month.xp-i*30;p.monthRank=i+1;p.monthShift=[1,-1,0][i];p.weekShift=[1,-1,0][i];p.dayShift=[0,-1,1][i]});
    return {data:{date:iso(today),people,month,previousMonth,monthWins:demo?[previousMonth.start]:[],wins:last?[last.start]:[],last,summary:{
     start:iso(monday),rank:people[0].weekRank,members:people.filter(p=>p.week).length,days,drinks:days,reviews:days,photos:0,xp:week,bars
    }}}
   }
   if(name==='udtl_photo_medals'){
    const {op,args:{target,goal,enabled}={}}=args;
    if(op==='friend'){
     const list=await rpc('udtl_social35',{op:'list'});
     if(!list.data?.items?.some(p=>p.id===target&&p.status==='friend'))return {data:{error:'forbidden'}};
     if(!room.medallist)return {data:{photoCount:0,photoPin:0,photoPrism:false}};
     const full=target==='531208644';
     return {data:{photoCount:full?50:12,photoPin:full?50:10,photoPrism:full}}
    }
    const {photoCount}=stats();
    if(op==='pin'&&(goal===0||awards.has(goal))){
     if(goal>photoCount)return {data:{error:'locked'}};
     pin=goal
    }else if(op==='prism'&&typeof enabled==='boolean'){
     if(enabled&&photoCount<50)return {data:{error:'locked'}};
     prism=enabled
    }else if(op!=='get')return {data:{error:'invalid'}};
    return {data:stats()}
   }
   if(name==='udtl_read_cover'){
    const image=covers.get(args.gtin)?.image||null;
    if(!image&&external.get(args.gtin)?.image)return {data:{image:external.get(args.gtin).image,source:'off'}};
    return {data:{image,pending:!owner&&proposals.has(args.gtin),revision:owner&&image?revision(image):undefined}}
   }
   const response=await rpc(name,args);
   if(!response.error&&name==='udtl_discuss26'&&(args.op==='add'||args.op==='vote'&&args.val!=='clear'))
    hub.notice(!owner,{kind:args.op==='add'?'comment':'reaction'});
   if(!response.error&&name==='udtl_social35'&&args.op==='request')hub.notice(!owner,{kind:'friend'});
   if(response.data?.entries20)Object.assign(response.data,{mod:owner},stats());
   return response
  };
  const mem=catalog;
  const files={
   read:async p=>mem.get(p)||null,
   async insert(p,v){if(!mem.has(p))mem.set(p,v);return mem.get(p)},
   remove:async p=>mem.delete(p),
   pending:async()=>[...mem.keys()].filter(k=>k.startsWith('pending/')).map(k=>k.slice(8))
  };
  const store={...files,files};
  const unknown=new Map();
  // Same service contract as the private aggregate, isolated per test session.
  const misses=trackMisses(async(op,{code,reason,page,revision,found,absent})=>{
   const now=new Date().toISOString();
   if(op==='report'){
    const old=unknown.get(code);
    if(old?.minute!==now.slice(0,16))unknown.set(code,{code,reason,revision,
      hits:(old?.hits||0)+1,day:now.slice(0,10),minute:now.slice(0,16)})
   }
   if(op==='resolved')unknown.delete(code);
   if(op==='next')return [...unknown.values()].filter(row=>row.revision!==revision).map(row=>row.code).sort().slice(0,32);
   if(op==='finish'){
    for(const id of found)unknown.delete(id);
    for(const id of absent)if(unknown.has(id))unknown.get(id).revision=revision
   }
   if(op==='list')return [...unknown.values()].sort((a,b)=>b.hits-a.hits||b.minute.localeCompare(a.minute)||a.code.localeCompare(b.code)).slice(page*20,page*20+21)
  });
  const additions=room.additions??=new Map(),decisions=room.reviewDecisions??=new Map();
  async function reviews(action,args){
   if(action==='catalogue')return {items:[...additions.values()].map(({udtl:code,name,cat})=>({code,name,cat}))};
   const {ticket,code,sha,cat,name,grade,body,image}=args;
   if(action==='lookup')return additions.get(code)||{};
   if(!owner)return {error:'forbidden'};
   if(decisions.has(ticket))return decisions.get(ticket);
   if(!room.tickets.has(ticket))return {error:'changed'};
   const status=action==='approve'?'approved':'rejected';
   if(action==='approve'){
    const submittedBy=room.tickets.get(ticket),track=tracks.get(ticket);
    if(track?.code!==code||track.sha!==sha||track.owner!==submittedBy)return {error:'changed'};
    const author=room.reviewPeers.get(submittedBy?'owner':'participant');
    if(!author.save({code,cat,name,grade,body,image}))return {error:'already_rated'};
    additions.set(code,{udtl:code,cat,name,sha});
    if(!covers.has(code)&&![...covers.values()].some(p=>(p.productDigest||revision(p.image))===sha))
     covers.set(code,{productDigest:sha,at:Date.now(),owner:submittedBy})
   }
   const reason=args.reason;
   decisions.set(ticket,{status,name,cat,reason,draft:args.draft});
   await activity('audit',{kind:'product',ticket,code,name:name||code,outcome:status,reason,review:true});
   return decisions.get(ticket)
  }
  const notify=id=>{
   if(!room.alerts.some(row=>row.kind==='product'&&row.ticket===id))alert('product',{id})
  };
  async function inbox(action,args){
   const mine=[...tracks.values()].filter(r=>r.owner===owner).reverse();
   if(action==='mine')return {items:mine.map(({ticket,name,code,clientId})=>{
    const d=decisions.get(ticket);
    return {ticket,name,code,clientId,resolved:!!d,reason:d?.reason,editable:!!d?.draft}
   })};
   if(action==='edit'){
    const draft=mine.some(r=>r.ticket===args.ticket)&&decisions.get(args.ticket)?.draft;
    return draft||{error:'changed'}
   }
   if(action==='receipt')return {done:mine.some(r=>r.code===args.code&&r.clientId===args.clientId&&decisions.has(r.ticket))};
   if(!owner)return {error:'forbidden'};
   if(action==='labels')return {items:{}};
   if(action==='decide'){
    if(args.reason==='privacy'&&args.draft)delete args.draft.image;
    return reviews(args.decision,args)
   }
   if(action==='skipped')return {items:Object.fromEntries([...external].map(([k,v])=>[k,v.digest]))};
   if(action==='off'){
    if(covers.has(args.code)||proposals.has(args.code)||external.get(args.code)?.image)return {error:'filled'};
    external.set(args.code,args);return {status:args.image?'published':'hidden'}
   }
   return {error:'invalid'}
  }
  async function candidate(code){
   if(!(await seededProduct(code))?.art)return;
   const {image,sha}=samples.get(gtin('4600494223013'));
   return {code,image,digest:sha,demo:true}
  }
  const context={offline:true,activity,reviews,notify,inbox,candidate,actor:owner?'staging-user':'staging-participant',isModerator:async()=>owner,misses};
  return async(name,args)=>{
   if(room.passport&&['publish-rating','drink-barcode'].includes(name)&&
      ['04006381333931','00000096385074'].includes(gtin(args.entry?.code||args.code||'')))
    return client.functions.invoke(name,{body:args});
   if(name==='publish-rating'&&args.entry){
    const {entry,image}=args;
    const product=await store.read('codes/'+gtin(entry.code)+'.json');
    if(!product)return client.functions.invoke(name,{body:args});
    // Compare the public labels just as publish-rating does, but save the raw key.
    const expected=catalogueEntry(product),label=catalogueEntry(entry);
    if(expected.name!==label.name||expected.cat!==label.cat)return {error:'mismatch'};
    if(product.sha&&revision(image)!==product.sha){
     const alt=await store.read('alternates/'+gtin(entry.code)+'/'+product.sha+'.json');
     if(alt?.sha!==revision(image))return {error:'mismatch'}
    }
    // Match the extra JPEG comment on an existing illustrated rating.
    let preview=image;
    if(['UDTL-ART:','UDTL-TMP:'].includes(Buffer.from(image,'base64').subarray(6,15).toString())){
     const tag=Buffer.from('UDTL59:'+'0'.repeat(64)+(product.off?':OFF:'+product.off:':UDTL:'+gtin(entry.code)));
     preview=Buffer.concat([Buffer.from([255,216,255,254,0,tag.length+2]),tag,
       Buffer.from(image,'base64').subarray(2)]).toString('base64')
    }
    return {data:await client.rpc('udtl_xp57',{op:'save',args:{...entry,image:preview},catalog_photo:true})}
   }
   if(name!=='drink-barcode'){
    const response=await client.functions.invoke(name,{body:args});
    return hub.external(name,args,response)
   }
   if(['missing_photos','feed','history','settings','issues','undo','resolve_issue'].includes(args.op))
    return {data:await hub.handle(args,stats)};
   if(args.op==='moderation_counts'){
    if(!owner)return {data:{error:'forbidden'}};
    return {data:{photos:proposals.size,products:(await files.pending()).length,issues:hub.count(),testTelegram:hub.telegram()}}
   }
   if(args.op==='published_covers'){
    if(!owner)return {data:{error:'forbidden'}};
    const keys=[...covers.keys()].filter(k=>covers.get(k).image&&k>(args.after||'')).sort();
    const items=await Promise.all(keys.slice(0,6).map(async code=>{
     const {image}=covers.get(code);
     return {code,image,revision:revision(image),name:(await seededProduct(code))?.name}
    }));
    return {data:{items,more:keys.length>6}}
   }
   if(args.op==='photo_notices'){
    if(!owner)for(const item of notices)if(args.seen?.includes(item.id))item.seen=true;
    return {data:{items:owner?[]:notices,...stats()}}
   }
   if(['cover_queue','approve_cover','reject_cover'].includes(args.op)){
    if(!await context.isModerator())return {data:{error:'forbidden'}};
    if(args.op==='cover_queue')return {data:{items:[...proposals.values()].sort((a,b)=>Number(b.id===args.ticket)-Number(a.id===args.ticket)).slice(0,5)}};
    const row=[...proposals.values()].find(item=>item.id===args.id);
    if(!row)return {data:{error:'changed'}};
    if(args.op==='reject_cover'&&!['wrong','blur','privacy','crop','other'].includes(args.reason))return {data:{error:'reason'}};
    record(row,args.op==='reject_cover'?'rejected':'approved',args.reason);
    proposals.delete(row.code);
    if(args.op==='reject_cover')return {data:{status:'rejected'}};
    covers.set(row.code,{image:row.image,at:Date.now(),owner:false});
    return {data:{status:'approved'}}
   }
   if(['my_products','edit_product','find_covers','decide_cover_source','status','suggest','suggest_review','catalogue_additions','queue','approve','reject','misses'].includes(args.op)){
    return {data:await resolveCode(args,store,context)}
   }
   if(args.op==='lookup')await misses.recheck();
   const code=gtin(args.code);
   if(!code)return {data:{error:'invalid_code'}};
   if(['submit_cover','contribute','replace_cover'].includes(args.op)){
    const drink=await seededProduct(code);
    if(!drink?.art||!args.photo?.startsWith('/9j/')||args.photo.length>145000)return {data:{error:'photo'}};
    const saved=covers.get(code),digest=revision(args.photo);
    const duplicate=()=>[...covers.values(),...proposals.values()].some(p=>p.image===args.photo||p.productDigest===digest);
    if(args.op==='replace_cover'){
     if(!owner)return {data:{error:'forbidden'}};
     if(!saved?.image||args.revision!==revision(saved.image))return {data:{error:'changed'}};
     if(duplicate())return {data:{error:'duplicate'}};
     saved.image=args.photo;hub.audit({kind:'photo',code,name:drink.name,outcome:'replaced'});
     return {data:{status:'replaced',image:args.photo,revision:revision(args.photo)}}
    }
    if(owner&&saved?.owner&&saved.image===args.photo)
     return {data:{status:'published',image:saved.image,revision:revision(saved.image),points:0,...stats()}};
    if(saved)return {data:{error:'filled'}};
    if(!owner&&proposals.has(code))return {data:{status:'pending'}};
    if(!owner&&proposals.size>=5)return {data:{error:'limit'}};
    if(duplicate())
     return {data:{error:'duplicate'}};
    if(owner){
     if(proposals.has(code))record(proposals.get(code),'other');
     covers.set(code,{image:args.photo,at:Date.now(),owner});proposals.delete(code);
     return {data:{status:'published',image:args.photo,revision:revision(args.photo),points:50,...stats()}}
    }
    proposals.set(code,{code,id:crypto.randomUUID(),image:args.photo,name:drink.name,cat:drink.cat});
    alert('photo',proposals.get(code));
    return {data:{status:'pending'}}
   }
   const existing=await client.functions.invoke(name,{body:args});
   if(existing.data.drink)return existing;
   const key='codes/'+code+'.json';
   let entry=await store.read(key);
   if(args.op==='product'&&photoOutage(code))return {data:await resolveCode(args,store,context)};
   if(args.op==='product'&&entry?.temporary){
    const restored=samples.get(code);
    if(restored){
     await files.insert('photos/'+restored.sha+'.json',restored);
     await store.insert('alternates/'+code+'/'+entry.sha+'.json',{sha:restored.sha})
    }
    return {data:await resolveCode(args,store,context)}
   }
   if(!entry&&args.op==='product'){
    entry=await seededProduct(code);
    if(!entry||entry.art)return {data:await resolveCode(args,store,context)};
    const photo=samples.get(entry.label?gtin(entry.label):code);
    if(photo){
     await files.insert('photos/'+photo.sha+'.json',photo);
     entry.sha=photo.sha
    }
    await store.insert(key,entry)
   }
   if(entry&&!entry.sha){
    const {name,cat,off}=entry;
    return {data:{drink:{name,cat,off},sample:args.op==='product'}}
   }
   // A registered product has a local image. No remote fallback is permitted.
   if(args.op==='product'&&(!entry?.sha||!await files.read('photos/'+entry.sha+'.json')))return {data:{error:'demo_only'}};
   return {data:await resolveCode(args,store,context)}
  }
 }
 async function seed(invoke,room){
  const {notice}=require('./staging-activity.cjs')(room,false,{personalMessage,ownerMessage,missingPage,seededProduct});
  for(const kind of ['friend','reaction','comment'])notice(false,{kind});

  await invoke('drink-duplicates',{op:'issue',source:ref({cat:'Чай',name:'Зелёный чай с манго'}),problem:'flavour',note:'На упаковке указано манго и маракуйя. Проверьте вкус.'});
  const tea=name=>ref({cat:'Чай',name});
  await invoke('drink-duplicates',{op:'report',a:tea('Зелёный чай с манго'),b:tea('Чёрный чай с персиком'),note:'Проверьте, пожалуйста, вкусы на этикетке'});
  await invoke('drink-barcode',{op:'submit_cover',code:'04680232932629',photo:samples.get(gtin('4680232930564')).image});
  await invoke('community',{op:'suggest',name:'Комбуча',section:1});
  await invoke('drink-barcode',{op:'suggest_review',code:'04690363226269',grade:'A',body:'Яркий цитрус и лёгкая кислинка. Лучше пить охлаждённым.',consent:true,image:samples.get(gtin('4600494223013')).image})
 }
 return {session,catalogueStats,seed,samplePhoto:code=>samples.get(gtin(code))?.image}
}
