// Timeline and authentication checks with a paused clock and local responses only.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const testDigest=createHash('sha256').update('udtl:welcome:v1:guest').digest('hex');
const welcomeHTML=html.replace(/const welcomeDigest='[a-f0-9]{64}'/,"const welcomeDigest='"+testDigest+"'");
const errors=[];
assert(html.indexOf('const udtlLaunch=')<html.indexOf('<style id="appStyle"'),'production streams the splash first');

function mock(mode){
 if(mode==='background')Object.defineProperty(document,'hidden',{configurable:true,value:true});
 if(mode==='missing'||mode==='sdk')return;
 const session={user:{id:mode.startsWith('welcome')?'guest':'demo'}};
 window.supabase={createClient(){
  if(mode==='init-error')throw Error('offline');
  return {
   auth:{
    onAuthStateChange:fn=>window.authEvent=fn,
    getSession:async()=>{
     if(mode==='slow-both')await new Promise(resolve=>{window.continueLogin=resolve});
     return {data:{session:mode==='login'?null:session}}
    },
    setSession:async()=>({data:{session}})
   },
   async rpc(name,{op}){
    if(name==='udtl_avatars'){
     if(mode==='avatar'){
      await new Promise(resolve=>window.releaseAvatar=resolve);
      return {data:{self:document.createElement('canvas').toDataURL('image/jpeg').split(',')[1]}}
     }
     return {data:null}
    }
    if(name==='udtl_social35')return {data:{id:'123456789',items:[]}};
    if(mode==='blocked-photo'&&op==='photo'){
     window.photoStarted=true;
     return new Promise(()=>{})
    }
    if(op==='get'){
     window.reads=(window.reads||0)+1;
     if(mode==='recover'&&window.reads===1)return {error:{message:'unavailable'}};
     if(mode==='timeout'&&window.reads===1)await new Promise(resolve=>window.release=resolve);
     if(mode==='slow'||mode==='slow-both')await new Promise(resolve=>window.release=resolve);
     if(mode==='error')return {error:{message:'unavailable'}};
     const entries20=mode==='blocked-photo'?[{cat:'Чай',name:'Зелёный чай',grade:'A',author:'self',image:'1'.repeat(36),at:20}]:[];
     return {data:{entries20,identity:{nick:'Ира'},archive:[]}}
    }
    throw Error('Unexpected request')
   }
  }
 }}
}
async function open(browser,mode,width=390,height=844,reducedMotion='no-preference',screenHeight,deviceScaleFactor=1,holdScript){
 const screen={width,height:screenHeight||height};
 const page=await browser.newPage({viewport:{width,height},screen,hasTouch:true,reducedMotion,deviceScaleFactor});
 if(screenHeight)await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(5000);
 await page.addInitScript(mock,mode);
 let tries=0;
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(mode==='sdk'&&url.origin==='https://udtl.test'&&url.pathname==='/vendor/supabase-js/2.120.0/supabase.js')
   return route.fulfill({path:path.join(__dirname,'..',url.pathname),contentType:'text/javascript'});
  if(url.origin==='https://udtl.test'&&/^\/workshop\/(three\.min\.js|studio\.js|badges\.js)$/.test(url.pathname))
    return route.fulfill({path:path.join(__dirname,'..',url.pathname)});
  if(url.origin==='https://udtl.test'&&url.pathname==='/cup-levels.js')return route.fulfill({path:path.join(__dirname,'..','cup-levels.js'),contentType:'text/javascript'});
  if(url.origin==='https://udtl.test'&&url.pathname==='/media.js')return route.fulfill({path:path.join(__dirname,'..','media.js'),contentType:'text/javascript'});
  if(url.origin==='https://udtl.test'&&url.pathname==='/experience.js'){
   if(holdScript)await holdScript;
   return route.fulfill({path:path.join(__dirname,'..','experience.js'),contentType:'text/javascript'})
  }
  if(url.origin==='https://udtl.test'&&url.pathname==='/personal-welcome.mjs'){
   if(mode==='welcome-fail')return route.abort();
   return route.fulfill({path:path.join(__dirname,'..','personal-welcome.mjs'),contentType:'text/javascript'})
  }
  if(url.href==='https://udtl.test/index.html')return route.fulfill({
   body:mode.startsWith('welcome')||mode==='namesake'?welcomeHTML:html,contentType:'text/html'
  });
  if(url.hostname==='telegram.org')return route.fulfill({body:'',contentType:'application/javascript'});
  if(url.pathname==='/functions/v1/telegram-auth-v2'){
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'content-type'};
   if(route.request().method()==='OPTIONS')return route.fulfill({headers,status:204});
   if(!tries++)return route.fulfill({headers,status:409,json:{}});
   return route.fulfill({headers,json:{access_token:'test',refresh_token:'test'}})
  }
  return route.abort()
 });
 await page.clock.install({time:new Date('2026-01-01T12:00:00Z')});
 await page.clock.pauseAt(new Date('2026-01-01T12:00:01Z'));
 await page.goto('https://udtl.test/index.html',{waitUntil:holdScript?'commit':'load'});
 return page
}
const mounted=page=>page.locator('#shell [data-overview]').waitFor({state:'attached'});
const edgeColors=page=>page.evaluate(()=>[
 document.documentElement.style.backgroundColor,...Array.from(document.querySelectorAll('meta[name=theme-color]'),tag=>tag.content)
]);
const restored=['','#0e1c2a','#eff6fc'];
const flooded=['rgb(68, 249, 245)','#44f9f5','#44f9f5'];
const done=async page=>{
 assert.deepEqual(await edgeColors(page),restored);
 assert.equal(await page.locator('#launch,#personal-welcome').count(),0);
 assert.equal(await page.locator('#shell').evaluate(el=>el.inert),false)
};
async function personal(browser){
 const profile=async page=>{
  await page.locator('nav [data-tab="3"]').dispatchEvent('click');
  await page.locator('.p19-gear').dispatchEvent('click');
  await page.locator('#theme').waitFor({state:'attached'})
 };
 for(const mode of ['namesake','welcome-fail']){
  const page=await open(browser,mode);
  await mounted(page);await page.clock.runFor(2100);await done(page);
  await profile(page);
  assert.equal(await page.locator('#welcome-setting').count(),0);
  if(mode==='namesake')assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('personal-welcome'))),false);
  await page.close()
 }
 const page=await open(browser,'welcome',320,640);
 const intro=page.getByRole('button',{name:/ЗАХАР РЕСПЕКТ/});
 const toggle=page.getByRole('switch',{name:/Салют при входе/});
 const on=()=>toggle.getAttribute('aria-checked');
 const frame=()=>intro.locator('canvas').evaluate(el=>el.toDataURL());
 async function start(){
  await mounted(page);
  assert.equal(await intro.count(),0);
  await page.clock.runFor(2350)
 }
 await start();
 assert(await intro.isVisible());
 assert(await page.locator('#shell').evaluate(el=>el.inert));
 const first=await frame();await page.clock.runFor(400);
 assert(first!==await frame());
 await page.touchscreen.tap(155,266);
 await done(page);
 await profile(page);
 assert.equal(await on(),'true');
 assert(await toggle.evaluate(el=>el.scrollWidth<=el.clientWidth));
 await toggle.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 const track=await toggle.locator('canvas').boundingBox();
 await page.touchscreen.tap(track.x+20,track.y+20);
 await page.clock.runFor(500);assert.equal(await on(),'false');
 await page.reload();await start();await done(page);
 await profile(page);assert.equal(await on(),'false');
 await toggle.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 const {x,y,width}=await toggle.locator('canvas').boundingBox();
 await page.mouse.move(x+18,y+20);await page.mouse.down();
 await page.mouse.move(x+width-18,y+20,{steps:5});await page.mouse.up();
 await page.clock.runFor(500);assert.equal(await on(),'true');
 await toggle.focus();await page.keyboard.press('ArrowLeft');assert.equal(await on(),'false');
 await page.keyboard.press('Space');assert.equal(await on(),'true');
 await page.reload();await start();assert(await intro.isVisible());
 await page.clock.runFor(4600);await done(page);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.reload();await mounted(page);
 const still=await frame();await page.clock.runFor(800);
 assert(still===await frame());
 await page.keyboard.press('Escape');await done(page);
 await page.reload();await mounted(page);
 await page.evaluate(()=>window.authEvent('SIGNED_OUT'));
 assert.equal(await page.locator('#shell,#personal-welcome').count(),0);
 assert.deepEqual(await edgeColors(page),restored);
 await page.close();
 console.log('PASS personal greeting, account isolation, missing module, motion, dismissal, switch, persistence and sign-out')
}
// Sample the same phases at the 1.10.13 tempo, including the solid frame.
// Sample the actual drawing to distinguish a moving front from a hard cut.
const coverage=page=>page.locator('#launch canvas').evaluate(canvas=>{
 const {width:w,height:h}=canvas;
 const pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;
 let total=0,solid=0;
 for(let y=0;y<h;y+=5)for(let x=0;x<w;x+=5){
  total++;
  if(pixels[(y*w+x)*4+3]>250)solid++
 }
 return solid/total
});
async function timeline(browser,width,height){
 const page=await open(browser,'slow',width,height);
 const top=width===390?59:width===402?62:0;
 if(top){
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,left:0,right:0,bottom:34}});
 }
 assert.deepEqual(await edgeColors(page),['rgb(6, 29, 73)','#061d49','#061d49']);
 const first=await coverage(page);
 await page.clock.runFor(550);
 const filled=await coverage(page);
 assert(filled>first+.003,'liquid level should rise before the response');
 await page.clock.fastForward(12000);
 assert(await page.locator('#launch button').isVisible());
 assert(await page.locator('#box').evaluate(el=>el.inert));
 await page.locator('#launch').dispatchEvent('click');
 assert.equal(await page.locator('#shell').count(),0);
 assert(await page.locator('#launch').isVisible());
 await page.evaluate(()=>window.release());
 await mounted(page);
 assert(await page.locator('#shell').evaluate(el=>el.inert));
 assert(await page.locator('#launch button').isHidden());
 await page.clock.runFor(368);
 const shaking=await coverage(page);
 assert(shaking>filled&&shaking<.16,'the glass should finish filling before the splash');
 await page.clock.runFor(316);
 const splash=await coverage(page);
 assert(splash>shaking+.05&&splash<.95,'splash should expand across the screen');
 await page.clock.runFor(192);
 assert.equal(await coverage(page),1,'all corners covered before the reveal');
 assert.deepEqual(await edgeColors(page),flooded);
 if(top){
  const bounds=await page.locator('#launch canvas').boundingBox();
  assert.equal(bounds.y,-top);
  assert.equal(bounds.y+bounds.height,height);
  // Probe the visible status area itself, including both sides of the cutout.
  const covered=await page.locator('#launch canvas').evaluate((canvas,h)=>{
   const ctx=canvas.getContext('2d'),dpr=canvas.height/canvas.clientHeight;
   const pixels=ctx.getImageData(0,Math.round(h*dpr),canvas.width,Math.round(h*dpr)).data;
   for(let i=0;i<pixels.length;i+=4)if(pixels[i+1]<150||pixels[i+2]<190||pixels[i+3]!==255)return false;
   return true
  },top);
  assert(covered,'the whole status area must be covered by water')
 }
 await page.clock.runFor(88);
 assert.deepEqual(await edgeColors(page),flooded);
 await page.clock.runFor(224);
 assert.deepEqual(await edgeColors(page),restored);
 const wave=await coverage(page);
 assert(wave>.14&&wave<.96,'wave should reveal part of the screen');
 await page.clock.runFor(320);
 await done(page);
 if(top)assert.equal((await page.locator('header').boundingBox()).y,top);
 await page.close();
 console.log('PASS',width,height,'slow start, fill, splash, full coverage, wave and release')
}
async function blockedPhoto(browser){
 const page=await open(browser,'blocked-photo');
 // Time stays frozen. Neither a photo nor a fallback timer can release the splash.
 await mounted(page);
 await page.waitForFunction(()=>window.photoStarted,null,{polling:50});
 assert.equal(await page.locator('#launch [role=status]').textContent(),'Главная готова');
 await page.clock.runFor(2100);
 await done(page);
 await page.close();
 console.log('PASS the wave starts while a photo request is still blocked')
}
async function backgroundLaunch(browser){
 const page=await open(browser,'background');
 const hide=value=>page.evaluate(hidden=>{
  Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
  document.dispatchEvent(new Event('visibilitychange'))
 },value);
 await mounted(page);
 await page.clock.fastForward(14000);
 assert(await page.locator('#launch canvas').isVisible(),'a background load must keep the glass');
 assert(await page.locator('#launch button').isHidden());
 assert(await page.locator('#shell').evaluate(el=>el.inert));
 const first=await coverage(page);
 await hide(false);
 await page.clock.runFor(432);
 assert(await coverage(page)>first+.003,'the glass should fill after becoming visible');
 await page.clock.runFor(656);
 assert.equal(await coverage(page),1,'wave should fill the viewport');
 await hide(true);
 await page.clock.fastForward(5000);
 await hide(false);
 assert.equal(await coverage(page),1,'resume on the same frame after suspension');
 await page.clock.runFor(240);
 assert(await page.locator('#launch.drain').isVisible());
 await page.clock.runFor(400);
 await done(page);
 await hide(true);await hide(false);await done(page);
 await page.close();
 console.log('PASS hidden cold start, paused wave, visible resume and input restoration')
}
async function stalledLaunch(browser){
 // A parser-blocking script can stall before the login and request timers exist.
 let release;
 const held=new Promise(resolve=>{release=resolve});
 const page=await open(browser,'normal',390,844,'no-preference',undefined,1,held);
 await page.locator('#launch').waitFor({state:'attached'});
 await page.clock.fastForward(12500);
 assert.equal(await page.locator('#launch').count(),0);
 assert(await page.locator('#retry-start').isVisible());
 assert.equal(await page.locator('#box').evaluate(el=>el.inert),false);
 assert.equal(await page.evaluate(()=>window.reads||0),0);
 release();
 await mounted(page);await done(page);
 assert.equal(await page.evaluate(()=>window.reads),1);
 await page.close();

 // Each read is within its own deadline, but together they exceed the
 // startup budget. Reconnect must not start a second request in parallel.
 const slow=await open(browser,'slow-both');
 await slow.clock.fastForward(11000);
 await slow.evaluate(()=>window.continueLogin());
 await slow.waitForFunction(()=>!!window.release);
 await slow.clock.fastForward(14500);
 assert.equal(await slow.locator('#launch').count(),0);
 assert(await slow.locator('#retry-start').isVisible());
 await slow.evaluate(()=>{window.dispatchEvent(new Event('online'));window.release()});
 await mounted(slow);await done(slow);
 assert.equal(await slow.evaluate(()=>window.reads),1);
 await slow.close();

 // Restore with pageshow alone after the initial guard expired in the background.
 const back=await open(browser,'background');
 await mounted(back);await back.clock.fastForward(30000);
 assert(await back.locator('#shell').evaluate(el=>el.inert));
 await back.evaluate(()=>{
  Object.defineProperty(document,'hidden',{value:false,configurable:true});
  window.dispatchEvent(new Event('pageshow'))
 });
 await back.clock.runFor(2100);await done(back);
 await back.close();
 console.log('PASS stalled script, late recovery and visible resume without visibilitychange')
}
async function repeatLaunch(browser){
 const page=await open(browser,'normal');
 await mounted(page);
 await page.clock.runFor(2100);
 await done(page);
 // Existing installs can retain this flag from builds that skipped the reveal.
 await page.evaluate(()=>localStorage.setItem('udtl-intro-seen','1'));
 await page.reload();await mounted(page);
 assert.equal(await page.locator('#shell').evaluate(el=>el.inert),true);
 let covered=false,revealed=false;
 for(let i=0;i<21;i++){
  await page.clock.runFor(100);
  if(!await page.locator('#launch').count())break;
  const fraction=await coverage(page);
  if(fraction===1)covered=true;
  if(covered&&fraction>.1&&fraction<.95&&await page.locator('#launch.drain').count())revealed=true
 }
 assert(covered&&revealed,'a return visit should fill the screen and reveal the rating with a wave');
 await done(page);
 await page.reload();await mounted(page);
 await page.touchscreen.tap(140,310);await done(page);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.reload();await mounted(page);await done(page);
 await page.close();
 console.log('PASS repeat launch, legacy flag, full splash, wave, tap to skip and reduced motion')
}
async function safeArea(browser){
 const page=await open(browser,'normal',393,852,'reduce');
 await mounted(page);
 assert.equal(await page.locator('.launch-check').count(),0,'no iOS check in a browser tab');
 const cdp=await page.context().newCDPSession(page);
 const inset=insets=>cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
 const bounds=()=>page.evaluate(()=>{
  const rect=selector=>document.querySelector(selector).getBoundingClientRect();
  return {top:rect('header').top,content:rect('main').top,height:rect('#shell').height,bottom:innerHeight-rect('nav').bottom}
 });
 assert.match(await page.getAttribute('meta[name=viewport]','content'),/viewport-fit=cover/);
 assert.equal(await page.getAttribute('meta[name=apple-mobile-web-app-status-bar-style]','content'),'default');
 const plain=await bounds();
 assert.equal(plain.top,0);
 await inset({top:59,bottom:34,left:0,right:0});
 assert.deepEqual(await bounds(),{top:59,content:plain.content+59,height:852,bottom:34});
 for(const colorScheme of ['dark','light']){
  await page.emulateMedia({colorScheme});
  // matchMedia delivers its change event on the next rendering update.
  await page.locator('html[data-theme="'+colorScheme+'"]').waitFor({state:'attached'});
  const colors=await page.evaluate(()=>{
   const theme=[...document.querySelectorAll('meta[name=theme-color]')].find(m=>matchMedia(m.media).matches);
   const bg=el=>getComputedStyle(el).backgroundColor;
   return [theme.content,bg(document.documentElement),bg(document.body)]
  });
  const rgb=colorScheme==='dark'?'rgb(14, 28, 42)':'rgb(239, 246, 252)';
  assert.deepEqual(colors,[colorScheme==='dark'?'#0e1c2a':'#eff6fc',rgb,rgb])
 }
 await page.evaluate(()=>document.getElementById('shell').classList.add('typing'));
 assert.equal((await bounds()).content,59,'content stays below the clock with the header hidden');
 await page.evaluate(()=>document.getElementById('shell').classList.remove('typing'));
 await page.setViewportSize({width:852,height:393});
 await inset({top:0,bottom:21,left:59,right:59});
 await page.clock.runFor(64);
 const landscape=await bounds();
 assert.equal(landscape.content,0);
 assert.equal(landscape.bottom,21);
 assert.equal(await page.locator('#shell').evaluate(el=>getComputedStyle(el).paddingLeft),'59px');
 await page.close();
 console.log('PASS full viewport, single status inset, adaptive background, keyboard and rotation')
}
async function denseDisplay(browser){
 for(const density of [2,3]){
  const page=await open(browser,'slow',393,852,'no-preference',852,density);
  const inset=await page.addStyleTag({content:':root{--safe-top:59px!important}#launch{bottom:59px!important}'});
  await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
  await page.clock.runFor(525);
  const canvas=page.locator('#launch canvas');
  const bounds=await canvas.boundingBox();
  assert.equal(bounds.y+bounds.height,852);
  const centered=await canvas.evaluate(el=>{
   const {width:w,height:h}=el,ctx=el.getContext('2d');
   const pixels=ctx.getImageData(0,0,w,h).data;
   let count=0,x=0,y=0;
   for(let j=0;j<h;j+=5)for(let i=0;i<w;i+=5){
    if(pixels[(j*w+i)*4+3]<128)continue;
    count++;x+=i;y+=j
   }
   return Math.abs(x/count/w-.5)<.06&&Math.abs(y/count/h-.5)<.08
  });
  assert(centered,'the glass stays centered on a '+density+'x display');
  await inset.evaluate(el=>el.remove());
  await page.evaluate(()=>{window.dispatchEvent(new Event('resize'));window.release()});
  await mounted(page);await page.clock.runFor(920);
  assert.equal(await coverage(page),1);
  await page.clock.runFor(900);await done(page);
  await page.close()
 }
 console.log('PASS centered glass, restored viewport and full wave on 2x and 3x displays')
}
async function coldHomeWindow(browser){
 // Start with a genuinely short layout viewport as well. A taller canvas
 // alone does not increase the document size WebKit uses for its window.
 const short=await open(browser,'normal',402,812,'reduce',874);
 await short.addStyleTag({content:':root{--safe-top:62px;--safe-bottom:34px}'});
 await mounted(short);
 await short.clock.runFor(80);
 assert.deepEqual(await short.evaluate(()=>[
  document.scrollingElement.scrollHeight,document.body.clientHeight,scrollY,
  document.querySelector('nav').getBoundingClientRect().bottom
 ]),[874,874,0,802],'request the full document while keeping the dock reachable if the window stays clipped');
 await short.close();

 // iOS can keep reporting the short height after the splash. Nothing in
 // this test restores the measurements or simulates a successful resize.
 const page=await open(browser,'slow',402,874,'no-preference',874,3);
 await page.addStyleTag({content:':root{--safe-top:62px;--safe-bottom:34px}'});
 await page.evaluate(()=>{
  document.documentElement.style.height='812px';
  Object.defineProperty(window,'innerHeight',{value:812,configurable:true});
  Object.defineProperty(visualViewport,'height',{value:812,configurable:true});
  const hit=document.elementFromPoint.bind(document);
  document.elementFromPoint=(x,y)=>y>=812?null:hit(x,y);
  visualViewport.dispatchEvent(new Event('resize'))
 });
 await page.clock.runFor(525);
 const bottom=selector=>page.locator(selector).evaluate(el=>el.getBoundingClientRect().bottom);
 assert.equal(await bottom('html'),874,'the document itself reaches the screen edge before the wave');
 await page.evaluate(()=>window.release());
 await mounted(page);
 await page.clock.runFor(920);
 assert.equal(await bottom('#launch canvas'),874);
 assert.equal(await coverage(page),1);
 await page.clock.runFor(900);
 await done(page);
 assert.equal(await bottom('nav'),840,'stale readings must not pull the dock up');
 await page.evaluate(()=>{
  window.dispatchEvent(new Event('pageshow'));
  visualViewport.dispatchEvent(new Event('resize'))
 });
 await page.clock.runFor(80);
 assert.deepEqual(await page.evaluate(()=>[innerHeight,visualViewport.height,scrollY]),[812,812,0]);
 assert.equal(await bottom('nav'),840);
 for(const tab of [1,2,3,0]){
  const label=await page.locator('nav [data-tab="'+tab+'"] span').boundingBox();
  assert(label.y+label.height/2>812,'tap below the formerly clipped edge');
  await page.touchscreen.tap(label.x+label.width/2,label.y+label.height/2);
  await page.clock.runFor(600);
  assert.equal(await page.getAttribute('nav [aria-current=page]','data-tab'),String(tab))
 }
 await page.evaluate(()=>{
  const field=document.createElement('input');
  document.querySelector('main').append(field);
  field.focus();
  Object.defineProperty(visualViewport,'height',{value:450,configurable:true});
  visualViewport.dispatchEvent(new Event('resize'))
 });
 await page.clock.runFor(80);
 assert.equal(await bottom('#shell'),450);
 assert(await page.locator('nav').isHidden());
 await page.evaluate(()=>{
  document.activeElement.blur();
  Object.defineProperty(visualViewport,'height',{value:812,configurable:true});
  visualViewport.dispatchEvent(new Event('resize'))
 });
 await page.clock.runFor(80);
 assert.equal(await bottom('nav'),840,'closing the keyboard does not reintroduce the gap');
 await page.close();
 console.log('PASS iOS dock, all four tabs below the stale viewport edge and resume')
}
async function homeScreen(browser){
 // iOS may report the same 812-point fixed layout with an opaque status
 // bar (top=0) or with the status bar inside the window (top=62).
 for(const [height,top] of [[812,0],[812,62],[874,62]]){
  const page=await open(browser,'normal',402,height,'no-preference',874);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,bottom:34,left:0,right:0}});
  // The screen can extend past the part of the window that receives taps.
  const bottom=await page.evaluate(()=>visualViewport.height);
  await mounted(page);
  await page.clock.runFor(1080);
  assert.equal(await page.locator('#launch.capped').count(),top?0:1);
  if(top&&height===812){
   // A persistently clipped window exposes the page background below the
   // canvas. It should meet the blue water, even while the clock is aqua.
   const lastRow=await page.locator('#launch canvas').evaluate((el,y)=>{
    const row=Math.floor((y-el.getBoundingClientRect().top-1)*el.height/el.clientHeight);
    const rgb=el.getContext('2d').getImageData(el.width/2,row,1,1).data.slice(0,3);
    return 'rgb('+rgb.join(', ')+')'
   },height);
   assert.equal(lastRow,'rgb(25, 90, 232)');
   assert.deepEqual(await edgeColors(page),[lastRow,...flooded.slice(1)])
  }else assert.deepEqual(await edgeColors(page),top?flooded:['rgb(239, 246, 252)','#eff6fc','#eff6fc']);
  const canvas=await page.locator('#launch canvas').boundingBox();
  assert.equal(canvas.y+canvas.height,top?874:bottom,'liquid fills the physical screen behind an overlay');
  assert.equal(canvas.y,-top||0);
  assert.equal(await page.locator('#launch').evaluate(el=>el.classList.contains('short-window')),height<874);
  assert.equal(await coverage(page),1);
  await page.clock.runFor(240);
  if(top&&height===812)assert.deepEqual(await edgeColors(page),['rgb(25, 90, 232)',...restored.slice(1)]);
  await page.clock.runFor(600);
  await done(page);
  const rect=selector=>page.locator(selector).evaluate(el=>{
   const {top,bottom}=el.getBoundingClientRect();return {top,bottom}
  });
  assert.equal((await rect('html')).bottom,top?874:bottom,'only the overlaid status bar extends the document');
  assert.equal((await rect('body')).bottom,top?874:bottom,'the body is not capped at the short 100dvh');
  assert.deepEqual(await rect('#shell'),{top:0,bottom});
  assert.equal((await rect('header')).top,top);
  // When the status bar overlays a genuinely clipped window the physical
  // home indicator is already below it. Keep the usual 10px edge gap.
  const dockBottom=bottom-(top&&height===812?10:34);
  assert.equal((await rect('nav')).bottom,dockBottom);
  const labels=page.locator('nav button[data-tab] span');
  assert.equal(await labels.count(),4);
  assert.deepEqual(await labels.allTextContents(),['Главная','Тир-листы','Оценить','Профиль']);
  async function tapTabs(){
   assert((await rect('main')).bottom<(await rect('nav')).top);
   for(const tab of [1,2,3,0]){
    const label=await page.locator('nav [data-tab="'+tab+'"] span').boundingBox();
    assert(label.y+label.height<=dockBottom,'tab label stays inside the dock');
    await page.touchscreen.tap(label.x+label.width/2,label.y+label.height/2);
    await page.clock.runFor(600);
    assert.equal(await page.getAttribute('nav [aria-current=page]','data-tab'),String(tab))
   }
  }
  await tapTabs();
  assert((await rect('main h1')).top>=top+50,'large title stays below the status area');
  assert.equal(await page.locator('#buildTag,.launch-check,#launch-info,#launch').count(),0);
  if(height===874){
   // An overlaid status bar can be missing from the reported height even
   // though the full 874px document is visible and tappable.
   await page.evaluate(()=>{
    document.body.style.maxHeight='812px';
    Object.defineProperty(visualViewport,'height',{value:812,configurable:true});
    // The home indicator may reject hits even when all four tabs work.
    const hit=document.elementFromPoint.bind(document);
    document.elementFromPoint=(x,y)=>y>=840?null:hit(x,y);
    visualViewport.dispatchEvent(new Event('resize'))
   });
   await page.clock.runFor(64);
   assert.equal((await rect('nav')).bottom,height-34);
   assert.equal((await rect('header')).top,top);
   await tapTabs();
   await page.evaluate(()=>{delete document.elementFromPoint});
   // A real keyboard still uses the smaller viewport.
   await page.evaluate(()=>{
    const input=document.createElement('input');
    document.querySelector('main').append(input);
    input.focus();
    Object.defineProperty(visualViewport,'height',{value:480,configurable:true});
    visualViewport.dispatchEvent(new Event('resize'))
   });
   await page.clock.runFor(64);
   assert.equal((await rect('#shell')).bottom,480);
   assert(await page.locator('nav').isHidden());
   await page.evaluate(()=>{
    document.activeElement.blur();
    document.body.style.removeProperty('max-height');
    delete visualViewport.height;
    window.dispatchEvent(new Event('pageshow'))
   });
   await page.clock.runFor(64);
   assert.equal((await rect('nav')).bottom,height-34)
  }
  if(top&&height===812){
   // Chromium sends the native resize asynchronously. A paused page clock
   // can otherwise run every frame before the application sees this event.
   await page.evaluate(()=>{
    window.addEventListener('resize',()=>{window.rotated=true},{once:true})
   });
   await page.setViewportSize({width:874,height:402});
   await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:21,left:62,right:62}});
   await page.waitForFunction(()=>window.rotated&&visualViewport.height===402,null,{polling:25});
   await page.clock.runFor(80);
   assert.equal((await rect('#shell')).bottom,402);
   assert.equal((await rect('nav')).bottom,381)
  }
  await page.close()
 }
 const login=await open(browser,'login',402,812,'no-preference',874);
 const cdp=await login.context().newCDPSession(login);
 await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:62,bottom:34,left:0,right:0}});
 assert.equal((await login.locator('body').boundingBox()).height,812);
 assert.equal(await login.locator('#telegram-widget').getAttribute('hidden'),null);
 assert.equal(await login.locator('.launch-check,#launch-info,#launch').count(),0);
 await login.close();
 console.log('PASS iOS standalone, reserved / overlay status bar, short layout, static version, no splash controls')
}
async function recovery(browser){
 const sdkPage=await open(browser,'sdk');
 await sdkPage.waitForSelector('#telegram-widget script',{state:'attached'});
 assert.equal(await sdkPage.evaluate(()=>typeof window.supabase?.createClient),'function');
 assert.equal(await sdkPage.locator('#retry-start').isHidden(),true);
 await sdkPage.close();
 for(const event of ['TOKEN_REFRESHED','USER_UPDATED']){
  const page=await open(browser,'normal',390,844,'reduce');
  await mounted(page);
  await page.evaluate(e=>window.authEvent(e,{user:{id:'demo'}}),event);
  assert.equal(await page.locator('#shell').count(),1);
  await page.evaluate(e=>window.authEvent(e,{user:{id:'different'}}),event);
  assert.equal(await page.locator('#shell').count(),0);
  assert.match(await page.textContent('#status'),/Аккаунт изменился/);
  await page.close()
 }
 const profile=await open(browser,'avatar',390,844,'reduce');
 await mounted(profile);
 await profile.locator('nav [data-tab="3"]').dispatchEvent('click');
 assert.equal(await profile.locator('.account .identity span.avatar').count(),1);
 await profile.evaluate(()=>window.releaseAvatar());
 await profile.locator('.account .identity img.avatar').waitFor({state:'attached'});
 await profile.close();
 for(const mode of ['recover','timeout']){
  const page=await open(browser,mode);
  if(mode==='timeout')await page.clock.fastForward(18100);
  await page.waitForSelector('#retry-start');
  if(mode==='timeout')await page.locator('#retry-start').dispatchEvent('click');
  else await page.evaluate(()=>{for(let i=0;i<3;i++)window.dispatchEvent(new Event('online'))});
  await mounted(page);
  if(mode==='timeout')await page.evaluate(()=>window.release());
  assert.equal(await page.evaluate(()=>window.reads),2);
  assert.equal(await page.locator('#shell').count(),1);
  await done(page);await page.close()
 }
 const p=await open(browser,'slow');
 await p.evaluate(()=>{window.authEvent('SIGNED_OUT');window.release();window.dispatchEvent(new Event('online'))});
 await p.clock.runFor(200);
 assert.equal(await p.locator('#shell').count(),0);
 assert(await p.locator('#retry-start').isHidden());
 assert.match(await p.textContent('#status'),/Сеанс завершён/);
 await p.close();
 console.log('PASS reconnect, single retry, timed out read, stale response after sign-out')
}
async function exits(browser){
 for(const [mode,pattern] of [['missing',/загрузить вход/],['init-error',/подключиться/],['error',/загрузить рейтинг/]]){
  const page=await open(browser,mode);
  assert.match(await page.textContent('#status'),pattern);
  assert(await page.locator('#retry-start').isVisible());
  assert.deepEqual(await edgeColors(page),restored);
  assert.equal(await page.locator('#launch').count(),0);
  assert.equal(await page.locator('#box').evaluate(el=>el.inert),false);
  await page.close()
 }
 const login=await open(browser,'login');
 assert.equal(await login.locator('#launch').count(),0);
 assert.equal(await login.locator('#telegram-widget').getAttribute('hidden'),null);
 await login.evaluate(()=>window.onTelegramAuth({}));
 assert.match(await login.textContent('#status'),/уже использовано/);
 assert.equal(await login.locator('#launch').count(),0);
 await login.evaluate(()=>window.onTelegramAuth({}));
 await mounted(login);
 assert(await login.locator('#launch').isVisible());
 await login.clock.runFor(1080);
 assert.deepEqual(await edgeColors(login),flooded);
 await login.touchscreen.tap(130,270);
 await done(login);
 await login.close();

 for(const mode of ['reduce','change','escape','logout','normal']){
  const page=await open(browser,mode,390,844,mode==='reduce'?'reduce':'no-preference');
  await mounted(page);
  if(mode!=='reduce')assert(await page.locator('#launch').isVisible());
  if(mode==='logout'){
   await page.evaluate(()=>window.authEvent('SIGNED_OUT'));
   assert.equal(await page.locator('#launch, #shell').count(),0);
   assert.match(await page.textContent('#status'),/Сеанс завершён/);
   assert.deepEqual(await edgeColors(page),restored);
   await page.close();
   continue
  }
  if(mode==='change'){
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.locator('#launch').waitFor({state:'detached'})
  }
  if(mode==='escape')await page.keyboard.press('Escape');
  if(mode==='normal'){
   await page.setViewportSize({width:844,height:390});
   await page.clock.runFor(700);
   assert.equal(await page.locator('#launch canvas').evaluate(el=>el.width),844);
   await page.clock.runFor(1300)
  }
  await done(page);
  await page.close()
 }
 console.log('PASS errors, Telegram retry, touch, reduced motion, Escape, sign-out, resize and fast start')
}
(async()=>{
 if(process.env.NARROW==='1'){
  const browser=await webkit.launch({executablePath:webkit.executablePath()});
  try{await stalledLaunch(browser);await denseDisplay(browser);await coldHomeWindow(browser);assert.deepEqual(errors,[])}finally{await browser.close()}
  return
 }
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  await stalledLaunch(browser);
  await denseDisplay(browser);
  await personal(browser);
  await blockedPhoto(browser);
  await backgroundLaunch(browser);
  await repeatLaunch(browser);
  await recovery(browser);
  await safeArea(browser);
  await coldHomeWindow(browser);
  await homeScreen(browser);
  for(const [w,h] of [[320,568],[390,844],[402,874],[900,480]])await timeline(browser,w,h);
  await exits(browser);
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
