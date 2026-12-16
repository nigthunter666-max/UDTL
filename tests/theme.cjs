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
 const change=async mode=>{
  const name=mode==='dark'?'Включить тёмную тему':'Включить светлую тему';
  await page.getByRole('button',{name}).tap();
  await palette(mode)
 };
 await palette('light');
 await page.emulateMedia({colorScheme:'dark'});
 await palette('dark');
 assert.equal(await stored(),null);
 await tab(3);
 await change('light');
 assert.equal(await stored(),'light');
 await page.reload();
 await page.waitForSelector('nav');
 await page.locator('#launch').waitFor({state:'detached'});
 await palette('light');
 await tab(3);
 await change('dark');
 await page.emulateMedia({colorScheme:'light'});
 await tab(0);
 await palette('dark');
 assert.equal(await stored(),'dark');
 await tab(3);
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
 await change('light');
 assert.equal(await stored(),'dark');
 await change('dark');
 await page.evaluate(()=>window.authEvent('SIGNED_OUT'));
 await page.waitForSelector('#box');
 await palette('dark');
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS profile theme, system changes, saved preference, status bar and narrow layouts')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await check(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
