// Startup should remain interactive even if every image transfer stalls.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea}=require('./ratings.cjs');
async function photos(browser){
 const row={...tea,image:'1'.repeat(36)};
 const {page:p,errors}=await openPage(browser,390,[row]);
 await p.addInitScript(()=>{
  window.mockAccount='slow';
  window.released=new Promise(resolve=>window.releasePhotos=resolve);
  window.accesses=0;
  // Override after the page fixtures have installed their client.
  const source=document.createElement('canvas');
  const paint=w=>{
   source.width=w;source.height=240;
   const ctx=source.getContext('2d');ctx.fillStyle='#ffae47';ctx.fillRect(0,0,w,240);
   return atob(source.toDataURL('image/jpeg').split(',')[1])
  };
  const full=Uint8Array.from(paint(960),c=>c.charCodeAt(0));
  const thumb=paint(320);
  const preview=btoa(thumb.slice(0,2)+String.fromCharCode(255,254,0,73)+'UDTL59:'+'1'.repeat(64)+thumb.slice(2));
  window.photoUpload=async body=>{
   window.originalId=body.id;
   return {data:new Blob([full],{type:'application/octet-stream'})}
  };
  function wrap(sdk){
   const initial=sdk.createClient;
   sdk.createClient=()=>{
    const app=initial(),rpc=app.rpc;
    app.rpc=async(name,args)=>{
     if(args.op==='photo'){
      window.accesses++;
      window.startedWhileLoading=!!document.querySelector('#launch');
      await window.released;
      return {data:preview}
     }
     return rpc(name,args)
    };
    return app
   };
   return sdk
  }
  let sdk=window.supabase&&wrap(window.supabase);
  Object.defineProperty(window,'supabase',{get:()=>sdk,set:value=>sdk=wrap(value),configurable:true})
 });
 await p.reload();
 await p.waitForSelector('[data-overview]');
 await p.locator('#launch').waitFor({state:'detached'});
 assert.equal(await p.evaluate(()=>window.startedWhileLoading),true);
 await p.click('[data-cat]');await p.click('.tile');
 await p.evaluate(()=>window.releasePhotos());
 await p.waitForFunction(()=>document.querySelector('.picture img')?.naturalWidth===320);
 assert.equal(await p.evaluate(()=>window.accesses),1);
 await p.locator('.picture .zoom').first().click();
 await p.waitForFunction(()=>document.querySelector('dialog img')?.naturalWidth===960);
 assert.equal(await p.evaluate(()=>window.originalId),row.image);
 await p.keyboard.press('Escape');
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await p.click('[data-cat]');await p.waitForFunction(()=>document.querySelector('.tile img')?.naturalWidth===320);
 assert.equal(await p.evaluate(()=>window.accesses),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS warm during splash, bounded wait, no double fetch, JPEG preview, full image on demand, cache after reload')
}
async function scheduler(browser){
 const {page:p,errors}=await openPage(browser,390,[tea]);
 const results=await p.evaluate(async()=>{
  // The host/browser network estimate can be 3g even on an offline fixture.
  Object.defineProperty(navigator,'deviceMemory',{value:8,configurable:true});
  const link={saveData:false,effectiveType:'4g'};
  Object.defineProperty(navigator,'connection',{configurable:true,value:link});
  const rows=Array.from({length:200},(_,i)=>({name:String(i),image:String(i).padStart(36,'0'),at:1}));
  const first=rows[0].image,last=rows.at(-1).image;
  let requests=0;
  const fetch=async id=>{requests++;return '/9j/'+id};
  const cache=udtlMedia('many',fetch);
  await cache.update({entries20:rows});
  const hot=[cache.memory.size,cache.memory.has(first),cache.memory.has(last)];
  await cache.load(last);
  cache.close();
  const again=udtlMedia('many',fetch);
  await again.update({entries20:rows});
  const afterReload=[again.memory.has(first),await again.load(last)==='/9j/'+last,requests];
  again.close(true);
  let started=0;
  const limited=udtlMedia('launch-100',async id=>{started++;return '/9j/'+id});
  await limited.update({entries20:rows},24);
  const window100=[started,limited.memory.has(last),await limited.load(last)==='/9j/'+last,started];
  limited.close(true);
  link.effectiveType='3g';
  // Two active transfers, four thumbnails waiting. A tap promotes one
  // thumbnail without duplicating it or starting a third transfer early.
  const order=[],unblock=[];
  const queue=udtlMedia('hero-queue',id=>{
   order.push(id);
   if(order.length>2)return '/9j/'+id;
   return new Promise(resolve=>unblock.push(()=>resolve('/9j/'+id)))
  });
  const six=rows.slice(0,6);
  await queue.update({entries20:six},0);
  const loads=six.map(row=>queue.load(row.image));
  while(unblock.length<2)await new Promise(r=>setTimeout(r,5));
  const hero=queue.load(six[5].image,true,true);
  if(hero!==loads[5])throw Error('duplicate cover');
  unblock[0]();
  await hero;
  unblock[1]();
  await Promise.all(loads);
  if(order.length!==6||order[2]!==six[5].image)throw Error('cover priority lost');
  queue.close(true);
  let reads=0;
  const slow=udtlMedia('slow-signal',async()=>'/9j/'+(++reads));
  await slow.update({entries20:rows});
  const onSlow=[reads,await slow.load(last),reads];
  slow.close(true);
  link.saveData=true;
  const saver=udtlMedia('save-data',async()=>'/9j/'+(++reads));
  await saver.update({entries20:rows});
  const onSaver=[reads,await saver.load(first),reads];
  saver.close(true);
  link.saveData=false;link.effectiveType='4g';
  let attempts=0,abort=false;
  const changing=udtlMedia('offline-demo',async(id,signal)=>{
   if(++attempts===1){
    dispatchEvent(new Event('online'));
    throw Error('network')
   }
   if(attempts===3)return new Promise(()=>signal.addEventListener('abort',()=>{abort=true}));
   return '/9j/'+attempts
  });
  const update=at=>changing.update({entries20:[{...rows[0],at}]});
  await update(1);
  const recovered=changing.memory.get(first);
  const old=update(2);
  await new Promise(resolve=>setTimeout(resolve,10));
  await Promise.all([old,update(3)]);
  const fresh=changing.memory.get(first);
  changing.close();
  Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
  let downloads=0;
  const stale=udtlMedia('offline-demo',async()=>'/9j/'+(++downloads));
  await stale.update({entries20:rows.slice(0,3)});
  const offline=[downloads,await stale.load(rows[2].image),await stale.load(first),downloads];
  stale.close();
  Object.defineProperty(navigator,'deviceMemory',{value:2,configurable:true});
  let sent=0;
  const small=udtlMedia('low-memory',async id=>{sent++;return '/9j/'+id});
  await small.update({entries20:rows},24);
  Object.defineProperty(navigator,'onLine',{value:true});
  dispatchEvent(new Event('online'));
  await small.load(rows[7].image,false);
  const resumed=sent;
  for(const {image} of rows.slice(-70))await small.load(image);
  const capped=[resumed,sent,small.memory.size,small.memory.has(last)];
  // The screen can read an item synchronously after a cache hit.
  // Keep it hot as a new image arrives, trim only persisted data on suspend.
  small.peek(rows[140].image);
  const loaded=sent;
  Object.defineProperty(document,'hidden',{value:true,configurable:true});
  document.dispatchEvent(new Event('visibilitychange'));
  const trimmed=[small.memory.size,small.memory.has(rows[140].image)];
  delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));
  await small.load(rows[141].image);
  const reuse=sent===loaded;
  small.close(true);
  if(trimmed[0]!==8||!trimmed[1]||!reuse)throw Error('cache lost its hot set or fetched a persisted photo');
  let release,attempts181=0;
  const replaced=udtlMedia('offline-demo',async()=>++attempts181===1?
   new Promise(resolve=>{release=resolve}):'/9j/new');
  const warming=replaced.update({entries20:[rows[0]]});
  while(!release)await new Promise(r=>setTimeout(r,5));
  replaced.invalidate(first);
  const freshRead=replaced.load(first);
  release('/9j/stale');await warming;
  if(await freshRead!=='/9j/new'||replaced.peek(first)!=='/9j/new')throw Error('invalidated transfer won');
  replaced.close();
  return {capped,onSlow,onSaver,window100,hot,afterReload,recovered,abort,fresh,offline}
 });
 assert.deepEqual(results,{capped:[8,78,60,true],onSlow:[4,'/9j/5',5],onSaver:[5,'/9j/6',6],window100:[24,false,true,25],hot:[180,true,false],afterReload:[true,true,200],recovered:'/9j/2',abort:true,fresh:'/9j/4',offline:[0,'/9j/1','/9j/2',2]});
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS 200 photos, first covers retained, disk reuse, reconnect in flight and superseded revision')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await scheduler(browser);await photos(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
