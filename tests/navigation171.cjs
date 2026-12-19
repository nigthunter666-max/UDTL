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
   const clipped=await p.locator('main,nav button,#club-index,[data-club],.library171 button,.summary171 button').evaluateAll(nodes=>
    nodes.filter(el=>el.scrollWidth>el.clientWidth+1||el.matches('button')&&el.clientHeight<43).map(el=>el.outerHTML.slice(0,95)));
   assert.deepEqual(clipped,[])
  };
  await p.goto(host+'/?demo=passport');
  await p.locator('#launch').waitFor({state:'detached'});
  await wait('.category-row');
  assert(await p.locator('.category-row').first().evaluate(row=>row.getBoundingClientRect().bottom<=row.closest('main').getBoundingClientRect().bottom));
  assert.equal(await p.locator('main [data-club],main [data-open160],main [data-track110]').count(),0);
  assert.deepEqual(await p.locator('nav button').evaluateAll(btns=>btns.map(b=>b.dataset.tab)),['0','1','2','4','3']);
  await fits();
  await click('#picks-entry');await wait('#rails140');await click('#from-picks');
  assert.equal(await p.locator('#picks-entry').evaluate(el=>el===document.activeElement),true);
  await tab(4);await wait('#club-index');
  assert.deepEqual(await p.locator('#club-index h2').allTextContents(),['Игры и соревнования','Коллекции','Общение','Активность']);
  assert.equal(await p.locator('[data-club]').count(),16);
  console.log('PASS ranking and order');
  const targets={
   guess:['#play99 [data-quiz],#play99 button','#back99'],
   duel:['.daily-tabs button:nth-child(4)[aria-pressed=true]','#daily-back'],
   league:['.match160','#back160'],season160:['.season160','#back160'],
   cards:['#cards170 .card170','#cards170 .dismiss'],
   collections:['#peer100','#back100'],awards:['#gallery-view','#achievements-back'],
   collectors:['.rank110','#back100'],friends:['#find-friends','#club-friends-back'],
   feed:['#activity #feed-filter','#club-feed-back'],social:['.post160','#back160'],
   together:['#book100 [data-person]','#back100'],
   calendar:['.daily-tabs button:nth-child(1)[aria-pressed=true]','#daily-back'],
   race:['.daily-tabs button:nth-child(2)[aria-pressed=true]','#daily-back'],
   week:['.daily-tabs button:nth-child(3)[aria-pressed=true]','#daily-back'],replay:['.story160','#back160']
  };
  for(const [key,[screen,back]] of Object.entries(targets)){
   const selector='[data-club="'+key+'"]';
   await click(selector);await wait(screen);
   assert.equal(await current(),'4',key);
   if(key==='friends'){
    await click('#find-friends');await wait('#people-query');await click('#people-back');await wait('#find-friends')
   }
   if(key==='feed'){
    await click('[data-feed-scope=all]');await wait('#club-feed-back')
   }
   await click(back);
   if(key==='cards')await p.locator('#cards170').waitFor({state:'detached'});
   await wait(selector);
   assert.equal(await current(),'4');
   assert.equal(await p.locator(selector).evaluate(el=>el===document.activeElement),true,key+' restores focus');
   console.log('PASS',key)
  }
  await fits();
  await tab(3);await wait('#my-cards');await fits();
  await click('#my-cards');await wait('#cards170 .card170');await click('#cards170 .dismiss');
  await p.locator('#cards170').waitFor({state:'detached'});assert.equal(await current(),'3');
  await p.goto(host+'/?demo=passport#club');await wait('#club-index');
  await p.evaluate(()=>{for(const t of [3,0,4,0,4])document.querySelector('nav [data-tab="'+t+'"]').click()});
  await wait('#club-index [data-track110]');
  assert.equal(await p.locator('#club-index').count(),1);
  assert.equal(await current(),'4');
  await fits();
  if(!small){
   const cdp=await p.context().newCDPSession(p);
   await p.emulateMedia({reducedMotion:'reduce'});
   await p.setViewportSize({width:320,height:640});
   await tab(0);
   // A previous single-row tap must not swallow a tap in the compact layout.
   await cdp.send('Page.setFontSizes',{fontSizes:{standard:20}});
   await tab(4);
   assert.equal(await current(),'4');await wait('#club-index');await fits();
   await cdp.send('Page.setFontSizes',{fontSizes:{standard:32}});
   await tab(3);await wait('#my-cards');await fits();
   console.log('PASS touch during text scaling and 200% sizing')
  }
  assert.deepEqual(errors,[]);
  console.log('PASS personal album, deep link, fast switching and layout')
 }finally{await browser?.close();server.close()}
}
run().catch(e=>{console.error(e);process.exit(1)});
