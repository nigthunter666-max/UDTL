// Per-session scheduler. A cache entry is usable only after the authenticated
// catalogue includes that photo ID and revision. Never cache drafts or tokens.
function udtlMedia(account,fetchPhoto){
 const memory=new Map(),jobs=new Map(),background=new Set(),urgent=new Set();
 const life=new AbortController(),signal=life.signal;
 const name='udtl-photos-v1:'+account;
 let revisions=new Map(),active=0,chars=0,closed=false,paused=false,ready=false,db;
 const small=navigator.deviceMemory<=2||navigator.hardwareConcurrency<=2;
 const budget=40*1024*1024,ram=(small?4:12)*1024*1024,capacity=small?60:180;
 const windowSize=small?8:24;
 const saved=new Map();
 let used=0,connection=0;
 function forget(id){
  chars-=memory.get(id)?.length||0;
  memory.delete(id)
 }
 function keep(id,data){
  forget(id);memory.set(id,data);chars+=data.length;
  while(chars>ram||memory.size>capacity)forget(memory.keys().next().value)
 }
 // Screen rendering also reads synchronously. Promote a hit without
 // touching IndexedDB or allocating a second copy of the encoded photo.
 function peek(id){
  const value=memory.get(id);
  if(value){memory.delete(id);memory.set(id,value)}
  return value
 }
 function trim(){
  if(!db)return;
  for(const id of memory.keys()){
   if(memory.size<=windowSize&&chars<=ram/3)break;
   // A subsequent read is queued after its write by IndexedDB. A failed
   // transaction removes the revision marker and falls back to the API.
   if(saved.has(id))forget(id)
  }
 }
 function remove(id){
  used-=saved.get(id)?.size||0;
  saved.delete(id);
  if(!db)return;
  try{
   const tx=db.transaction(['photos','sizes'],'readwrite');
   tx.objectStore('photos').delete(id);
   tx.objectStore('sizes').delete(id)
  }catch{}
 }
 function persist(id,rev,data){
  if(!db||!rev||closed||revisions.get(id)!==rev)return;
  try{
   // put replaces the same key atomically. A failed write must not erase
   // the last good record, nor leave an older revision readable as new.
   const previous=saved.get(id);
   if(previous){saved.delete(id);used-=previous.size}
   while(saved.size&&(used+data.length>budget||saved.size>=1200))remove(saved.keys().next().value);
   const meta={rev,size:data.length},at=Date.now();
   const tx=db.transaction(['photos','sizes'],'readwrite');
   tx.objectStore('photos').put({id,rev,size:data.length,data,at});
   tx.objectStore('sizes').put({id,rev,size:data.length,at});
   saved.set(id,meta);used+=meta.size;
   tx.onabort=()=>{
    if(saved.get(id)!==meta)return;
    saved.delete(id);used-=meta.size;
    if(previous&&previous.rev===revisions.get(id)){saved.set(id,previous);used+=previous.size}
   }
  }catch{}
 }
 function disk(id,rev){
  if(!rev||!db||saved.get(id)?.rev!==rev)return;
  return new Promise(resolve=>{
   try{
    const r=db.transaction('photos').objectStore('photos').get(id);
    r.onsuccess=()=>resolve(r.result?.rev===rev?r.result.data:null);
    r.onerror=()=>resolve(null)
   }catch{resolve(null)}
  })
 }
 function connect(){
  if(!account||account==='offline-demo')return Promise.resolve();
  return new Promise(resolve=>{
   let settled=false;
   const finish=()=>{settled=true;clearTimeout(timer);resolve()};
   let timer=setTimeout(finish,850);
   // A blocked database must not hold up the page. An active v1 upgrade
   // can take longer than the open timeout on a busy mobile device.
   function progress(){
    if(!settled){clearTimeout(timer);timer=setTimeout(finish,850)}
   }
   try{
    const request=indexedDB.open(name,2);
    request.onupgradeneeded=event=>{
     const store=request.result;
     const sizes=store.createObjectStore('sizes',{keyPath:'id'});
     if(!event.oldVersion){store.createObjectStore('photos',{keyPath:'id'});return}
     // Migrate only the old index keys. The JPEG blobs never enter JS.
     const photos=request.transaction.objectStore('photos');
     const scan=photos.index('meta').openKeyCursor(),keys=[];
     scan.onsuccess=()=>{
      const cursor=scan.result;
      if(cursor){
       keys.push(cursor.key);
       if(keys.length%64===0)progress();
       cursor.continue();
       return
      }
      // Interleaving writes with continue() invalidates cursor prefetch.
      // Queue the small metadata records together in this same transaction.
      progress();
      for(const [at,id,rev,size] of keys)sizes.put({at,id,rev,size});
      photos.deleteIndex('meta')
     }
    };
    request.onerror=request.onblocked=finish;
    request.onsuccess=()=>{
     const store=request.result;
     if(closed||settled){store.close();return}
     db=store;
     db.onversionchange=()=>{store.close();db=null};
     // One bounded metadata read instead of up to 1200 cursor callbacks
     // while the first covers wait. Keep age order for cache eviction.
     const r=store.transaction('sizes').objectStore('sizes').getAll();
     r.onerror=finish;
     r.onsuccess=()=>{
      if(closed||settled)return;
      for(const {id,rev,size} of r.result.sort((a,b)=>a.at-b.at)){
       saved.set(id,{rev,size});used+=size
      }
      finish()
     }
    }
   }catch{finish()}
  })
 }
 connect().then(()=>{
  ready=true;
  if(revisions.size)prune();
  pump()
 });
 function prune(){
  for(const [id,m] of saved)if(revisions.get(id)!==m.rev)remove(id)
 }
 async function transfer(id,job){
  const controller=new AbortController();
  let timeout;
  const cancelled=new Promise(resolve=>{
   job.cancel=()=>{resolve(null);controller.abort()};
   timeout=setTimeout(job.cancel,15000)
  });
  try{return await Promise.race([fetchPhoto(id,controller.signal),cancelled])}
  catch{return null}
  finally{clearTimeout(timeout);delete job.cancel}
 }
 async function run(id,job){
  active++;
  try{
   // Keep the first covers hot. Loading the entire disk cache into a
   // smaller RAM cache would evict them just before the first scroll.
   const stored=saved.get(id);
   if(!job.visible&&stored&&(memory.size>=capacity||chars+stored.size>ram))return;
   let data=await disk(id,job.rev);
   if(closed||jobs.get(id)!==job)return;
   if(!data){
    // The browser may report offline even after a successful rating. Defer
    // speculative downloads, but let a visible cover reach the photo API.
    if(!job.visible&&(navigator.onLine===false||navigator.connection?.saveData))return;
    // Reserve room for visible items. A large catalogue must not trigger
    // eviction and re-download of the same background photos every launch.
    if(!job.visible&&(db?used>budget-1000000||saved.size>=1199:memory.size>=capacity||chars>=ram))return;
    const started=connection;
    data=await transfer(id,job);
    if(!data&&started!==connection&&jobs.get(id)===job&&(job.visible||navigator.onLine!==false))data=await transfer(id,job);
    if(closed||jobs.get(id)!==job||typeof data!=='string')return;
    data=data.replace(/\s/g,'');
    if(!data.startsWith('/9j/')||data.length>1000000)return;
    persist(id,job.rev,data)
   }
   if(job.visible||memory.size<capacity&&chars+data.length<=ram)keep(id,data);
   job.resolve(data)
  }catch{}finally{
   job.resolve(null);
   if(jobs.get(id)===job)jobs.delete(id);
   active--;queueMicrotask(pump)
  }
 }
 // A slow radio needs room for a card the user actually opened.
 function metered(){
  const link=navigator.connection;
  return !!link&&(link.saveData||['slow-2g','2g','3g'].includes(link.effectiveType))
 }
 function pump(){
  if(!ready||closed)return;
  const limit=small||metered()?2:4;
  while(active<limit){
   let id=urgent.values().next().value;
   if(id)urgent.delete(id);
   else{
    if(!background.size||document.hidden||paused||active>=limit-1)return;
    id=background.values().next().value;
    background.delete(id)
   }
   const job=jobs.get(id);
   if(job)run(id,job)
  }
 }
 // A tap may turn a queued list thumbnail into the main photo. Move that
 // job to the front without starting a duplicate or exceeding the radio limit.
 function prioritize(id){
  const job=jobs.get(id);
  if(!job||!(background.delete(id)||urgent.delete(id)))return;
  job.visible=true;
  const rest=[...urgent];
  urgent.clear();urgent.add(id);
  for(const other of rest)urgent.add(other)
 }
 function load(id,visible=true,hero=false){
  if(closed)return Promise.resolve(null);
  const cached=peek(id);
  if(cached)return Promise.resolve(cached);
  let job=jobs.get(id);
  if(!job){
   job={rev:revisions.get(id),visible};
   job.promise=new Promise(resolve=>job.resolve=resolve);
   jobs.set(id,job);
   (visible?urgent:background).add(id)
  }else if(visible){job.visible=true;if(background.delete(id))urgent.add(id)}
  if(hero)prioritize(id);
  pump();return job.promise
 }
 function update(data,maxWarm=Infinity){
  if(small||metered())maxWarm=Math.min(maxWarm,metered()?4:windowSize);
  const next=new Map(),covers=new Set(),seen=new Set();
  if(data.avatar?.length===36){next.set(data.avatar,'avatar');covers.add(data.avatar)}
  for(const r of data.entries20||[]){
   if(typeof r?.image!=='string'||r.image.length!==36)continue;
   if(covers.size<maxWarm){
    const key=r.cat+'\n'+r.name;
    if(!seen.has(key)){covers.add(r.image);seen.add(key)}
   }
   next.set(r.image,'photo:'+String(r.at??''))
  }
  for(const [id,rev] of revisions)if(next.get(id)!==rev){
   forget(id);background.delete(id);urgent.delete(id);
   const job=jobs.get(id);job?.cancel?.();job?.resolve(null);jobs.delete(id)
  }
  const previous=revisions;
  revisions=next;
  if(ready)prune();
  const warming=[];
  // Bound speculative work during launch. All revisions stay available
  // to the visible queue, including covers outside the initial window.
  // next already contains the unique remaining photos. No second catalogue-sized copy.
  function warm(ids,skipCovers){
   for(const id of ids){
    if(warming.length>=maxWarm)break;
    if(skipCovers&&covers.has(id))continue;
    if(memory.has(id)||previous.get(id)===next.get(id)&&!jobs.has(id))continue;
    warming.push(load(id,false).then(()=>undefined))
   }
  }
  warm(covers,false);
  if(covers.size<maxWarm&&next.size>covers.size)warm(next.keys(),true);
  return Promise.all(warming)
 }
 function close(clear=false){
  closed=true;life.abort();
  for(const job of jobs.values()){job.cancel?.();job.resolve(null)}
  jobs.clear();urgent.clear();background.clear();memory.clear();
  db?.close();db=null;saved.clear();revisions.clear();chars=used=0;
  if(clear)try{indexedDB.deleteDatabase(name)}catch{}
 }
 function resume(){if(!document.hidden)pump()}
 document.addEventListener('visibilitychange',()=>document.hidden?trim():resume(),{signal});
 window.addEventListener('pagehide',trim,{signal});
 window.addEventListener('pageshow',resume,{signal});
 document.addEventListener('freeze',trim,{signal});
 document.addEventListener('resume',resume,{signal});
 window.addEventListener('online',()=>{
  connection++;
  // Never enqueue the whole catalogue when a radio reconnects. Visible
  // photos are retried separately and take priority over this window.
  if(!metered()){
   let remaining=windowSize-background.size;
   for(const id of revisions.keys()){
    if(remaining<=0)break;
    if(memory.has(id)||saved.has(id)||jobs.has(id))continue;
    load(id,false);remaining--
   }
  }
  pump()
 },{signal});
 function invalidate(id){
  const job=jobs.get(id);
  jobs.delete(id);urgent.delete(id);background.delete(id);
  job?.cancel?.();job?.resolve(null);
  forget(id);remove(id)
 }
 return {memory,peek,update,load,prioritize,close,invalidate,pause(value){paused=value;pump()}}
}

