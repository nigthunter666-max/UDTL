'use strict';
// A full barcode-to-rating journey on a disposable account, including
// the result shown by the app. No production transport is used.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');

async function run(host,engine,width){
 const slowMotion=width===320;
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH}:{});
 try{
  const p=await browser.newPage({viewport:{width,height:slowMotion?568:844},isMobile:true,hasTouch:true,locale:'ru-RU',
   colorScheme:slowMotion?'light':'dark',reducedMotion:slowMotion?'reduce':'no-preference'});
  p.setDefaultTimeout(15500);
  const errors=[];
  let writes=0;
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const request=r.request(),url=new URL(request.url());
   if(url.origin!==host||url.pathname.startsWith('/art/ratings/')){errors.push(url.pathname);return r.abort()}
   if(request.method()==='POST'&&url.pathname.startsWith('/_stage/')){
    const {name,args}=request.postDataJSON();
    const saving=args?.op==='save'||name==='publish-rating';
    if(saving)writes++;
   }
   return r.continue()
  });
  await p.addInitScript(()=>{
   window.buzz=[];
   Object.defineProperty(navigator,'vibrate',{value:n=>{window.buzz.push(n);return true}})
  });
  const click=s=>p.locator(s).first().tap();
  const ready=s=>p.waitForSelector(s);
  await p.goto(host+'/?demo=catalogue#scans');
  await p.locator('#launch').waitFor({state:'detached'});
  await click('.scan-start .scan-button');
  const start=Date.now();
  await p.setInputFiles('#scan-photo','tests/fixtures/4600494223013.png');
  await ready('.product-card');await ready('#cup-smile');
  await p.waitForLoadState('networkidle');
  assert.equal(await p.textContent('.product-card h2'),'Adrenaline Rush');
  const bounds=await p.evaluate(()=>{
   const box=s=>document.querySelector(s).getBoundingClientRect();
   const fit=[...document.querySelectorAll('main,.editor,.grade-panel,.product-card,#scale')].every(e=>e.scrollWidth<=e.clientWidth+1);
   return {fit,top:box('#scale').top,bottom:box('#scale').bottom,edge:Math.min(box('main').bottom,box('#send').top),
    minWidth:box('[data-grade=A]').width,photo:box('.product-card img').height}
  });
  assert(bounds.fit&&bounds.top>=0&&bounds.bottom<=bounds.edge+1,JSON.stringify(bounds));
  assert(bounds.minWidth>=44&&bounds.photo>=110);
  assert.equal(await p.locator('.taste-fields').count(),0);
  assert.match(await p.innerText('#rating-preview'),slowMotion?/\+90 XP/:/\+225 XP · Серия ×1,5/);
  const tapTime=Date.now();
  await p.evaluate(()=>window.buzz.length=0);
  await click('[data-grade=F]');
  assert.deepEqual(await p.evaluate(()=>window.buzz),slowMotion?[]:[6]);
  const letter=()=>p.getAttribute('#scale [aria-pressed=true]','data-grade');
  await p.locator('[data-grade=F]').press('End');assert.equal(await letter(),'S');
  await p.locator('[data-grade=S]').press('ArrowLeft');assert.equal(await letter(),'A');
  assert.deepEqual(await p.evaluate(()=>window.buzz),slowMotion?[]:[6]);
  await p.locator('#scale').evaluate(el=>{
   for(const g of 'BDCFS')el.querySelector('[data-grade="'+g+'"]').click()
  });
  assert.equal(await letter(),'S');
  await p.waitForFunction(()=>document.querySelector('#cup-fruit').getAttribute('stop-color')==='rgb(255,148,174)');
  assert.equal(await p.getAttribute('#gradeGlass','aria-hidden'),'true');
  if(!slowMotion){
   await click('#taste100');
   await require('./scan.cjs').taste(p);
   assert.equal(await p.locator('.taste-choices .filled').count(),10);
   await click('#taste100');
   assert.equal(await p.locator('.taste-fields').count(),0);
   await click('#taste100');
   assert.deepEqual(await p.locator('.taste-choices input:checked').evaluateAll(nodes=>nodes.map(n=>+n.value)),[4,2,5,3]);
   await click('#taste100');await p.fill('#body','Чуть кислее, чем ожидал.');
   assert.match(await p.textContent('#rating-preview'),/\+240 XP/);
  }
  const submitting=Date.now();
  await p.locator('#send').evaluate(el=>{el.click();el.click()});
  await ready('#xp-notice .rating-progress');
  assert.equal(await p.textContent('#xp-notice strong'),slowMotion?'+90 XP':'+240 XP');
  assert.match(await p.textContent('#toast'),/Первая оценка · 100\/100/);
  await ready('.tile');assert.equal(writes,1);
  console.log('PASS',engine.name(),width,'ready (incl. networkidle)',tapTime-start,'ms, save',Date.now()-submitting,'ms');
  await click('.tile');await click('#edit');await ready('.prior-grade strong');
  await click('[data-grade=C]');
  assert.equal(await p.textContent('.prior-grade strong'),'S → C');
  assert.equal(await p.isVisible('#rating-preview'),false);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
}
(async()=>{
 for(const width of [320,390]){
  const server=await createStage({ratingStreak:width===390});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
   const url='http://127.0.0.1:'+server.address().port;
   await run(url,process.env.NARROW?webkit:chromium,width)
  }finally{server.close()}
 }
})().catch(err=>{console.error(err);process.exit(1)})
