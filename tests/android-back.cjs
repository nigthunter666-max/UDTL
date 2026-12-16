const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other}=require('./ratings.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const android={async newPage(options){
   const page=await browser.newPage({...options,isMobile:true,
   userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'});
   await page.route('https://udtl.test/previous',r=>r.fulfill({body:'previous',contentType:'text/html'}));
   await page.goto('https://udtl.test/previous');
   return page
  }};
  const {page,tab,errors}=await openPage(android,360,[tea,other]);
  const length=()=>page.evaluate(()=>history.length);
  const initial=await length();
  async function back(selector){
   await page.goBack();
   await page.waitForSelector(selector);
   assert.equal(await length(),initial)
  }
  await page.click('[data-cat]');
  await page.click('.tile');
  await page.click('#edit');
  await page.fill('#body','Черновик');
  await back('#edit');
  await back('.tile');
  await back('[data-cat]');
  await tab(2);
  await page.click('.scan-start button');
  await page.waitForSelector('#scanner[open]');
  await back('.scan-start');
  await page.waitForSelector('#scanner',{state:'detached'});
  await back('[data-cat]');
  await tab(3);
  await page.waitForSelector('#out');
  await back('[data-cat]');
  await back('#toast:not([hidden])');
  assert.match(await page.textContent('#toast'),/ещё раз/);
  await tab(1);
  await back('[data-cat]');
  await back('#toast:not([hidden])');
  await page.waitForFunction(()=>history.state?.udtlBack==='armed');
  await page.route('https://udtl.test/previous',r=>r.fulfill({body:'previous',contentType:'text/html'}));
  await back('#toast:not([hidden])');
  await page.goBack();
  assert.equal(page.url(),'https://udtl.test/previous');
  assert.deepEqual(errors,[]);
  console.log('Android Back OK')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