// Called once on the resized, opaque camera frame, before JPEG encoding.
// Meter the entire shot with extra weight on the label in the middle.
function udtlPhotoLight({data,width,height}){
 const luma=i=>(54*data[i]+183*data[i+1]+19*data[i+2]+128)>>8;
 let sum=0,weight=0;
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i+=4){
  const n=x>=width*.25&&x<width*.75&&y>=height*.15&&y<height*.85?3:1;
  sum+=n*luma(i);weight+=n
 }
 const mean=sum/weight;
 const lift=Math.min(30,Math.max(0,(128-mean)*.43));
 const soften=Math.min(21,Math.max(0,(mean-150)*.42));
 // Smooth tone curve with fixed black and white points. In good light
 // just add a little contrast to the midtones without flattening shadows.
 const gains=new Float32Array(256);
 for(let v=0;v<=255;v++){
  const t=v/255;
  const adjustment=lift*(1.55-t)-soften*(.3+t)+4+8*(2*t-1);
  gains[v]=1+4*(1-t)*adjustment/255
 }
 for(let i=0;i<data.length;i+=4){
  let gain=gains[luma(i)];
  // Scale RGB together to preserve the label hue. Roll off the boost as
  // the brightest channel approaches saturation rather than clipping it.
  const peak=Math.max(data[i],data[i+1],data[i+2]);
  if(gain>1){
   const extra=gain-1;
   gain=1+extra*(255-peak)/(255-peak+peak*extra)
  }else if(gain<1){
   // Avoid muddying deeply saturated logos on a bright background.
   const chroma=peak-Math.min(data[i],data[i+1],data[i+2]);
   gain+=(1-gain)*chroma/255
  }
  data[i]*=gain;data[i+1]*=gain;data[i+2]*=gain
 }
}
