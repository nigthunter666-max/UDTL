'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {createStage}=require('../tools/staging.cjs');
const compact=process.env.WEBKIT==='1';
(async()=>{
 const server=await createStage();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=compact?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const viewport=compact?{width:320,height:568}:{width:390,height:844};
  const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,locale:'ru-RU',
   colorScheme:compact?'light':'dark',reducedMotion:'no-preference',serviceWorkers:'block'});
  page.setDefaultTimeout(9000);
  const errors=[],scripts=[];
  page.on('pageerror',e=>errors.push(e.message));
  let release;
  const gate=new Promise(resolve=>release=resolve);
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(/\/(studio|three\.min)\.js$/.test(url.pathname)){
    scripts.push(url.pathname);
    await gate
   }
   return route.continue()
  });
  await page.addInitScript(()=>{
   window.warmed=[];
   new MutationObserver(records=>{
    for(const record of records)for(const node of record.addedNodes)
     if(node.tagName==='SCRIPT'&&/\/(studio|three\.min)\.js\?/.test(node.src)&&document.querySelector('#launch'))
      window.warmed.push(new URL(node.src).pathname)
   }).observe(document,{childList:true,subtree:true})
  });
  const click=sel=>page.locator(sel).first().evaluate(b=>b.click());
  const tab=i=>click('nav [data-tab="'+i+'"]');
  const settled=()=>page.waitForFunction(()=>!document.querySelector('.drink-flight,.motion-layer:not([hidden])'));
  await page.goto(origin+'/?demo=passport&as=participant',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#home100');
  await page.locator('#launch').waitFor({state:'detached'});
  await tab(1);
  await page.locator('#query').focus();
  // The tabs work even if both files are still in flight.
  assert.deepEqual(await page.evaluate(()=>window.warmed.sort()),['/workshop/studio.js','/workshop/three.min.js']);
  assert.equal(await page.evaluate(()=>typeof THREE),'undefined');
  release();
  await page.waitForFunction(()=>typeof THREE!=='undefined'&&typeof cupStudio!=='undefined');
  await page.setViewportSize({...viewport,height:viewport.height-200});
  await page.waitForSelector('#shell.typing');
  await page.locator('#query').blur();
  await page.setViewportSize(viewport);
  await page.waitForSelector('#shell:not(.typing)');
  const top=await page.locator('main').evaluate(el=>{el.scrollTop=150;return el.scrollTop});
  assert(top>0);
  await tab(3);await tab(0);await tab(1);
  assert(Math.abs(await page.locator('main').evaluate(el=>el.scrollTop)-top)<=1);
  await page.locator('main [data-cat]').first().scrollIntoViewIfNeeded();
  await click('main [data-cat]');
  await page.waitForFunction(()=>document.querySelector('.tile img')?.naturalWidth>0);
  await settled();
  await page.locator('.tile').first().scrollIntoViewIfNeeded();
  const loop=()=>page.evaluate(()=>{
   const row=document.querySelector('.tile'),id=row.dataset.item,main=document.querySelector('main');
   const start=main.scrollTop;
   row.click();
   const layers=()=>Array.from(document.querySelectorAll('.drink-flight'));
   const forward=layers().length,photo=!!document.querySelector('img.drink-flight');
   document.querySelector('#to-board').click();
   return {forward,photo,back:layers().length,inert:layers().every(el=>el.inert&&getComputedStyle(el).pointerEvents==='none'),
    focus:document.activeElement?.dataset.item===id,shift:Math.abs(start-main.scrollTop)}
  });
  const first=await loop();
  assert(first.forward>0&&first.back>0&&first.inert&&first.focus&&first.shift<=1,JSON.stringify(first));
  if(!compact)assert(first.photo);
  await settled();
  await click('.tile');
  await click('#raw-score');
  await page.waitForSelector('#score-guide[open]');
  await page.keyboard.press('Escape');
  await page.locator('#score-guide').waitFor({state:'detached'});
  await click('#to-board');
  await settled();
  await page.emulateMedia({reducedMotion:'reduce'});
  const quiet=await loop();
  assert.equal(quiet.forward+quiet.back,0);
  assert(quiet.focus);
  await tab(3);
  assert.equal(scripts.length,2);
  await page.locator('.p19-card button.cup-badge').first().dispatchEvent('pointerdown',
   {pointerType:'touch',pointerId:6,button:0,isPrimary:true});
  await page.waitForFunction(()=>[...document.scripts].filter(s=>/\/(studio|three\.min)\.js\?/.test(s.src)).length===2);
  await page.waitForLoadState('networkidle');
  assert.equal(new Set(scripts).size,2);
  assert.equal(scripts.length,2);
  assert.equal(await page.locator('.cup-dialog').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS keyboard, scroll, interrupted card return, focus, reduced motion and nonblocking splash 3D preload');
 }finally{await browser.close();server.close()}
})().catch(err=>{console.error(err);process.exit(1)})
