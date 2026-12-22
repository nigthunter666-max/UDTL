// Real staging handler, fixture votes and OFF label revisions, no outside access.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {createStage}=require('../tools/staging.cjs');

async function run(browser,host,width){
 const reduced=width===320;
 const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width,height:width===320?656:844},
  locale:'ru-RU',colorScheme:reduced?'light':'dark',reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'});
 page.setDefaultTimeout(18000);
 const errors=[];
 await page.addInitScript(()=>{
  const animate=Element.prototype.animate;
  window.cardFlights=[];
  Element.prototype.animate=function(frames,options){
   if(this.matches('img.drink-flight'))window.cardFlights.push(frames.map(f=>f.transform));
   return animate.call(this,frames,options)
  }
 });
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
 const tap=s=>page.locator(s).first().tap();
 const shot=async n=>{
  await page.waitForTimeout(330);
  const clipped=await page.evaluate(()=>[...document.querySelectorAll('main,.drink,.drink-grades,.drink-info,.flavours113,.notes113,.facts113,dialog[open],.flavour113')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>el.className||el.id));
  assert.deepEqual(clipped,[]);
  if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/'+width+'-'+n+'.png'})
 };
 await page.goto(host+'/?demo=rating#card');
 await page.locator('#launch').waitFor({state:'detached'});
 await page.waitForSelector('.facts113 dd');
 assert.equal(await page.textContent('#raw-score b'),'86 из 100');
 assert.equal(await page.textContent('.personal-result .tier'),'S');
 assert(await page.locator('.personal-result time').getAttribute('datetime'));
 assert.deepEqual(await page.locator('.facts113 dd').allTextContents(),['12,2 г','30 мг','54 ккал']);
 assert.deepEqual(await page.locator('.notes113 li').allTextContents(),['Сладость 4','Цитрус 3','Кислинка 2']);
 await shot('direct');
 await tap('.more113');assert.equal(await page.locator('.flavour113').count(),6);
 await tap('.flavour113');
 await page.waitForSelector('#package-peek .facts113');
 assert.match(await page.textContent('#peek-title'),/Обзор/);
 assert.match(await page.innerText('#package-peek'),/4600494666612/);
 assert.equal(await page.locator('#package-peek .facts113 dd').first().textContent(),'0,01 г');
 await shot('zero');
 await tap('.peek-related113 summary');
 await tap('.peek-related113 .flavour113');
 await page.waitForFunction(()=>document.querySelector('#package-peek .peek-main h2')?.textContent!=='Adrenaline Rush Zero Sugar'&&document.querySelector('#package-peek .peek-main h2'));
 assert.equal(await page.locator('#package-peek').count(),1);
 await tap('#package-peek .dismiss');
 await page.locator('#package-peek').waitFor({state:'detached'});
 await tap('.quote113');
 await page.waitForSelector('#review-friends[aria-pressed=true]');
 assert.equal(await page.locator('#review-stream>.review').count(),1);
 await tap('.back');
 await page.waitForSelector('[data-item="adrenalinerush"]');
 await tap('[data-item="adrenalinerush"]');
 await page.waitForSelector('.notes113 li');
 await page.waitForFunction(()=>!document.querySelector('.drink-flight'));
 await shot('again');
 const motions=await page.evaluate(()=>window.cardFlights);
 if(reduced)assert.deepEqual(motions,[]);
 else for(const frames of motions)for(const step of frames)assert(!/scale\([^)]*,/.test(step),'photo changed proportions');
 if(!reduced){
  for(const [hash,sel] of [['sport','#drink-search [data-code="54492653"]'],['lit','#drink-search .preparations .reference']]){
   await page.goto(host+'/?demo=catalogue&as=participant&example='+hash+'#'+hash);
   await page.locator('#launch').waitFor({state:'detached'});
   await page.locator(sel).first().waitFor({state:'attached'});
   if(hash==='lit'){
    await tap('#drink-search .preparations summary');
    assert.equal(await page.locator(sel).count(),2)
   }
   await shot(hash)
  }
 }
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS',width,'direct route, verified data, reviews, friends, related flavours and return')
}
(async()=>{
 const server=await createStage();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const host='http://127.0.0.1:'+server.address().port;
  for(const engine of process.env.CARD_WEBKIT?[chromium,webkit]:[chromium]){
   const b=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH}:{});
   try{
    if(engine===chromium)await run(b,host,390);
    await run(b,host,320)
   }finally{await b.close()}
  }
 }finally{server.close()}
})().catch(err=>{console.error(err);process.exit(1)});
