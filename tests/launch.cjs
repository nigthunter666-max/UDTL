// Timeline and authentication checks with a paused clock and local responses only.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const errors=[];

function mock(mode){
 if(mode==='missing')return;
 const session={user:{id:'demo'}};
 window.supabase={createClient(){
  if(mode==='init-error')throw Error('offline');
  return {
   auth:{
    onAuthStateChange:fn=>window.authEvent=fn,
    getSession:async()=>({data:{session:mode==='login'?null:session}}),
    setSession:async()=>({data:{session}})
   },
   async rpc(name,{op}){
    if(name==='udtl_avatars')return {data:null};
    if(name==='udtl_social35')return {data:{id:'123456789',items:[]}};
    if(op==='get'){
     if(mode==='slow')await new Promise(resolve=>window.release=resolve);
     if(mode==='error')return {error:{message:'unavailable'}};
     return {data:{entries20:[],identity:{nick:'Ира'},archive:[]}}
    }
    throw Error('Unexpected request')
   }
  }
 }}
}
async function open(browser,mode,width=390,height=844,reducedMotion='no-preference',screenHeight){
 const screen={width,height:screenHeight||height};
 const page=await browser.newPage({viewport:{width,height},screen,hasTouch:true,reducedMotion});
 if(screenHeight)await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(5000);
 await page.addInitScript(mock,mode);
 let tries=0;
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.href==='https://udtl.test/index.html')return route.fulfill({body:html,contentType:'text/html'});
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
 await page.goto('https://udtl.test/index.html');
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
 assert.equal(await page.locator('#launch').count(),0);
 assert.equal(await page.locator('#shell').evaluate(el=>el.inert),false)
};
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
 await page.clock.runFor(460);
 const shaking=await coverage(page);
 assert(shaking>filled&&shaking<.16,'the glass should finish filling before the splash');
 await page.clock.runFor(395);
 const splash=await coverage(page);
 assert(splash>shaking+.05&&splash<.95,'splash should expand across the screen');
 await page.clock.runFor(240);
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
 await page.clock.runFor(110);
 assert.deepEqual(await edgeColors(page),flooded);
 await page.clock.runFor(280);
 assert.deepEqual(await edgeColors(page),restored);
 const wave=await coverage(page);
 assert(wave>.14&&wave<.96,'wave should reveal part of the screen');
 await page.clock.runFor(400);
 await done(page);
 if(top)assert.equal((await page.locator('header').boundingBox()).y,top);
 await page.close();
 console.log('PASS',width,height,'slow start, fill, splash, full coverage, wave and release')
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
 assert.equal(await page.getAttribute('meta[name=apple-mobile-web-app-status-bar-style]','content'),'black-translucent');
 const plain=await bounds();
 assert.equal(plain.top,0);
 await inset({top:59,bottom:34,left:0,right:0});
 assert.deepEqual(await bounds(),{top:59,content:plain.content+59,height:852,bottom:34});
 for(const colorScheme of ['dark','light']){
  await page.emulateMedia({colorScheme});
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
async function homeScreen(browser){
 // Same physical screen as the recording. A locked status bar removes 62
 // points from the window. An overlaid one leaves all 874 points drawable.
 for(const [mode,height] of [['login',812],['normal',812],['login',874],['normal',874]]){
  const page=await open(browser,mode,402,height,'no-preference',874);
  const full=height===874;
  const root=mode==='login'?'#box':'#shell';
  if(full){
   const cdp=await page.context().newCDPSession(page);
   await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:62,bottom:34,left:0,right:0}})
  }
  if(mode==='normal'){
   await mounted(page);
   await page.clock.runFor(1350);
   assert.equal(await page.locator('#launch.capped').count(),+!full);
   await page.clock.runFor(900);
   await done(page)
  }
  await page.locator(root+' .launch-check').dispatchEvent('click');
  const panel=page.locator('#launch-info[open]');
  assert.equal(await panel.locator('h2').textContent(),full?'Окно на весь экран':'Верхнюю полосу рисует iOS');
  assert((await panel.textContent()).includes(height+' из 874'));
  await panel.locator('.replay').dispatchEvent('click');
  await page.clock.runFor(1350);
  assert.equal(await page.locator('#launch.capped').count(),+!full);
  assert.deepEqual(await edgeColors(page),full?flooded:['rgb(16, 52, 113)','#103471','#103471']);
  assert.equal(await coverage(page),1);
  await page.clock.runFor(900);
  assert.deepEqual(await edgeColors(page),restored);
  assert.equal(await page.locator('#launch, #launch-info').count(),0);
  assert.equal(await page.locator(root).evaluate(el=>el.inert),false);
  if(mode==='login'){
   assert.equal(await page.locator('#shell').count(),0);
   assert.equal(await page.locator('#telegram-widget').getAttribute('hidden'),null)
  }else assert.equal((await page.locator('header').boundingBox()).y,full?62:0);
  await page.close()
 }
 console.log('PASS 402 × 874, iOS standalone, reserved / overlay status bar, replay before and after sign-in')
}
async function exits(browser){
 for(const [mode,pattern] of [['missing',/загрузить вход/],['init-error',/подключиться/],['error',/загрузить рейтинг/]]){
  const page=await open(browser,mode);
  assert.match(await page.textContent('#status'),pattern);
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
 await login.clock.runFor(1350);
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
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  await safeArea(browser);
  await homeScreen(browser);
  for(const [w,h] of [[320,568],[390,844],[402,874],[900,480]])await timeline(browser,w,h);
  await exits(browser);
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
