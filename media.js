// Per-session scheduler. A cache entry is usable only after the authenticated
// catalogue includes that photo ID and revision. Never cache drafts or tokens.
function udtlMedia(account,fetchPhoto){
 const memory=new Map(),jobs=new Map(),background=new Set(),urgent=new Set();
 const life=new AbortController(),signal=life.signal;
 const name='udtl-photos-v1:'+account;
 let revisions=new Map(),active=0,chars=0,closed=false,paused=false,ready=false,db;
 const budget=40*1024*1024,ram=12*1024*1024;
 const saved=new Map();
 let used=0;
 function forget(id){
  chars-=memory.get(id)?.length||0;
  memory.delete(id)
 }
 function keep(id,data){
  forget(id);memory.set(id,data);chars+=data.length;
  while(chars>ram||memory.size>180)forget(memory.keys().next().value)
 }
 function remove(id){
  used-=saved.get(id)?.size||0;
  saved.delete(id);
  try{db?.transaction('photos','readwrite').objectStore('photos').delete(id)}catch{}
 }
 function persist(id,rev,data){
  if(!db||!rev||closed||revisions.get(id)!==rev)return;
  try{
   if(saved.has(id))remove(id);
   while(saved.size&&(used+data.length>budget||saved.size>=1200))remove(saved.keys().next().value);
   const meta={rev,size:data.length};
   const tx=db.transaction('photos','readwrite');
   tx.objectStore('photos').put({id,...meta,data,at:Date.now()});
   saved.set(id,meta);used+=meta.size;
   tx.onabort=()=>{if(saved.get(id)===meta){saved.delete(id);used-=meta.size}}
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
   const timer=setTimeout(finish,850);
   try{
    const request=indexedDB.open(name,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('photos',{keyPath:'id'}).createIndex('meta',['at','id','rev','size']);
    request.onerror=request.onblocked=finish;
    request.onsuccess=()=>{
     const store=request.result;
     if(closed||settled){store.close();return}
     db=store;
     db.onversionchange=()=>{store.close();db=null};
     // Read keys only, never deserialize an entire photo library at startup.
     const r=store.transaction('photos').objectStore('photos').index('meta').openKeyCursor();
     r.onerror=finish;
     r.onsuccess=()=>{
      const cursor=r.result;
      if(!cursor||closed||settled){finish();return}
      const [,id,rev,size]=cursor.key;
      saved.set(id,{rev,size});used+=size;
      cursor.continue()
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
 async function run(id,job){
  active++;
  try{
   let data=await disk(id,job.rev);
   if(closed||revisions.get(id)!==job.rev)return;
   if(!data){
    if(navigator.onLine===false||!job.visible&&navigator.connection?.saveData)return;
    const transfer=new AbortController(),cancel=()=>transfer.abort();
    signal.addEventListener('abort',cancel,{once:true});
    const timeout=setTimeout(cancel,15000);
    try{data=await fetchPhoto(id,transfer.signal)}
    finally{clearTimeout(timeout);signal.removeEventListener('abort',cancel)}
    if(closed||revisions.get(id)!==job.rev||typeof data!=='string')return;
    data=data.replace(/\s/g,'');
    if(!data.startsWith('/9j/')||data.length>1000000)return;
    persist(id,job.rev,data)
   }
   keep(id,data);
   job.resolve(data)
  }catch{}finally{
   job.resolve(null);
   if(jobs.get(id)===job)jobs.delete(id);
   active--;pump()
  }
 }
 function pump(){
  if(!ready||closed)return;
  while(active<4){
   let id=urgent.values().next().value;
   if(id)urgent.delete(id);
   else{
    if(!background.size||document.hidden||paused||active>=3)return;
    id=background.values().next().value;
    background.delete(id)
   }
   const job=jobs.get(id);
   if(job)run(id,job)
  }
 }
 function load(id,visible=true){
  if(closed)return Promise.resolve(null);
  const cached=memory.get(id);
  if(cached){keep(id,cached);return Promise.resolve(cached)}
  let job=jobs.get(id);
  if(!job){
   job={rev:revisions.get(id),visible};
   job.promise=new Promise(resolve=>job.resolve=resolve);
   jobs.set(id,job);
   (visible?urgent:background).add(id)
  }else if(visible){job.visible=true;if(background.delete(id))urgent.add(id)}
  pump();return job.promise
 }
 function update(data){
  const next=new Map(),covers=new Set(),rest=[],seen=new Set();
  if(data.avatar?.length===36){next.set(data.avatar,'avatar');covers.add(data.avatar)}
  for(const r of data.entries20||[]){
   if(typeof r?.image!=='string'||r.image.length!==36)continue;
   const key=r.cat+'\n'+r.name;
   if(!seen.has(key)){covers.add(r.image);seen.add(key)}else rest.push(r.image);
   next.set(r.image,'photo:'+String(r.at??''))
  }
  for(const [id,rev] of revisions)if(next.get(id)!==rev){
   forget(id);background.delete(id);urgent.delete(id);
   jobs.get(id)?.resolve(null);jobs.delete(id)
  }
  const previous=revisions;
  revisions=next;
  if(ready)prune();
  const warming=[];
  for(const id of new Set([...covers,...rest])){
   if(memory.has(id)||previous.get(id)===next.get(id)&&!jobs.has(id))continue;
   const promise=load(id,false);
   warming.push(promise.then(()=>undefined))
  }
  return Promise.all(warming)
 }
 function close(clear=false){
  closed=true;life.abort();
  for(const job of jobs.values())job.resolve(null);
  jobs.clear();urgent.clear();background.clear();memory.clear();
  db?.close();db=null;
  if(clear)try{indexedDB.deleteDatabase(name)}catch{}
 }
 document.addEventListener('visibilitychange',pump,{signal});
 window.addEventListener('online',()=>{
  if(!navigator.connection?.saveData)for(const id of revisions.keys())
   if(!memory.has(id)&&!saved.has(id))load(id,false);
  pump()
 },{signal});
 return {memory,update,load,close,pause(value){paused=value;pump()},invalidate(id){forget(id);remove(id)}}
}
