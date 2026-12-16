// Isolated account, intercepted requests. WEBKIT_PATH optionally runs WebKit.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {openPage,tea}=require('./ratings.cjs');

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
  await picker.waitFor({state:'detached'});
  await palette(expected)
 };
 await palette('light');
 await page.emulateMedia({colorScheme:'dark'});
 await palette('dark');
 assert.equal(await stored(),null);
 await tab(3);
 await open('system');
 await page.keyboard.press('Escape');
 await picker.waitFor({state:'detached'});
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
 await page.locator('#theme-picker').waitFor({state:'detached'});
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
 const choose=async option=>{
  await page.tap('#theme');
  await page.tap('[data-theme-mode="'+option+'"]');
  await page.locator('#theme-picker').waitFor({state:'detached'})
 };
 // The first change uses the reduced-motion preference of this fixture.
 await choose('dark');
 assert.equal(await page.evaluate(()=>window.themeAnimations.length),0);
 await page.emulateMedia({reducedMotion:'no-preference'});
 if(native){
  await choose('light');
  await page.waitForFunction(()=>window.themeAnimations.length===1);
  await page.evaluate(()=>Promise.all(window.themeAnimations));
  await choose('system');
  assert.equal(await page.evaluate(()=>window.themeAnimations.length),1,'same colours should not flash');
  await page.emulateMedia({colorScheme:'dark'});
  await page.waitForFunction(()=>window.themeAnimations.length===2);
  await page.evaluate(()=>Promise.all(window.themeAnimations))
 }
 await page.evaluate(()=>{
  document.startViewTransition=undefined;
  document.body.addEventListener('transitionrun',e=>{
   if(e.target===document.body&&e.propertyName==='background-color')window.faded=true
  })
 });
 await choose('light');
 await page.waitForFunction(()=>window.faded&&!document.documentElement.classList.contains('theme-fade'));
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS smooth manual and automatic theme changes, reduced motion and CSS fallback')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await check(browser);await motion(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
