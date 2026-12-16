// Isolated account, intercepted requests. WEBKIT_PATH optionally runs WebKit.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {openPage,tea}=require('./ratings.cjs');

// The role disappears as soon as the dialog is hidden. Cleanup runs in
// the queued close event, which removes the panel from the DOM.
const closed=page=>page.locator('#theme-picker').waitFor({state:'detached'});
async function check(browser){
 const {page,tab,errors}=await openPage(browser,320,[tea]);
 const stored=()=>page.evaluate(()=>localStorage.getItem('udtl-theme'));
 const palette=async mode=>{
  await page.locator('html[data-theme="'+mode+'"]').waitFor({state:'attached'});
  const dark=mode==='dark';
  assert.deepEqual(await page.evaluate(()=>{
   const tag=[...document.querySelectorAll('meta[name=theme-color]')].find(t=>matchMedia(t.media).matches);
   return [getComputedStyle(document.documentElement).colorScheme,getComputedStyle(document.body).backgroundColor,tag.content]
  }),[mode,dark?'rgb(14, 28, 42)':'rgb(239, 246, 252)',dark?'#0e1c2a':'#eff6fc'])
 };
 const picker=page.getByRole('dialog',{name:'Тема приложения'});
 const open=async selected=>{
  await page.getByRole('button',{name:/^Тема приложения/}).tap();
  await picker.waitFor();
  assert.equal(await picker.locator('[aria-pressed=true]').getAttribute('data-theme-mode'),selected);
  assert.equal(await picker.locator('[data-theme-mode]').count(),3);
  assert(await picker.locator('.theme-options').evaluate(row=>row.scrollWidth<=row.clientWidth+1))
 };
 const change=async (from,mode,expected=mode)=>{
  await open(from);
  await picker.locator('[data-theme-mode="'+mode+'"]').tap();
  assert(await picker.isVisible());
  await picker.getByRole('button',{name:'Закрыть'}).tap();
  await closed(page);
  await palette(expected)
 };
 await palette('light');
 await page.emulateMedia({colorScheme:'dark'});
 await palette('dark');
 assert.equal(await stored(),null);
 await tab(3);
 await open('system');
 await page.keyboard.press('Escape');
 await closed(page);
 assert.equal(await stored(),null);
 await change('system','light');
 assert.equal(await stored(),'light');
 await page.reload();
 await page.waitForSelector('nav');
 await page.locator('#launch').waitFor({state:'detached'});
 await palette('light');
 await tab(3);
 await change('light','dark');
 await page.emulateMedia({colorScheme:'light'});
 await tab(0);
 await palette('dark');
 assert.equal(await stored(),'dark');
 await tab(3);
 await change('dark','system','light');
 assert.equal(await stored(),null);
 await page.emulateMedia({colorScheme:'dark'});
 await palette('dark');
 // Pin the already active colour and change the device setting in the same frame.
 await open('system');
 assert.deepEqual(await picker.locator('[data-theme-mode=dark]').evaluate(button=>{
  button.click();
  return [localStorage.getItem('udtl-theme'),...Array.from(document.querySelectorAll('meta[name=theme-color]'),t=>t.content)]
 }),['dark','#0e1c2a','#0e1c2a']);
 await page.emulateMedia({colorScheme:'light'});
 await picker.getByRole('button',{name:'Закрыть'}).tap();
 await closed(page);
 await palette('dark');
 for(const width of [320,375,390,430,470,900]){
  await page.setViewportSize({width,height:760});
  for(const requests of [false,true]){
   const fits=await page.locator('.look-heading').evaluate((row,requests)=>{
    const shortcut=row.querySelector('#requests-shortcut');
    shortcut.hidden=!requests;
    shortcut.querySelector('b').textContent='99+';
    const theme=row.querySelector('#theme').getBoundingClientRect();
    const brush=row.querySelector('#style-open').getBoundingClientRect();
    return row.scrollWidth<=row.clientWidth+1&&brush.width>=44&&brush.right<=theme.left&&
     theme.width===44&&theme.height===44&&theme.right<=innerWidth
   },requests);
   assert(fits,'profile controls at '+width+'px, requests '+requests)
  }
 }
 // A storage failure should not prevent changing the palette in this session.
 await page.evaluate(()=>{
  const set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   if(key==='udtl-theme')throw new DOMException('Storage full','QuotaExceededError');
   return set.call(this,key,value)
  }
 });
 await change('dark','light');
 assert.equal(await stored(),'dark');
 await change('light','dark');
 await page.evaluate(()=>window.authEvent('SIGNED_OUT'));
 await page.waitForSelector('#box');
 await palette('dark');
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS theme picker, cancel, system sync, manual override, status bar and narrow layouts')
}
async function slider(browser){
 const {page,tab,errors}=await openPage(browser,320,[tea]);
 await tab(3);
 await page.tap('#theme');
 const track=page.getByRole('slider',{name:'Тема приложения'});
 const stored=()=>page.evaluate(()=>localStorage.getItem('udtl-theme'));
 const value=()=>track.getAttribute('aria-valuetext');
 const automatic=page.locator('[data-theme-mode=system]');
 const preview=()=>page.evaluate(()=>document.documentElement.classList.contains('theme-scrub'));
 const check=async (name,mode)=>{
  assert.equal(await value(),name);
  assert.equal(await stored(),mode);
  assert.equal(await automatic.getAttribute('aria-pressed'),String(mode===null));
  assert.equal(await preview(),false)
 };
 await check('День',null);
 const box=await track.boundingBox(),y=box.y+box.height/2;
 const x=p=>box.x+box.width*(54+232*p)/340;
 const go=p=>page.mouse.move(x(p),y);
 await go(0);
 await page.mouse.down();
 await go(.5);
 assert.equal(await stored(),null);
 assert(await preview());
 assert(await track.evaluate(el=>Number(el.style.getPropertyValue('--evening'))>.98));
 await go(1);
 await page.mouse.up();
 await check('Ночь','dark');
 await track.tap({position:{x:36,y:40}});
 await check('День','light');
 await track.focus();
 for(const [key,name,mode] of [['ArrowRight','Ночь','dark'],['Home','День','light'],['End','Ночь','dark'],['ArrowLeft','День','light']]){
  await page.keyboard.press(key);
  await check(name,mode)
 }
 await automatic.tap();
 await page.emulateMedia({colorScheme:'dark'});
 await page.locator('html[data-theme=dark]').waitFor({state:'attached'});
 await check('Ночь',null);
 await automatic.tap();
 await page.emulateMedia({colorScheme:'light'});
 await check('Ночь','dark');
 if(browser.browserType().name()==='chromium'){
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p==null?[]:[{x:x(p),y}]});
  await touch('touchStart',1);
  await touch('touchMove',.1);
  await page.locator('html.theme-scrub').waitFor({state:'attached'});
  assert(await preview());
  assert.equal(await stored(),'dark');
  await touch('touchCancel');
  await check('Ночь','dark');
  await touch('touchStart',1);
  await touch('touchMove',.35);
  await touch('touchEnd');
  await check('День','light')
 }
 // Dismissing in the middle of a drag must clear the temporary surface colours.
 const before=await stored();
 await go(before==='dark'?1:0);
 await page.mouse.down();
 await go(.45);
 assert(await preview());
 await page.keyboard.press('Escape');
 await closed(page);
 await page.mouse.up();
 assert.equal(await stored(),before);
 assert.equal(await preview(),false);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS day/night slider, live preview, touch, keyboard, interrupted gestures and device toggle')
}
async function motion(browser){
 const {page,tab,errors}=await openPage(browser,320,[tea]);
 await tab(3);
 const native=await page.evaluate(()=>{
  window.themeAnimations=[];
  if(!document.startViewTransition)return false;
  const start=document.startViewTransition.bind(document);
  document.startViewTransition=callback=>{
   const transition=start(callback);
   window.themeAnimations.push(transition.finished);
   return transition
  };
  return true
 });
 await page.tap('#theme');
 const choose=option=>page.tap('[data-theme-mode="'+option+'"]');
 const idle=()=>page.waitForFunction(()=>!document.documentElement.classList.contains('theme-scrub'));
 // Reduced motion still allows direct manipulation, but snaps instantly on tap.
 await choose('dark');
 assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('theme-scrub')),false);
 assert.equal(await page.locator('.theme-landscape').getAttribute('aria-valuenow'),'1');
 await page.emulateMedia({reducedMotion:'no-preference'});
 await choose('light');
 await page.waitForFunction(()=>Number(document.querySelector('.theme-landscape').style.getPropertyValue('--evening'))>.15);
 await choose('dark');
 await idle();
 assert.equal(await page.evaluate(()=>localStorage.getItem('udtl-theme')),'dark');
 await choose('system');
 await idle();
 assert.equal(await page.locator('.theme-landscape').getAttribute('aria-valuenow'),'0');
 assert.equal(await page.evaluate(()=>window.themeAnimations.length),0,'picker should not freeze the page to take snapshots');
 await page.tap('#theme-picker .dismiss');
 await closed(page);
 // When the picker is closed, follow changes of device theme with the normal page fade.
 if(native){
  await page.emulateMedia({colorScheme:'dark'});
  await page.waitForFunction(()=>window.themeAnimations.length===1);
  await page.evaluate(()=>Promise.all(window.themeAnimations))
 }
 await page.evaluate(()=>{
  document.startViewTransition=undefined;
  document.body.addEventListener('transitionrun',e=>{
   if(e.target===document.body&&e.propertyName==='background-color')window.faded=true
  })
 });
 await page.emulateMedia({colorScheme:native?'light':'dark'});
 await page.waitForFunction(()=>window.faded&&!document.documentElement.classList.contains('theme-fade'));
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS smooth manual and automatic theme changes, reduced motion and CSS fallback')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await check(browser);await slider(browser);await motion(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
