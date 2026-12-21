// Run against the local session server only. No account tokens, screenshots or network traffic leave the sandbox.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const {once}=require('node:events');
async function run(){
 const app=process.env.LOCAL_COMPARE_PORT?null:await createStage({legacyProfile:true});
 if(app){app.listen(0,'127.0.0.1');await once(app,'listening')}
 const host='http://127.0.0.1:'+(app?.address().port||Number(process.env.LOCAL_COMPARE_PORT));
 const narrow=process.env.NARROW==='1',prior=process.env.PRIOR==='1';
 const base=host+(prior?'/before':'')+'/index.html?v='+(prior?'0.94.0':'1.10.14')+'&demo=medals&layout=classic';
 const b=await (narrow?webkit:chromium).launch({executablePath:narrow?webkit.executablePath():process.env.CHROMIUM_PATH});
 const p=await b.newPage({viewport:narrow?{width:320,height:589}:{width:390,height:844},deviceScaleFactor:narrow?1:2,isMobile:true,hasTouch:true,reducedMotion:narrow?'reduce':'no-preference',colorScheme:narrow?'light':'dark',locale:'ru-RU',serviceWorkers:'block'});
 const errors=[];p.setDefaultTimeout(13000);
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.route(/^https?:/,r=>{if(new URL(r.request().url()).origin!==host){errors.push('outbound');return r.abort()}return r.continue()});
 await p.addInitScript(()=>{
  window.requests=0;
  Object.defineProperty(window,'DeviceOrientationEvent',{value:{
   requestPermission:async()=>++window.requests===1?'granted':'denied'
  }})
 });
 const wait=ms=>p.waitForTimeout(ms),click=s=>p.locator(s).first().click();
 async function go(url){
  await p.goto(url);await p.locator('#launch').waitFor({state:'detached'})
 }
 async function snap(key){
  if(!process.env.CAPTURE)return;
  await wait(450);
  await p.screenshot({path:process.env.CAPTURE+'/'+(prior?'old-':'new-')+key+'.png'})
 }
 const model=p.locator('#medal-model'),dialog=p.locator('#medal-dialog');
 const dismiss=async()=>{await click('#medal-dialog .dismiss');await dialog.waitFor({state:'detached'})};
 const pixelKey=async()=>{
  await wait(170);
  return model.evaluate(c=>c.toDataURL().slice(-11000))
 };
 try{
  await go(base+(prior?'#photos':'#medals'));
  if(!prior){
   await dialog.waitFor();
   assert.equal(await dialog.locator('header b').textContent(),'Новая медаль');
   if(narrow)assert.equal(await dialog.locator('.spark').count(),0);
   await p.waitForSelector('#medal-model[data-side=front]');
   assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.scrollHeight<=d.clientHeight+1),'clipped controls');
   assert.equal(await dialog.locator('[data-choose]').count(),5);
   assert.equal(await p.textContent('#medal-name'),'Мастер каталога');
   await snap('viewer');
   const fullWidth=await model.evaluate(c=>c.width);
   const aligned=async side=>p.waitForSelector('#medal-model[data-side="'+side+'"]');
   await aligned('front');
   assert.equal(await dialog.locator('#medal-tilt,#medal-flip,.mint-tools').count(),0);
   // The solid wall adds the same thickness in front and behind 90°.
   // Sample the centre line where the old rear projection left a gap.
   await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=c.height=422;
    const ctx=c.getContext('2d',{willReadFrequently:true});
    for(const n of [1,5,10,25,50])for(const angle of [78,90,102,-78,-90,-102]){
     UDTLMedals.draw(c,n,angle*Math.PI/180);
     const row=ctx.getImageData(0,211,422,1).data;
     let first=-1,last=-1,solid=0;
     for(let i=0;i<422;i++)if(row[i*4+3]>100){
      if(first===-1)first=i;
      last=i;solid++
     }
     if(solid<(Math.abs(angle)===90?32:94)||solid!==last-first+1)throw Error('rim '+[n,angle,solid,first,last])
    }
   });
   const front=await pixelKey();
   await model.tap();await aligned('back');
   const back=await pixelKey();
   assert(front!==back,'tap shows reverse');await snap('reverse');
   await model.press('ArrowLeft');await aligned('front');
   assert(front===await pixelKey(),'keyboard rotation');
   await model.press('Home');
   const r=await model.boundingBox(),x=r.x+r.width*.5,y=r.y+r.height*.5;
   async function drag(dx,dy,side,first=false){
    const from=x-dx/2;
    await p.mouse.move(from,y);await p.mouse.down();
    await p.mouse.move(from+dx,y+dy,{steps:7});await wait(180);
    assert.equal(await model.getAttribute('data-side'),'moving');
    if(first){
     assert(front!==await pixelKey(),'manual rotation');
     if(!narrow)assert((await model.evaluate(c=>c.width))<fullWidth,'Use fewer pixels while moving');
     await snap('edge')
    }
    await p.mouse.up();await p.mouse.move(1,1);
    await aligned(side);
    assert((side==='front'?front:back)===await pixelKey(),'must level both axes on '+side)
    assert.equal(await model.evaluate(c=>c.width),fullWidth,'Restore full detail at rest')
   }
   await drag(65,-32,'front',true);
   await drag(156,15,'back');
   await drag(-74,24,'back');
   await drag(-163,-14,'front');
   if(!narrow){
    // Catch the spin and release it vertically. A cancelled gesture also
    // has to settle square to a face instead of staying on the edge.
    await model.tap();
    await model.evaluate(c=>c.addEventListener('pointerdown',e=>{window.held=e.pointerId},{once:true}));
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y-38,{steps:4});
    await model.evaluate(c=>c.releasePointerCapture(window.held));
    await p.mouse.move(x,y-48);
    await p.waitForSelector('#medal-model:not([data-side=moving])');
    await p.mouse.up();
    await model.press('Home')
   }
   assert.equal(await p.evaluate(()=>window.requests),0);
   const hold=async()=>{await p.mouse.move(x,y);await p.mouse.down();await wait(545);await p.mouse.up()};
   await hold();
   if(narrow)assert.equal(await p.evaluate(()=>window.requests),0);
   else{
    assert.equal(await p.evaluate(()=>window.requests),1);
    const still=await pixelKey();
    await p.evaluate(()=>{for(const gamma of [0,20])dispatchEvent(Object.assign(new Event('deviceorientation'),{beta:35,gamma}))});
    assert(still!==await pixelKey(),'tilt must move the reflection');
    await dismiss();await click('[data-goal="50"]');await hold();
    assert.equal(await p.evaluate(()=>window.requests),2);
    await model.tap();await aligned('back')
   }
   for(const goal of [1,10,25,5])await click('[data-choose="'+goal+'"]');
   assert.match(await p.textContent('.mint-copy p'),/Серебро · 5 фото · \+50 XP/);
   await snap('silver');
   await dismiss()
  }
  await p.waitForSelector('.photo-medals .earned');
  assert.equal(await p.locator('.photo-medals .earned').count(),5);
  assert.match(await p.textContent('.medal-info'),prior?/2500 XP/:/3425 XP/);
  await snap('photos');
  if(prior){await click('[data-goal="50"]');await snap('focus')}
  await click('#hub-back');await p.waitForSelector('#xp-profile');
  if(!prior)await p.waitForSelector('.prism-profile .photo-ribbon');
  await snap('profile');
  await click('#xp-profile');await click('#xp-ledger summary');
  await p.waitForSelector('#xp-ledger[open] .xp-sum');
  const credit=await p.innerText('#xp-ledger');
  assert.match(credit,/2500 XP/);
  if(!prior)assert.match(credit,/Медали за фото\s*925 XP/);
  await p.locator('#xp-ledger').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await snap('ledger');
  await click('#xp-back');await click('[data-friend="531208644"]');await p.waitForSelector('#peer .account');
  if(!prior)await p.waitForSelector('#peer .prism-profile .photo-ribbon');
  await snap('friend');
  if(!prior){
   assert.equal(await p.textContent('#peer .level-line span'),'3755 XP');
   await click('#peer .photo-ribbon');
   assert(await p.isHidden('#medal-pin')&&await p.isHidden('#medal-prism'));
   await dismiss();await go(base+'#profile');
   await click('[data-friend="781509342"]');await click('#peer .photo-ribbon');
   assert.equal(await dialog.locator('[data-choose]').count(),3);
   await dismiss();await click('nav [data-tab="3"]');await p.waitForSelector('#xp-profile');await click('.photo-ribbon');
   await click('#medal-prism');await p.waitForSelector('#medal-prism[aria-pressed=false]');
   await click('[data-choose="5"]');await click('#medal-pin');
   await p.waitForSelector('#medal-pin[aria-pressed=true]');
   await dismiss();await p.reload();await p.locator('#launch').waitFor({state:'detached'});
   await p.getByText('Пять ракурсов',{exact:true}).first().waitFor();
   assert.equal(await p.locator('.prism-profile').count(),0);
   assert.equal(await p.locator('#medal-notice').count(),0);
   await click('#style-open');await click('#style-prism');await click('#medal-prism');
   await p.waitForSelector('#medal-prism[aria-pressed=true]');await dismiss();
   await p.waitForSelector('#style-preview .prism-profile');
   await go(host+'/index.html?as=participant#photos');
   await click('.photo-medals [data-goal="50"]');
   assert.match(await p.textContent('.mint-copy p'),/0 из 50/);
   assert(await p.isHidden('#medal-pin')&&await p.isHidden('#medal-prism'));
   await dismiss()
  }
  assert.deepEqual(errors,[]);
  console.log('PASS photo awards, XP, friends, pin, styling, motion and sensor controls',prior?'baseline':narrow?'WebKit reduced motion':'Chromium')
 }catch(e){console.error(errors,await p.locator('dialog[open],main').allInnerTexts().then(a=>a.map(t=>t.slice(0,200))));throw e}
 finally{await b.close();app?.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
