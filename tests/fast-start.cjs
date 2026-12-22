// Real local shell. A deliberately stale first response, no external traffic.
const {chromium}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');

async function cache(){
 const account='fast-start-cache',rows=Array.from({length:1000},(_,i)=>({image:String(i).padStart(36,'0'),at:1}));
 const data=id=>'/9j/'+id;
 await new Promise((ok,fail)=>{
  const request=indexedDB.open('udtl-photos-v1:'+account,1);
  request.onupgradeneeded=()=>{
   const photos=request.result.createObjectStore('photos',{keyPath:'id'});
   photos.createIndex('meta',['at','id','rev','size']);
   rows.forEach(({image:id},at)=>photos.put({id,at,data:data(id),rev:'photo:1',size:data(id).length}))
  };
  request.onsuccess=()=>{request.result.close();ok()};
  request.onerror=()=>fail(request.error)
 });
 let network=0;
 const times=[];
 for(let i=0;i<2;i++){
  const t=performance.now();
  const media=udtlMedia(account,async()=>{network++;return null});
  await media.update({entries20:rows},0);
  for(const {image} of [rows[0],rows[499],rows.at(-1)]){
   if(await media.load(image)!==data(image))throw Error('Missing cover '+image)
  }
  times.push(Math.round(performance.now()-t));media.close(i===1)
 }
 return {times,network}
}

(async()=>{
 const server=await createStage();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const host='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:360,height:740},
   reducedMotion:'no-preference',serviceWorkers:'block',locale:'ru-RU',colorScheme:'dark'});
  p.setDefaultTimeout(16000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   for(const name of ['deviceMemory','hardwareConcurrency'])Object.defineProperty(navigator,name,{value:2});
   Object.defineProperty(navigator,'userAgent',{value:'Android Mobile Test'});
  });
  let documents=0,checks=0,latest;
  await p.route('**/*',async r=>{
   const url=new URL(r.request().url());
   if(url.origin!==host)return r.abort();
   if(r.request().isNavigationRequest()&&++documents===1){
    const response=await r.fetch(),html=await response.text();
    const meta=html.match(/name="udtl-version" content="([\d.]+)"/);
    latest=meta[1];
    return r.fulfill({response,body:html.replace(meta[0],meta[0].replace(latest,'1.9.99'))})
   }
   if(url.pathname==='/manifest.webmanifest'&&url.searchParams.has('check')){
    if(++checks===1)return r.continue();
    return r.fulfill({json:{start_url:'./index.html?v=1.9.99'}})
   }
   return r.continue()
  });
  await p.goto(host+'/?demo=passport&as=participant');
  const ready=async()=>{
   await p.locator('#launch').waitFor({state:'detached'});
   await p.waitForSelector('#home100')
  };
  await ready();
  await p.waitForSelector('#update-app');
  assert.equal(await p.textContent('#update-app'),'Обновить · '+latest);
  p.once('dialog',d=>d.accept());
  await Promise.all([p.waitForURL(host+'/index.html?v='+latest),p.tap('#update-app')]);
  await ready();
  assert.equal(await p.getAttribute('meta[name=udtl-version]','content'),latest);
  const sample=await p.evaluate(cache);
  assert.equal(sample.network,0);
  console.log('PASS 1000 cached photos, upgrade and second start (ms)',sample.times);
  const timings=await p.evaluate(async()=>{
   const times=[],frame=()=>new Promise(r=>requestAnimationFrame(r));
   for(let i=1;i<=48;i++){
    const t=performance.now();
    document.querySelector('nav [data-tab="'+i%4+'"]').click();
    await frame();await frame();
    times.push(performance.now()-t);
    if(i%12===0){
     document.dispatchEvent(new Event('freeze'));
     if(!document.querySelector('#shell.is-background'))throw Error('freeze did not stop the shell');
     document.dispatchEvent(new Event('resume'));
     window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
     window.dispatchEvent(new Event('online'));
     await frame()
    }
   }
   return times.sort((a,b)=>a-b)
  });
  await ready();await p.waitForTimeout(800);
  const p95=timings[Math.ceil(.95*timings.length)-1];
  assert(p95<850,'Tab switch exceeded budget '+p95);
  assert.equal(await p.locator('nav [data-tab="0"][aria-current=page]').count(),1);
  assert.equal(await p.locator('#shell.is-background,#shell[inert],dialog[open],#update-app:visible').count(),0);
  assert.equal(await p.locator('#indicator .lens-glint').count(),1);
  assert.equal(documents,2);assert.equal(checks,2);assert.deepEqual(errors,[]);
  console.log('PASS one update, no downgrade, 4 resumes, 48 switches, p95 double rAF (ms)',Math.round(p95))
 }finally{await browser.close();server.close()}
})().catch(err=>{console.error(err);process.exit(1)});
