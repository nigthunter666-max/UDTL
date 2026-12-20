// Exercise real buttons on the local staging fixture. No device permissions.
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const {createStage}=require('../tools/staging.cjs');

async function run(){
 const narrow=process.env.NARROW==='1',engine=narrow?webkit:chromium;
 const server=await createStage();
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const host='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await engine.launch({executablePath:narrow?webkit.executablePath():process.env.CHROMIUM_PATH});
  const width=narrow?320:390,errors=[];
  const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width,height:narrow?645:844},
   reducedMotion:'no-preference',colorScheme:narrow?'light':'dark'});
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,route=>{
   if(new URL(route.request().url()).origin===host)return route.continue();
   errors.push('external request');return route.abort()
  });
  const go=async path=>{
   await page.goto(host+path);
   await page.locator('#launch').waitFor({state:'detached'});
   await page.waitForFunction(()=>!document.querySelector('main').getAnimations().length)
  };
  await go('/?demo=passport#scans');
  const scan=page.locator('.scan-start .scan-button');
  const box=await scan.boundingBox(),x=box.x+box.width*.26,y=box.y+box.height/2;
  const right=box.x+box.width*.78;
  const light=page.locator('.liquid-light');
  const resting=async()=>{
   await light.waitFor({state:'detached'});
   assert.equal(await scan.evaluate(el=>el.style.scale+el.style.translate),'')
  };
  const drag=async()=>{
   await page.mouse.move(x,y);await page.mouse.down();
   await light.waitFor();
   // Pointer events can be coalesced until the next display frame in WebKit.
   // Observe the spot on each side, independently of the scale animation.
   const spotAt=side=>page.waitForFunction(({side,w})=>{
    const spot=document.querySelector('.liquid-light span');
    if(!spot?.style.transform)return false;
    const x=new DOMMatrixReadOnly(spot.style.transform).m41/w;
    return side==='left'?x<.4:x>.65&&spot.closest('button').getBoundingClientRect().width>w+3
   },{side,w:box.width});
   await spotAt('left');
   await page.mouse.move(right,y-2,{steps:4});
   await spotAt('right');
   assert.equal(await light.getAttribute('aria-hidden'),'true');
   assert.equal(await page.locator('main').evaluate(el=>el.style.transform),'');
   const rect=await scan.boundingBox();
   assert.ok(rect.x>=0&&rect.x+rect.width<=width,'held within viewport')
  };
  await drag();
  await page.mouse.move(x,5);await page.mouse.up();
  await resting();
  assert.equal(await page.locator('#scanner').count(),0);
  await drag();
  await page.emulateMedia({reducedMotion:'reduce'});await resting();
  await page.mouse.move(x,5);await page.mouse.up();
  await page.mouse.move(x,y);await page.mouse.down();
  assert.equal(await light.count(),0);
  await page.mouse.move(x,5);await page.mouse.up();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.click('#browse-drinks');
  await page.waitForSelector('#drink-search[open]');
  await page.keyboard.press('Escape');
  await page.locator('#drink-search').waitFor({state:'detached'});
  await page.locator('nav [data-tab="3"]').tap();
  await page.locator('.p19-gear').tap();
  await page.locator('#theme').tap();
  const auto=page.locator('[data-theme-mode="system"]');
  await auto.waitFor();
  const initial=await auto.getAttribute('aria-pressed');
  await auto.evaluate(el=>{el.click();el.click()});
  assert.equal(await auto.getAttribute('aria-pressed'),initial);
  await auto.press('Space');
  assert.notEqual(await auto.getAttribute('aria-pressed'),initial);
  assert.equal(await auto.evaluate(el=>getComputedStyle(el.querySelector('.theme-auto'),'::before').transitionDuration),'0s');
  await page.keyboard.press('Escape');
  await page.locator('#theme-picker').waitFor({state:'detached'});
  if(!narrow){
   const session=await page.context().newCDPSession(page);
   const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:x==null?[]:[{x,y,id:0}]});
   await go('/index.html?demo=passport#sample');
   await page.locator('#edit').tap();await page.locator('[data-grade=A]').tap();
   const send=page.locator('#send');
   await send.waitFor();
   const r=await send.boundingBox(),h=r.y+r.height/2;
   for(let i=0;i<3;i++){
    await touch('Start',85,h);await touch('Move',260,h);
    await touch('Cancel')
   }
   await light.waitFor({state:'detached'});
   assert.equal(await send.textContent(),'Сохранить оценку · A');
   assert.equal(await page.getAttribute('nav [aria-current=page]','data-tab'),'2');
   await send.tap();await page.waitForSelector('.drink-info');
   await go('/index.html?demo=medals#medals');
   const medal=page.locator('#medal-model[data-side=front]');
   await medal.waitFor();
   const bounds=await medal.boundingBox(),pixels=()=>medal.evaluate(c=>c.toDataURL());
   const front=await pixels();
   await touch('Start',bounds.x+.72*bounds.width,bounds.y+.35*bounds.height);
   await page.waitForFunction(before=>document.querySelector('#medal-model').toDataURL()!==before,front);
   await touch('Cancel');
   await page.waitForFunction(before=>document.querySelector('#medal-model').toDataURL()===before,front)
  }
  assert.deepEqual(errors,[]);
  console.log('PASS Liquid',engine.name(),width,'press, drag, cancellation, focus, switches and motion preference')
 }finally{await browser?.close();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
