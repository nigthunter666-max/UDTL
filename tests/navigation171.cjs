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
   ...(!small&&{userAgent:'Mozilla/5.0 (Linux; Android 13; Mobile; wv) AppleWebKit/537.36 Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36'}),
   colorScheme:small?'light':'dark',locale:'ru-RU',reducedMotion:small?'reduce':'no-preference'});
  const errors=[],requested=[];
  p.on('request',req=>requested.push(new URL(req.url()).pathname));
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(13000);
  await p.route(/^https?:/,async r=>{
   const url=new URL(r.request().url());
   if(url.origin!==host){errors.push(url.origin);return r.abort()}
   // Older WebViews accept light-dark() in variables, then discard the
   // entire fill or shadow when trying to use it. Emulate just the dock.
   if(!small&&r.request().resourceType()==='document'){
    const res=await r.fetch();
    const body=(await res.text()).replace(/#shell nav(>i)?\s*\{[^}]*\}/g,
     rule=>rule.replaceAll('light-dark(','unsupported-palette('));
    return r.fulfill({response:res,body})
   }
   return r.continue()
  });
  const click=s=>p.locator(s).first().tap();
  const wait=s=>p.locator(s).first().waitFor();
  const tab=i=>click('nav [data-tab="'+i+'"]');
  const current=()=>p.getAttribute('nav [aria-current=page]','data-tab');
  const glass=async()=>p.waitForFunction(()=>{
   const pill=document.querySelector('nav > i'),css=getComputedStyle(pill);
   const a=pill.getBoundingClientRect(),b=document.querySelector('nav [aria-current=page]').getBoundingClientRect();
   return a.width>44&&a.height>40&&css.backgroundImage!=='none'&&css.boxShadow!=='none'&&+css.opacity>.95&&
    Math.abs(a.x+a.width/2-b.x-b.width/2)<1.5&&Math.abs(a.y+a.height/2-b.y-b.height/2)<1.5
  });
  const fits=async()=>{
   const clipped=await p.locator('main,nav button,.section-tabs button,.library171 button,.h11-header button,.h11-daily,.h11-title button').evaluateAll(nodes=>
    nodes.filter(el=>!el.closest('[hidden]')).filter(el=>el.scrollWidth>el.clientWidth+1||el.matches('button')&&el.clientHeight<43).map(el=>el.outerHTML.slice(0,95)));
   assert.deepEqual(clipped,[])
  };
  await p.goto(host+'/?demo=passport');
  await p.locator('#launch').waitFor({state:'detached'});
  await wait('.category-row');
  await glass();
  for(const path of ['/scanner/browser.mjs','/workshop/customize.mjs','/workshop/medals.js'])
   assert(!requested.includes(path),'loaded secondary panel at startup: '+path);
  assert(await p.locator('.category-row').first().evaluate(row=>row.getBoundingClientRect().bottom<=row.closest('main').getBoundingClientRect().bottom));
  assert.equal(await p.locator('main [data-club],main [data-open160],main [data-track110]').count(),0);
  assert.deepEqual(await p.locator('nav button').evaluateAll(btns=>btns.map(b=>b.dataset.tab)),['0','1','2','3']);
  await fits();
  await click('#open-picks');await click('#taste11');await wait('#rails140');await click('#from-picks');
  assert.equal(await p.locator('#taste11').evaluate(el=>el===document.activeElement),true);
  await click('#from-gallery');
  assert.equal(await p.locator('#open-picks').evaluate(el=>el===document.activeElement),true);
  await tab(3);await click('[data-pane=collection]');await click('[data-library]');await wait('.journal');
  for(const id of ['favorites','wishlist','history']){
   await click('[data-section-tab='+id+']');
   await wait('[data-section='+id+']');await fits()
  }
  await click('#library-back');await click('[data-pane=overview]');await click('#pass-entry100');await wait('.license100');
  await click('[data-section-tab=stats]');await wait('#period-card');await fits();
  await click('#insights-back');await click('[data-pane=awards]');await click('.level-link');await wait('#gallery-view');
  await click('#history-view');await wait('.award-log');
  // The list of brands is a child of the selected awards tab. The
  // brand back button restores the query before a second Back exits.
  for(const [id,label] of [['history','К истории наград'],['gallery','К медалям']]){
   const top=await p.locator('main').evaluate(el=>{el.scrollTop=32;return el.scrollTop});
   await click('#lines-view');await wait('#peer100');await fits();
   assert.equal(await p.textContent('#back100'),'‹ '+label);
   await p.fill('#line-query','burn');await click('[data-group="1"]');
   await wait('#flavours121');assert.equal(await p.textContent('#back100'),'‹ Линейки');await click('#back100');
   assert.equal(await p.inputValue('#line-query'),'burn');
   await click('#back100');await wait('#'+id+'-view[aria-pressed=true]');
   assert.equal(await current(),'3');
   assert.equal(await p.locator('main').evaluate(el=>el.scrollTop),top);
   assert.equal(await p.evaluate(()=>document.activeElement.id),'lines-view');
   if(id==='history'){
    await wait('.award-log');
    await click('#lines-view');await wait('#line-query');
    await click('#gallery-view');await wait('#award-body')
   }
  }
  console.log('PASS lines restore award tab, scroll, focus and brand search');
  await click('#achievements-back');await click('[data-pane=awards]');await click('#activity-link');await wait('.record-grid');
  await click('.daily-tabs button:nth-child(2)');await wait('.xp-totals');
  await fits();await click('#daily-back');
  await click('[data-pane=overview]');await click('#find-friends');await wait('#people-query');await click('#people-back');
  await fits();
  await tab(3);await click('[data-pane=collection]');await wait('.library171 [data-library=history]');await fits();
  await click('.library171 [data-library=history]');await wait('#library-back');await click('#library-back');
  await wait('.library171 [data-library=history]');assert.equal(await current(),'3');
  await p.goto(host+'/?demo=passport#collections');await p.locator('#launch').waitFor({state:'detached'});
  await wait('#peer100');await click('#back100');await wait('#gallery-view[aria-pressed=true]');
  await click('#achievements-back');await wait('[data-pane=awards][aria-pressed=true]');
  await p.goto(host+'/?demo=passport#club');await click('[data-pane=collection]');await wait('.library171 [data-library=history]');
  await p.locator('#launch').waitFor({state:'detached'});
  await p.evaluate(()=>{for(const t of [3,0,2,0,3])document.querySelector('nav [data-tab="'+t+'"]').click()});
  await click('[data-pane=collection]');await wait('.library171 [data-library=history]');assert.equal(await current(),'3');
  assert.equal(await p.locator('#club-index,nav [data-tab="4"]').count(),0);
  await fits();
  // Switch away before the first import resolves. It must not open over
  // the new tab. A second request uses the module and opens one dialog.
  await tab(2);
  await p.evaluate(()=>{
   document.querySelector('#browse-drinks').click();
   document.querySelector('nav [data-tab="3"]').click()
  });
  await click('[data-pane=collection]');await wait('.library171 [data-library=history]');
  await p.evaluate(()=>import('./scanner/browser.mjs?v=1.11.7'));
  assert.equal(await p.locator('#drink-search').count(),0);
  await tab(2);await click('#browse-drinks');await wait('#drink-search');
  assert.equal(requested.filter(path=>path==='/scanner/browser.mjs').length,1);
  await click('#drink-search .dismiss');await tab(3);await click('[data-pane=collection]');await wait('.library171 [data-library=history]');
  if(!small){
   const cdp=await p.context().newCDPSession(p);
   // WebKit can lose the last event when the touched node disappears.
   // The next isolated drag must work, even across a redundant resize.
   await p.evaluate(()=>{
    const e=new Event('touchstart',{bubbles:true});
    Object.defineProperty(e,'touches',{value:[{identifier:91,clientX:80,clientY:280}]});
    document.querySelector('main').dispatchEvent(e)
   });
   const drag=async(type,tab)=>{
    const r=tab==null?null:await p.locator('nav [data-tab="'+tab+'"]').boundingBox();
    await cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:r?[{id:5,x:r.x+r.width/2,y:r.y+r.height/2}]:[]})
   };
   await drag('Start',3);
   await p.evaluate(()=>dispatchEvent(new Event('resize')));
   // Re-render the same profile while the finger is down, as a late sync can do.
   await p.evaluate(()=>document.querySelector('nav [data-tab="3"]').click());
   await drag('Move',1);
   await p.waitForFunction(()=>{
    const mid=e=>{const r=e.getBoundingClientRect();return r.x+r.width/2};
    const lens=document.querySelector('#indicator');
    return +lens.style.opacity>.95&&Math.abs(mid(lens)-mid(document.querySelector('nav [data-tab="1"]')))<1
   });
   assert.equal(await p.locator('#lensContent svg').first().evaluate(el=>getComputedStyle(el).filter),'none');
   await drag('End');assert.equal(await current(),'1');await glass();
   await drag('Start',1);await drag('Move',3);await drag('Cancel');
   await p.waitForFunction(()=>+document.querySelector('#indicator').style.opacity===0);
   assert.equal(await current(),'1');
   await p.emulateMedia({reducedMotion:'reduce'});
   await p.setViewportSize({width:320,height:640});
   await tab(0);
   // A previous single-row tap must not swallow a tap in the compact layout.
   await cdp.send('Page.setFontSizes',{fontSizes:{standard:20}});
   await tab(3);
   await glass();
   assert.equal(await current(),'3');await click('[data-pane=collection]');await wait('.library171 [data-library=history]');await fits();
   await cdp.send('Page.setFontSizes',{fontSizes:{standard:32}});
   await glass();
   await tab(3);await click('[data-pane=collection]');await wait('.library171 [data-library=history]');await fits();
   console.log('PASS touch during text scaling and 200% sizing')
  }
  assert.deepEqual(errors,[]);
  console.log('PASS personal album, deep link, fast switching and layout')
 }finally{await browser?.close();server.close()}
}
run().catch(e=>{console.error(e);process.exit(1)});
