'use strict';
// A single local demo session exercises every entry without touching real accounts.
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');

async function run(){
 const small=process.env.NARROW==='1',engine=small?webkit:chromium;
 const server=await createStage();
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const host='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await engine.launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
  const p=await browser.newPage({viewport:small?{width:320,height:640}:{width:390,height:844},hasTouch:true,isMobile:true,
   colorScheme:small?'light':'dark',locale:'ru-RU',reducedMotion:small?'reduce':'no-preference'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(13000);
  await p.route(/^https?:/,r=>{
   const url=new URL(r.request().url());
   if(url.origin!==host){errors.push(url.origin);return r.abort()}
   return r.continue()
  });
  const click=s=>p.locator(s).first().tap();
  const wait=s=>p.locator(s).first().waitFor();
  const tab=i=>click('nav [data-tab="'+i+'"]');
  const current=()=>p.getAttribute('nav [aria-current=page]','data-tab');
  const fits=async()=>{
   const clipped=await p.locator('main,nav button,.section-tabs button,.library171 button,.summary171 button').evaluateAll(nodes=>
    nodes.filter(el=>el.scrollWidth>el.clientWidth+1||el.matches('button')&&el.clientHeight<43).map(el=>el.outerHTML.slice(0,95)));
   assert.deepEqual(clipped,[])
  };
  await p.goto(host+'/?demo=passport');
  await p.locator('#launch').waitFor({state:'detached'});
  await wait('.category-row');
  assert(await p.locator('.category-row').first().evaluate(row=>row.getBoundingClientRect().bottom<=row.closest('main').getBoundingClientRect().bottom));
  assert.equal(await p.locator('main [data-club],main [data-open160],main [data-track110]').count(),0);
  assert.deepEqual(await p.locator('nav button').evaluateAll(btns=>btns.map(b=>b.dataset.tab)),['0','1','2','3']);
  await fits();
  await click('#picks-entry');await wait('#rails140');await click('#from-picks');
  assert.equal(await p.locator('#picks-entry').evaluate(el=>el===document.activeElement),true);
  await tab(3);await click('[data-library]');await wait('.journal');
  for(const id of ['favorites','wishlist','history']){
   await click('[data-section-tab='+id+']');
   await wait('[data-section='+id+']');await fits()
  }
  await click('#library-back');await click('#pass-entry100');await wait('.license100');
  await click('[data-section-tab=stats]');await wait('#period-card');await fits();
  await click('#insights-back');await click('.level-link');await wait('#gallery-view');
  await click('#history-view');await wait('.award-log');
  await click('#lines-view');await wait('#line-query');await fits();
  await click('#gallery-view');await wait('#award-body');
  await click('#achievements-back');await click('#activity-link');await wait('.record-grid');
  await click('.daily-tabs button:nth-child(2)');await wait('.xp-totals');
  await fits();await click('#daily-back');
  await click('#find-friends');await wait('#people-query');await click('#people-back');
  await fits();
  await tab(3);await wait('#my-cards');await fits();
  await click('#my-cards');await wait('#cards170 .card170');await click('#cards170 .dismiss');
  await p.locator('#cards170').waitFor({state:'detached'});assert.equal(await current(),'3');
  await p.goto(host+'/?demo=passport#club');await wait('#my-cards');
  await p.locator('#launch').waitFor({state:'detached'});
  await p.evaluate(()=>{for(const t of [3,0,2,0,3])document.querySelector('nav [data-tab="'+t+'"]').click()});
  await wait('#my-cards');assert.equal(await current(),'3');
  assert.equal(await p.locator('#club-index,nav [data-tab="4"]').count(),0);
  await fits();
  if(!small){
   const cdp=await p.context().newCDPSession(p);
   await p.emulateMedia({reducedMotion:'reduce'});
   await p.setViewportSize({width:320,height:640});
   await tab(0);
   // A previous single-row tap must not swallow a tap in the compact layout.
   await cdp.send('Page.setFontSizes',{fontSizes:{standard:20}});
   await tab(3);
   assert.equal(await current(),'3');await wait('#my-cards');await fits();
   await cdp.send('Page.setFontSizes',{fontSizes:{standard:32}});
   await tab(3);await wait('#my-cards');await fits();
   console.log('PASS touch during text scaling and 200% sizing')
  }
  assert.deepEqual(errors,[]);
  console.log('PASS personal album, deep link, fast switching and layout')
 }finally{await browser?.close();server.close()}
}
run().catch(e=>{console.error(e);process.exit(1)});
