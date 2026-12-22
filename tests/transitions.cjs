// Playwright, test-only RPCs and the production motion code. Sample animations
// on the same task as the action so busy runners cannot miss short transitions.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other}=require('./ratings.cjs');
async function check(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,[tea,other,{...other,name:'С молоком'}]);
 // A click can arrive after the OS preference flips but before the
 // client's own MediaQueryList change listener. Register an earlier
 // observer at document start and a later one once the client is ready.
 if(width===900){
  await p.addInitScript(()=>{
   const query='(prefers-reduced-motion: reduce)';
   window.motionSamples=[];
   window.sampleScope=()=>{
    const active=document.querySelector('[data-scope][aria-pressed=true]');
    motionSamples.push([active.dataset.scope,!!active.querySelector('.moving-pill'),
     !!document.querySelector('.motion-layer:not([hidden])'),
     document.querySelector('.rank-stream').getAnimations().length>0])
   };
   matchMedia(query).addEventListener('change',event=>{
    document.querySelector('[data-scope="'+(event.matches?'0':'1')+'"]').click();
    sampleScope()
   },{once:true})
  });
  await p.reload();await p.waitForSelector('[data-scope]');
  await p.locator('#launch').waitFor({state:'detached'});
  await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',sampleScope,{once:true}));
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.waitForFunction(()=>motionSamples.length===2);
  assert.deepEqual(await p.evaluate(()=>motionSamples),[['1',true,true,true],['1',true,true,true]]);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.waitForFunction(()=>!document.querySelector('.moving-pill,.motion-layer:not([hidden])'));
  await p.click('[data-scope="0"]')
 }
 // The client caches the preference for the duration of each gesture.
 // Register after the client, before emulation. Frame counts alone do not prove delivery.
 const preference=async reducedMotion=>{
  const ready=await p.evaluateHandle(reduce=>{
   const query=matchMedia('(prefers-reduced-motion: reduce)');
   const state={delivered:query.matches===reduce,query,reduce};
   if(!state.delivered)query.addEventListener('change',event=>{
    state.delivered=event.matches===reduce
   },{once:true});
   return state
  },reducedMotion==='reduce');
  try{
   await p.emulateMedia({reducedMotion});
   await p.waitForFunction(state=>state.delivered&&state.query.matches===state.reduce,ready,{timeout:5000});
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  }finally{await ready.dispose()}
 };
 await preference('no-preference');
 const settle=()=>p.waitForFunction(()=>!document.querySelector('.motion-layer:not([hidden]),.moving-pill')&&
   !document.querySelector('main').getAnimations({subtree:true}).some(a=>a.playState==='running'&&a.effect.getTiming().iterations===1));
 const switchTo=async(selector,region)=>{
  const state=await p.evaluate(({selector,region})=>{
   const target=document.querySelector(selector);
   const from=target.closest('.scope').querySelector('[aria-pressed=true]').getBoundingClientRect();
   const top=document.querySelector('h1').getBoundingClientRect().top;
   target.click();
   const pressed=document.querySelector(selector),marker=pressed.querySelector('.moving-pill');
   const span=document.querySelector(region);
   const layer=document.querySelector('.motion-layer');
   return [pressed.getAttribute('aria-pressed'),document.activeElement===pressed,
    marker?.getAnimations().length,marker&&Math.abs(marker.getBoundingClientRect().left-from.left)<2,
    span.getAnimations().length>0,!!layer?.inert&&!layer.hidden&&layer.getAttribute('aria-hidden')==='true',
    document.querySelector('h1').getBoundingClientRect().top===top,
    document.querySelectorAll('main').length]
  },{selector,region});
  assert.deepEqual(state,['true',true,1,true,true,true,true,1],selector);
  await settle();
  assert.ok(await p.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 };
 // Sample artwork synchronously and interrupt it by changing the OS preference.
 const openBoard=()=>p.evaluate(()=>{
  document.querySelector('main [data-cat]').click();
  const el=document.querySelector('main .board-heading .category-still');
  return el.getAnimations().map(a=>a.animationName)
 });
 await settle();
 assert.deepEqual(await openBoard(),['board-art']);
 await preference('reduce');await settle();
 assert.equal(await p.locator('.board-heading .category-still').evaluate(el=>getComputedStyle(el).transform),'none');
 await p.click('#to-rank');
 assert.deepEqual(await openBoard(),[]);
 await p.click('#to-rank');
 // Back restores the category in view. Start the fixed-header checks at the top.
 await p.locator('main').evaluate(el=>el.scrollTop=0);await settle();
 await preference('no-preference');
 await switchTo('[data-scope="1"]','.rank-stream');
 await switchTo('[data-scope="0"]','.rank-stream');
 await switchTo('[data-rank-view="drinks"]','.rank-stream');
 await switchTo('[data-rank-view="friends"]','.rank-stream');
 await switchTo('[data-feed-scope="friends"]','.feed-list');
 await switchTo('[data-feed-scope="all"]','.feed-list');
 await switchTo('[data-rank-view="categories"]','.rank-stream');
 // Interrupt both controls, then cancel halfway through a page drag.
 await p.evaluate(()=>{
  for(const s of ['1','0','1'])document.querySelector('[data-scope="'+s+'"]').click()
 });
 await settle();
 assert.equal(await p.getAttribute('[data-scope="1"]','aria-pressed'),'true');
 const cdp=await p.context().newCDPSession(p);
 // The photo labels and text inputs in the editor intentionally own their touches.
 const box=await p.locator('main').boundingBox();
 const y=box.y+30;
 const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,
  touchPoints:x===undefined?[]:[{x,y,id:0}]});
 const gesture=async(cancel,forward=true)=>{
  const source=await p.getAttribute('nav [aria-current=page]','data-tab');
  const x=box.x+box.width*(forward ? .82 : .18);
  await touch('Start',x);await touch('Move',box.x+box.width*.47);
  assert.equal(await p.locator('.motion-layer:not([hidden])').count(),1);
  assert.equal(await p.getAttribute('nav [aria-current=page]','data-tab'),source);
  await touch(cancel?'Cancel':'End');await settle();
  const order=['0','1','2','3'];
  assert.equal(await p.getAttribute('nav [aria-current=page]','data-tab'),order[order.indexOf(source)+(cancel?0:forward?1:-1)]);
  assert.equal(await p.locator('main').evaluate(el=>getComputedStyle(el).transform),'none')
 };
 await gesture(true);await gesture(false);
 await p.fill('#query','чай');await p.locator('#query').blur();
 await gesture(true,false);await gesture(false);
 await p.click('.scan-start button');await require('./scan.cjs').scan(p,tea);
 await p.fill('#body','Матча');await p.locator('#body').blur();
 // Keep the gesture on the heading. Scrolling to the review field can put
 // a taste radio or the grade slider at this screen coordinate.
 await p.locator('main').evaluate(el=>el.scrollTop=0);await settle();
 await gesture(true);await gesture(false);await p.waitForSelector('#buildTag');
 await gesture(false,false);
 await require('./scan.cjs').resume(p);await settle();
 assert.equal(await p.inputValue('#body'),'Матча');
 await gesture(false,false);
 assert.equal(await p.inputValue('#query'),'чай');
 await tab(3);await settle();
 await p.click('[data-library=history]');await settle();
 await switchTo('[data-journal=timeline]','.journal-stream');
 await p.evaluate(()=>document.querySelector('[data-journal=current]').click());
 await preference('reduce');await settle();
 assert.equal(await p.evaluate(()=>{
  document.querySelector('[data-journal=timeline]').click();
  return !!document.querySelector('.moving-pill,.motion-layer:not([hidden])')||
   document.querySelector('.journal-stream').getAnimations().length!==0
 }),false);
 await preference('no-preference');
 await p.press('nav [data-tab="1"]','Enter');
 assert.equal(await p.evaluate(()=>document.activeElement===document.querySelector('main h1')),true);
 assert.equal(await p.evaluate(()=>document.querySelector('main').getAnimations().some(animation=>
  animation.effect.getKeyframes().some(frame=>frame.transform))),false);
 assert.equal(await p.locator('.motion-layer:not([hidden])').count(),0);
 await p.evaluate(()=>{document.querySelector('nav [data-tab="0"]').click();window.authEvent('SIGNED_OUT')});
 assert.equal(await p.locator('.motion-layer,#shell').count(),0);
 assert.deepEqual(errors,[]);
 await p.close();console.log('PASS',width,'scoped motion, interruptions, inert previews, swipes, drafts, reduced motion and logout')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{for(const width of [320,390,900])await check(browser,width)}finally{await browser.close()}
})().catch(err=>{console.error(err.message.slice(0,480),err.stack?.split('\n').slice(-5));process.exitCode=1});
