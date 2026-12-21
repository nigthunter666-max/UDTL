// Isolated accounts and a local catalogue. No analytics, real scans or writes.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const {createStage}=require('../tools/staging.cjs');

async function visit(host,engine){
 const small=engine===webkit;
 const browser=await engine.launch({executablePath:small?engine.executablePath():process.env.CHROMIUM_PATH});
 try{
  const p=await browser.newPage({viewport:small?{width:320,height:590}:{width:390,height:844},isMobile:true,
   colorScheme:small?'light':'dark',locale:'ru-RU',serviceWorkers:'block',reducedMotion:small?'reduce':'no-preference',hasTouch:true});
  p.setDefaultTimeout(16000);
  const errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  await p.route(/^https?:/,r=>{
   if(new URL(r.request().url()).origin===host)return r.continue();
   errors.push('outbound');return r.abort()
  });
  const click=s=>p.locator(s).first().click(),tab=i=>click('nav [data-tab="'+i+'"]');
  async function go(demo){
   await p.goto(host+'/?demo='+demo);
   await p.locator('#launch').waitFor({state:'detached'});
   await p.waitForSelector('nav [data-tab]')
  }
  async function shot(id){
   await p.waitForTimeout(process.env.CAPTURE?550:75);
   const spill=await p.evaluate(()=>Array.from(document.querySelectorAll('main,dialog[open],.line140,.stats140,.date140,.active140,.target140,.estimate140,.pick140'))
    .filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.id||x.className));
   if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+engine.name()+'-'+id+'.png'});
   assert.deepEqual(spill,[],id);console.log('PASS',engine.name(),id)
  }
  await go('discovery');await click('#open-picks');await click('#taste11');await p.waitForSelector('#choice-peers .choice');
  await click('.preferences140 summary');await click('[data-prefer="Тропики"]');
  await p.waitForSelector('[data-prefer="Тропики"][aria-pressed=true]');
  await p.waitForSelector('#choice-peers .choice');
  await shot('taste');
  const first=await p.locator('#choice-top .choice b').first().textContent();
  await click('#choice-top [data-ignore]');await p.waitForSelector('#undo140');
  await go('discovery');await click('#open-picks');await click('#taste11');await p.waitForSelector('#choice-peers .choice');
  assert(!(await p.locator('.choice b').allTextContents()).includes(first));
  assert.equal(await p.getAttribute('[data-prefer="Тропики"]','aria-pressed'),'true');
  await click('#undo140');await p.waitForSelector('#choice-peers .choice');
  assert((await p.locator('.choice b').allTextContents()).includes(first));
  await click('#choice-top .choice');await p.waitForSelector('.estimate140');
  await shot('forecast');
  await go('passport');await tab(1);
  await p.fill('#query','Монстр');
  await p.waitForSelector('#matches .line140');
  assert.match(await p.textContent('#matches .line140'),/Monster Energy.*из/);
  await shot('results');
  await click('#matches .line140');await p.waitForSelector('.stats140');
  await shot('brand');
  await tab(2);await click('#browse-drinks');
  await p.fill('#drink-search input','Monster Energy');await p.waitForSelector('#drink-search .line140');
  await shot('catalogue');
  await click('[data-tune]');await p.selectOption('#filters140 [name=brand]','Monster Energy');
  await p.selectOption('#filters140 [name=taste]','Тропики');
  await p.selectOption('#filters140 [name=sugar]','zero');
  await shot('filters');
  await click('#filters140 button[type=submit]');
  assert.match(await p.textContent('#drink-search .active140'),/Monster Energy · Тропики · Без сахара/);
  await p.waitForFunction(()=>!document.querySelector('#drink-search .picker-list[aria-busy]'));
  await shot('filtered');
  await go('passport');await tab(3);await click('[data-pane=awards]');await click('.level-link');await click('#history-view');
  await click('#dates140 summary');await p.waitForSelector('.date140 time[datetime]');
  await shot('history');
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
(async()=>{
 const app=await createStage();app.listen(0,'127.0.0.1');await once(app,'listening');
 try{
  const host='http://127.0.0.1:'+app.address().port;
  await visit(host,process.env.NARROW?webkit:chromium)
 }finally{app.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
