// Run the actual client against a disposable UDTL session only.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');

async function run(browser,host,width){
 const p=await browser.newPage({viewport:{width,height:width===320?656:844},locale:'ru-RU',
  isMobile:true,hasTouch:true,colorScheme:width===320?'light':'dark',reducedMotion:width===320?'reduce':'no-preference'});
 p.setDefaultTimeout(10500);
 const errors=[],batches=[];
 p.on('pageerror',e=>errors.push(e.message));
 let fail=false;
 await p.route('**/*',async r=>{
  const req=r.request();
  if(new URL(req.url()).origin!==host){errors.push('external request');return r.abort()}
  if(req.url().endsWith('/_stage/rpc')){
   const {name,args}=req.postDataJSON();
   if(name==='udtl_discuss26'&&args.op==='stats'){
    batches.push(args.ids.length);
    if(fail)return r.fulfill({json:{error:{message:'unavailable'}}})
   }
  }
  return r.continue()
 });
 const rows=p.locator('#review-stream>.review');
 const waitCount=async n=>p.waitForFunction(count=>{
  const el=document.querySelector('#review-stream');
  return !el.hidden&&!el.hasAttribute('aria-busy')&&el.children.length===count
 },n);
 const fit=async()=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,.live-reviews,.byline,.review,.taste-stat,.review-heading,.drink-info,.review-filters,.actions')]
  .filter(el=>el.clientWidth+1<el.scrollWidth).map(el=>el.className||el.tagName)),[]);
 const shot=async label=>{
  await fit();
  if(process.env.CAPTURE){
   await p.waitForTimeout(330);
   await p.screenshot({path:process.env.CAPTURE+'/live-'+label+width+'.png'})
  }
 };
 const click=s=>p.locator(s).first().click();
 await p.goto(host+'/?demo=rating');
 await p.locator('#launch').waitFor({state:'detached'});
 await click('[data-item="adrenalinerush"]');
 await waitCount(6);
 assert.equal(await p.textContent('.vote-total'),'10 оценок');
 assert.equal(await p.textContent('#to-reviews'),'9 отзывов');
 await p.waitForSelector('.friend-marks span');
 await shot('card');
 assert.deepEqual(batches,[6]);
 await click('.live-taste summary');
 await p.locator('.live-taste').evaluate(el=>el.scrollIntoView({block:'center'}));
 assert.deepEqual(await p.locator('.live-taste b').allTextContents(),['4,5/5','2,9/5','4/5','2,5/5']);
 assert.match(await p.textContent('.live-taste summary'),/сладость/);
 assert.equal(await p.locator('.taste-own').count(),4);
 if(width===320)assert.equal(await p.locator('.taste-track>div').evaluateAll(nodes=>nodes.reduce((sum,n)=>sum+n.getAnimations().length,0)),0);
 await shot('taste');
 await click('[data-review-grade="B"]');await waitCount(0);
 assert.match(await p.textContent('#review-status'),/нет текста/);
 await click('[data-review-grade="S"]');await waitCount(4);
 assert.deepEqual(await p.locator('.review .byline strong').allTextContents(),['S','S','S','S']);
 await click('#review-friends');await waitCount(1);
 assert.match(await rows.innerText(),/Мира/);assert.match(await rows.innerText(),/изменено/);
 await click('#review-photos');await waitCount(1);
 await shot('friends');
 await click('#review-reset');await waitCount(6);
 fail=true;await p.selectOption('#review-order','popular');await p.waitForSelector('#review-retry');
 fail=false;await click('#review-retry');await waitCount(6);
 await click('#review-photos');await waitCount(3);
 assert.match(await p.textContent('#review-status'),/подтверждённые фото авторов/);
 assert.equal(await rows.locator('.sample').count(),3);
 assert.match(await rows.first().innerText(),/Никита/);
 await click('.review-expand');assert.equal(await p.getAttribute('.review-expand','aria-expanded'),'true');
 await click('#review-reset');await waitCount(6);
 await shot('popular');
 await click('#review-more');await waitCount(9);
 assert.equal(await p.getAttribute('.review-expand','aria-expanded'),'true');
 await click('.review-expand');assert.equal(await p.getAttribute('.review-expand','aria-expanded'),'false');
 for(const [mode,grade] of [['low','A'],['high','S'],['recent','S']]){
  await p.selectOption('#review-order',mode);await waitCount(6);
  assert.equal(await rows.first().locator('.byline strong').textContent(),grade)
 }
 await click('#my-review');await waitCount(1);
 assert.ok(await p.isVisible('.own-review'));
 await click('#review-reset');await waitCount(6);
 await click('#review-more');await waitCount(9);
 await p.selectOption('#review-order','low');await waitCount(6);
 await click('#review-more');await waitCount(9);
 const author=p.locator('.own-review .byline .author-link');
 await author.evaluate(el=>el.scrollIntoView({block:'center'}));
 const top=()=>p.locator('main').evaluate(el=>el.scrollTop);
 const previous=await top();
 await author.click();await click('.view-account');await p.waitForSelector('.p19-card');
 await click('#discussion-back');await waitCount(9);
 assert.equal(await p.inputValue('#review-order'),'low');
 assert(Math.abs(await top()-previous)<4,'discussion scroll restored');
 assert(await author.evaluate(el=>document.activeElement===el));
 await p.locator('#review-photos').evaluate(el=>{el.click();el.click();el.click();el.click()});
 await waitCount(6);
 assert.equal(await p.getAttribute('#review-photos','aria-pressed'),'false');
 assert.deepEqual(errors,[]);
 await shot('back');
 await p.close();console.log('PASS',width,'tier, counts, date, photo, retry, friend, four sorts, own, long text, pages, taste, rapid input and profile return')
}
(async()=>{
 const server=await createStage();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const engine=process.env.NARROW?webkit:chromium;
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH}:{});
 try{for(const width of [320,390])await run(browser,'http://127.0.0.1:'+server.address().port,width)}
 finally{await browser.close();server.close()}
})().catch(err=>{console.error(err);process.exit(1)})
