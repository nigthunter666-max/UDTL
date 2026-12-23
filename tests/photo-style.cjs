// A real isolated UDTL drink card, only synthetic package photos.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {createStage}=require('../tools/staging.cjs');
const capture=process.env.CAPTURE;
const cases=['can','bottle','carton','glass','fingers','lowlight','white','two','crop','landscape','tall'];
const card='.drink-main .cover';
const img=card+' img.big';
function draw(name){
 // Deliberately use geometric fixtures, never an actual user's photograph.
 const c=document.createElement('canvas'),landscape=name==='landscape';
 c.width=landscape?400:name==='tall'?180:300;c.height=landscape?240:name==='tall'?480:440;
 const p=c.getContext('2d');const w=c.width,h=c.height;
 const bg=p.createLinearGradient(0,0,w,h);bg.addColorStop(0,name==='lowlight'?'#22262b':name==='white'?'#e7e5df':'#8fa2a7');bg.addColorStop(1,name==='lowlight'?'#101519':name==='white'?'#fdfaf2':'#4c6676');
 p.fillStyle=bg;p.fillRect(0,0,w,h);
 p.fillStyle='#182a3444';p.beginPath();p.ellipse(w/2,h-44,67,13,0,0,2*Math.PI);p.fill();
 p.save();p.translate(w/2,h/2);if(name==='can')p.rotate(-.30);if(name==='landscape')p.rotate(.18);
 const color=name==='bottle'?'#2a9e60':name==='carton'?'#d97718':name==='glass'?'#809cb5':name==='lowlight'?'#313b40':name==='white'?'#f6f5eb':name==='fingers'?'#6546a7':'#bd344f';
 const body=(x,y,bw,bh,r=9)=>{p.beginPath();if(p.roundRect)p.roundRect(x,y,bw,bh,r);else p.rect(x,y,bw,bh);p.fill()};
 const packageWidth=name==='bottle'?98:name==='carton'?112:128;
 const tall=name==='bottle'||name==='carton'?235:216;
 const y=-tall/2+(name==='crop'?-130:0);
 const bodyGradient=p.createLinearGradient(-packageWidth/2,y,packageWidth/2,y);
 bodyGradient.addColorStop(0,color);bodyGradient.addColorStop(.48,color);bodyGradient.addColorStop(.65,name==='white'?'#fafafa':'#eec7b3');bodyGradient.addColorStop(1,color);
 if(name==='bottle'){
  p.fillStyle='#216d3e';body(-19,y-38,38,47,5);p.fillStyle='#e2d4d0';body(-25,y-49,50,18,3)
 }
 if(name==='carton'){
  p.strokeStyle='#c9dfe9';p.lineWidth=7;p.beginPath();p.moveTo(28,y-8);p.lineTo(40,y-39);p.lineTo(25,y-51);p.stroke()
 }
 p.fillStyle=bodyGradient;body(-packageWidth/2,y,packageWidth,tall,name==='carton'?2:12);
 p.fillStyle=name==='glass'?'#dbedfb90':'#dce0db';body(-packageWidth/2+2,y,packageWidth-4,9,3);
 p.fillStyle='#12253688';body(-packageWidth/2+4,y+tall-10,packageWidth-8,8,2);
 p.fillStyle=name==='white'?'#9ca0a0':'#faf8ed';p.font='bold 22px sans-serif';p.textAlign='center';p.fillText('UDTL',0,y+tall*.48);
 p.font='13px sans-serif';p.fillText('TEST · 350ml',0,y+tall*.58);
 if(name==='glass'){p.strokeStyle='#fff9';p.lineWidth=8;p.beginPath();p.moveTo(-44,y+22);p.lineTo(-40,y+154);p.stroke()}
 p.restore();
 if(name==='fingers'){
  p.fillStyle='#d5a28d';p.beginPath();p.ellipse(w*.72,h*.72,70,78,-.2,0,2*Math.PI);p.fill();
  p.strokeStyle='#e5bba8';p.lineCap='round';p.lineWidth=22;
  for(let i=0;i<3;i++){p.beginPath();p.moveTo(w*.81,h*(.45+i*.07));p.lineTo(w*(.48+i*.035),h*(.50+i*.059));p.stroke()}
 }
 if(name==='two'){p.fillStyle='#208cae';p.fillRect(w*.08,h*.29,49,129);p.fillStyle='#d6e5e8';p.fillRect(w*.08,h*.27,49,8)}
 // Landmarks at the original frame corners are useful to detect cropping.
 p.fillStyle='#ffcb31';p.fillRect(0,0,5,5);p.fillRect(w-5,h-5,5,5);
 return c.toDataURL('image/jpeg',.92)
}
async function verify(browser,host,width,theme){
 const page=await browser.newPage({viewport:{width,height:844},deviceScaleFactor:1,colorScheme:theme,hasTouch:true,
  reducedMotion:'reduce'});
 const errors=[],remote=[],model=[];
 page.setDefaultTimeout(20000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(/^https?:/,r=>{
  const u=new URL(r.request().url());
  if(u.origin!==host){remote.push(u.origin);return r.abort()}
  if(u.pathname.startsWith('/studio/v1/')){model.push(u.pathname);return r.abort()}
  return r.continue()
 });
 await page.addInitScript(()=>{
  window.matteWatch={active:new Set(),other:0};
  window.MutationObserver=class extends MutationObserver{
   observe(target,options){
    if(options.attributeFilter?.includes('src')){
     if(options.subtree||!target.matches?.('.picture.cover img.big'))matteWatch.other++;
     matteWatch.active.add(this)
    }
    return super.observe(target,options)
   }
   disconnect(){matteWatch.active.delete(this);return super.disconnect()}
  };
  Object.defineProperty(navigator,'hardwareConcurrency',{value:2,configurable:true});
  Object.defineProperty(navigator,'deviceMemory',{value:2,configurable:true});
 });
 await page.goto(host+'/?demo=rating&sky=night#card');
 await page.locator('#launch').waitFor({state:'detached'});
 const frame=page.locator(card),photo=page.locator(img);
 await frame.waitFor();await page.waitForFunction(sel=>document.querySelector(sel)?.naturalWidth>0,img);
 assert.equal(await page.getAttribute('html','data-theme'),theme);
 // The generated fixture is not the original catalogue image. Do not retain
 // the existing card's real-product credit in synthetic evidence captures.
 await page.evaluate(()=>{const credit=document.querySelector('.drink-main .catalog-credit');if(credit){credit.removeAttribute('href');credit.textContent='Синтетическое фото · тест';credit.hidden=false}});
 const proofs=[];
 for(const name of cases){
  const src=await page.evaluate(draw,name);
  await photo.evaluate((e,src)=>{e.src=src},src);
  await page.waitForFunction(({sel,src})=>{
   const e=document.querySelector(sel);return e?.complete&&e.currentSrc===src&&e.naturalWidth>0&&e.closest('.picture').classList.contains('photo-style-ready')
  },{sel:img,src});
  const info=await photo.evaluate(e=>{
   const style=getComputedStyle(e),box=e.getBoundingClientRect();const frame=e.closest('.picture');
   const inner={w:box.width-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight),h:box.height-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)};
   const scale=Math.min(inner.w/e.naturalWidth,inner.h/e.naturalHeight);
   return {src:e.currentSrc,w:e.naturalWidth,h:e.naturalHeight,inner,fit:style.objectFit,mask:style.maskImage||style.webkitMaskImage,padding:parseFloat(style.paddingLeft),
    rw:e.naturalWidth*scale,rh:e.naturalHeight*scale,frame:frame.getBoundingClientRect().width,tone:frame.style.getPropertyValue('--photo-style-tone'),wide:frame.closest('.drink-main')?.classList.contains('photo-style-wide'),tall:frame.closest('.drink-main')?.classList.contains('photo-style-tall'),score:document.querySelector('#raw-score')?.getBoundingClientRect().width,over:document.querySelector('main').scrollWidth>document.querySelector('main').clientWidth+1}
  });
  assert.equal(info.src,src);assert.equal(info.fit,'contain');assert.equal(info.mask,'none');assert(info.padding>=3&&info.padding<=5);
  assert(info.rw<=info.inner.w+.1&&info.rh<=info.inner.h+.1&&info.rw>0&&info.rh>0&&!info.over);
  assert(Math.abs(info.rw/info.rh-info.w/info.h)<.001);
  assert(info.score>=44);
  if(name==='landscape'){assert(info.wide&&info.rw>=width*.70&&info.rh>=width*.40,'landscape takes full portrait-phone row')}
  else if(name==='tall')assert(info.tall&&info.rh>=width*.58,'tall package uses available height rather than blank width');
  else assert(!info.wide&&!info.tall&&info.rw>=width*.37,'keep portrait labels legible without extra padding');
  if(name==='can'){
   // Reassigning an identical cached JPEG must not invalidate the matte,
   // restart the light animation or repeat the pixel read.
   const repeat=await photo.evaluate(async e=>{
    const frame=e.closest('.picture'),panel=e.closest('.drink')||e.closest('.drink-main');
    const changes=new MutationObserver(rows=>writes+=rows.length);
    let reads=0,writes=0;
    changes.observe(panel,{subtree:true,attributes:true,attributeFilter:['class','style']});
    const proto=CanvasRenderingContext2D.prototype,get=proto.getImageData;
    proto.getImageData=function(...args){
     if(this.canvas.width===24&&this.canvas.height===24)reads++;
     return get.apply(this,args)
    };
    try{
     e.dispatchEvent(new Event('load'));
     e.setAttribute('src',e.getAttribute('src'));await Promise.resolve();
     e.dispatchEvent(new Event('load'));
     return [frame.classList.contains('photo-style-ready'),reads,writes+changes.takeRecords().length]
    }finally{proto.getImageData=get;changes.disconnect()}
   });
   assert.deepEqual(repeat,[true,0,0])
  }
  if(capture&&(width===390||['can','landscape','tall'].includes(name))){
   const base=capture+'/'+process.env.ENGINE+'-'+theme+'-'+name+(width===320?'-320':'');
   const detail=page.locator('.drink-main');
   await frame.screenshot({path:base+'-after.png',animations:'disabled'});
   if(['can','fingers','landscape','bottle','tall'].includes(name))await detail.screenshot({path:base+'-card-after.png',animations:'disabled'});
   // Clear the candidate layout and style: exact pre-candidate CSS. Other
   // elements (title/score/attribution, existing Atmosphere) stay unchanged.
   await frame.evaluate(e=>{e.classList.remove('photo-style-ready');e.closest('.drink-main').classList.remove('photo-style-wide','photo-style-tall')});
   await frame.screenshot({path:base+'-before.png',animations:'disabled'});
   if(['can','fingers','landscape','bottle','tall'].includes(name))await detail.screenshot({path:base+'-card-before.png',animations:'disabled'});
   await frame.evaluate((e,{wide,tall})=>{e.classList.add('photo-style-ready');e.closest('.drink-main').classList.toggle('photo-style-wide',wide);e.closest('.drink-main').classList.toggle('photo-style-tall',tall)},info)
  }
  proofs.push([name,info.w,info.h,Math.round(info.rw),Math.round(info.rh),info.tone]);
 }
 // An existing original remains available through the exact user zoom control.
 const expected=await photo.getAttribute('src');
 await frame.locator('.zoom').click();
 assert.equal(await page.locator('dialog.viewer img').getAttribute('src'),expected);
 const viewer=page.locator('dialog.viewer');
 await viewer.getByRole('button',{name:'Закрыть фото'}).click();await viewer.waitFor({state:'detached'});
 // The author's full profile preserves the live discussion DOM. Restoring
 // that DOM need not fire a load event, but the next source must invalidate it.
 const saved=await photo.elementHandle();
 await page.locator('.review .author-link[aria-label="Мой профиль"]').click();
 await page.locator('dialog .view-account').click();
 await page.locator('#discussion-back').waitFor();
 assert.equal(await saved.evaluate(e=>e.isConnected||matteWatch.active.size>0),false);
 await page.locator('#discussion-back').click();
 assert(await saved.evaluate(e=>e.isConnected&&e.closest('.drink-main').classList.contains('photo-style-tall')));
 const replacement=await page.evaluate(draw,'landscape');
 assert(await saved.evaluate(async(e,src)=>{
  const frame=e.closest('.picture');
  e.src=src;await Promise.resolve();
  return !frame.classList.contains('photo-style-ready')&&!frame.style.getPropertyValue('--photo-style-tone')&&
   !frame.closest('.drink-main').classList.contains('photo-style-tall')
 },replacement),'a restored discussion must immediately invalidate the old matte');
 await page.waitForFunction(({sel,src})=>{
  const e=document.querySelector(sel),f=e?.closest('.picture');
  return e?.currentSrc===src&&e.closest('.drink-main').classList.contains('photo-style-wide')&&
   !!f.style.getPropertyValue('--photo-style-tone')&&f.style.getPropertyValue('--photo-style-tone')===
   (e.closest('.drink')||e.closest('.drink-main')).style.getPropertyValue('--bottle-light')
 },{sel:img,src:replacement});
 await saved.dispose();
 // If the 24x24 light/palette sampler cannot read pixels (privacy/CORS),
 // the original is displayed in a neutral frame, not masked or withheld.
 await page.evaluate(()=>{
  const get=CanvasRenderingContext2D.prototype.getImageData;
  window.restorePalette=()=>CanvasRenderingContext2D.prototype.getImageData=get;
  CanvasRenderingContext2D.prototype.getImageData=function(...args){
   if(this.canvas.width===24&&this.canvas.height===24)throw new DOMException('Unavailable','SecurityError');
   return get.apply(this,args)
  }
 });
 const fallback=await page.evaluate(draw,'fingers');
 await photo.evaluate((e,src)=>{e.src=src},fallback);
 await page.waitForFunction(({sel,src})=>{
  const e=document.querySelector(sel),f=e?.closest('.picture');return e?.complete&&e.currentSrc===src&&f?.classList.contains('photo-style-ready')&&!f.style.getPropertyValue('--photo-style-tone')
 },{sel:img,src:fallback});
 await page.evaluate(()=>restorePalette());
 assert.equal(await photo.getAttribute('src'),fallback);
 // Failing sources clear the candidate style without a worker, cache or wait.
 assert(await photo.evaluate(async e=>{
  const frame=e.closest('.picture');
  e.src='data:image/jpeg;base64,invalid';await Promise.resolve();
  return !frame.classList.contains('photo-style-ready')&&!frame.style.getPropertyValue('--photo-style-aspect')&&
   !frame.closest('.drink-main').style.getPropertyValue('--photo-style-ratio')
 }),'clear stale layout at source change before decode');
 await page.waitForFunction(sel=>!document.querySelector(sel).classList.contains('photo-style-ready'),card);
 const next=await page.evaluate(draw,'carton');await photo.evaluate((e,src)=>{e.src=src},next);
 await page.waitForFunction(({sel,src})=>document.querySelector(sel)?.currentSrc===src&&document.querySelector(sel)?.closest('.picture').classList.contains('photo-style-ready'),{sel:img,src:next});
 // Changing/closing screen, focus and data-saving conditions leave no derivatives.
 await page.emulateMedia({forcedColors:'active'});
 const forced=await photo.evaluate(e=>getComputedStyle(e).filter);
 assert.equal(forced,'none');
 await page.emulateMedia({forcedColors:'none'});
 // Keep the existing single-column fallback on very narrow/zoomed screens.
 if(width===320){
  await page.setViewportSize({width:280,height:844});
  const narrow=await page.evaluate(draw,'tall');await photo.evaluate((e,src)=>{e.src=src},narrow);
  await page.waitForFunction(({sel,src})=>document.querySelector(sel)?.currentSrc===src&&document.querySelector(sel)?.closest('.picture').classList.contains('photo-style-ready'),{sel:img,src:narrow});
  assert.equal(await page.locator('.drink-main').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1);
  assert(await page.locator('#raw-score').evaluate(e=>e.getBoundingClientRect().width>=44));
  await page.setViewportSize({width,height:844});await photo.evaluate((e,src)=>{e.src=src},next);
  await page.waitForFunction(({sel,src})=>document.querySelector(sel)?.currentSrc===src&&document.querySelector(sel)?.closest('.picture').classList.contains('photo-style-ready'),{sel:img,src:next})
 }
 await page.locator('main').evaluate(el=>el.scrollTop=el.scrollHeight);await page.locator('main').evaluate(el=>el.scrollTop=0);
 assert.equal(await photo.getAttribute('src'),next);
 await page.locator('nav [data-tab="1"]').click();
 assert.equal(await page.locator('.photo-style-ready').count(),0);
 assert.deepEqual(await page.evaluate(()=>[matteWatch.other,matteWatch.active.size]),[0,0],'observe covers only and disconnect on exit');
 assert.deepEqual(model,[]);assert.deepEqual(remote,[]);assert.deepEqual(errors,[]);
 console.log('PASS',process.env.ENGINE,width,theme,'11 geometry/color fixtures, zoom unchanged, failed sampler/decode, reduced motion, low memory, no model requests',JSON.stringify(proofs));
 await page.close()
}
async function verifyRay(browser,host){
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,colorScheme:'dark',reducedMotion:'no-preference'});
 page.setDefaultTimeout(20000);const errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(/^https?:/,r=>{const u=new URL(r.request().url());if(u.origin!==host||u.pathname.startsWith('/studio/v1/')){requests.push(r.request().url());return r.abort()}return r.continue()});
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'hardwareConcurrency',{value:4,configurable:true});
  Object.defineProperty(navigator,'deviceMemory',{value:4,configurable:true});
  window.testPhotoTilt=(gamma,beta)=>window.dispatchEvent(Object.assign(new Event('deviceorientation'),{gamma,beta}))
 });
 await page.goto(host+'/?demo=rating&sky=night#card');await page.locator('#launch').waitFor({state:'detached'});
 const ray=page.locator(card+'.photo-style-ready .at-photo-ray'),photo=page.locator(img);
 await ray.waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('#shell').classList.contains('at-paused'));
 const source=await photo.getAttribute('src');
 await page.evaluate(()=>{testPhotoTilt(0,0);testPhotoTilt(18,9)});
 await page.waitForFunction(sel=>document.querySelector(sel)?.style.transform.includes('translate3d'),card+' .at-photo-ray');
 const geometry=await ray.evaluate(e=>{const box=e.getBoundingClientRect(),image=e.closest('.picture').querySelector('img'),rect=image.getBoundingClientRect(),pad=parseFloat(getComputedStyle(image).paddingTop);return {h:box.height,rayBottom:box.bottom,photoTop:rect.top+pad}});
 assert(geometry.h<=2.1&&geometry.rayBottom<=geometry.photoTop,'ray stays on matte outside the photograph');
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(sel=>!document.querySelector(sel)?.style.transform,card+' .at-photo-ray');
 assert.equal(await ray.evaluate(e=>e.getAnimations().length),0);
 await page.emulateMedia({forcedColors:'active'});assert(await ray.isHidden());
 assert.equal(await photo.getAttribute('src'),source);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('PASS',process.env.ENGINE,'existing Atmosphere tilt moves 2px matte ray only; reduced/forced colors clean');await page.close()
}
(async()=>{
 const app=await createStage();app.listen(0,'127.0.0.1');await once(app,'listening');const host='http://127.0.0.1:'+app.address().port;
 let browser;
 try{
  process.env.ENGINE=process.env.WEBKIT?'webkit':'chromium';
  browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  for(const width of [320,390])for(const theme of ['light','dark'])await verify(browser,host,width,theme);await verifyRay(browser,host)
 }finally{await browser?.close();app.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
