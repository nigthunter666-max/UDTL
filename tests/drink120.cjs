// Real browser, temporary UDTL service and label fixture. No remote requests.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),{once}=require('node:events');
(async()=>{
 const small=process.env.NARROW==='1',stage=await createStage();
 stage.listen(0,'127.0.0.1');await once(stage,'listening');
 const host='http://127.0.0.1:'+stage.address().port;
 const b=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 const p=await b.newPage({viewport:small?{width:320,height:605}:{width:390,height:844},deviceScaleFactor:1,
   locale:'ru-RU',hasTouch:true,isMobile:true,serviceWorkers:'block',colorScheme:small?'light':'dark',
   reducedMotion:small?'reduce':'no-preference'});
 const errors=[];let n=0,fault=false,loads=0;
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.setDefaultTimeout(15500);
 await p.route(/^https?:/,r=>{
  const url=new URL(r.request().url());
  if(url.origin!==host){errors.push(url.origin);return r.abort()}
  if(url.pathname==='/workshop/drink.mjs')loads++;
  if(fault&&url.pathname==='/_stage/fn'&&r.request().postDataJSON().name==='drink-barcode')
   return r.fulfill({status:503,body:'{}'});
  return r.continue()
 });
 await p.addInitScript(()=>{
  window.pulses=0;window.arrivals=0;
  window.Telegram={WebApp:{isVersionAtLeast:()=>true,HapticFeedback:{impactOccurred(){window.pulses++}}}};
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(frames,options){
   if(this.matches('.drink-main .cover img')&&options.duration===235)window.arrivals++;
   return animate.call(this,frames,options)
  };
  Object.defineProperty(navigator,'canShare',{value:()=>true});
  Object.defineProperty(navigator,'share',{value:async d=>{window.shared=d.files[0].type}})
 });
 const tap=q=>p.locator(q).first().click(),ready=q=>p.waitForSelector(q);
 const go=async route=>{
  await p.goto(host+'/?demo=passport&check='+(++n)+'#'+route);
  await p.locator('#launch').waitFor({state:'detached'})
 };
 const save=async label=>{if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+label+(small?'-small':'')+'.png'})};
 const shot=async label=>{
  await p.waitForTimeout(360);await save(label);
  const clipped=await p.evaluate(()=>[...document.querySelectorAll('main,.tools120,.tools120 button,.sheet120,.curve120,.paper120,.side120,.people120,.tiers120,.columns120,.nutrients120')]
   .filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth-el.clientWidth]));
  assert.deepEqual(clipped,[],label+' '+JSON.stringify(clipped));console.log('PASS',label)
 };
 const close=async()=>{await tap('.sheet120 .dismiss');await p.locator('.sheet120').waitFor({state:'detached'})};
 try{
  await go('burn');await ready('.tools120');
  await p.waitForFunction(()=>document.querySelector('.drink-main img')?.naturalWidth);
  await shot('burn');
  assert.equal(loads,0);
  await tap('[data-action120=info]');await ready('#point120');await shot('trend');
  assert.equal(await p.locator('.tiers120>div').count(),6);
  assert.match(await p.innerText('#reading120'),/65 \/ 100/);
  await p.locator('#point120').press('Home');assert.match(await p.innerText('#reading120'),/80 \/ 100/);
  assert.match(await p.innerText('.topics120'),/Кислинка · 3/);
  await tap('.label120 button');await ready('.label120 a,.label120 small');await shot('summary');
  await close();await tap('[data-action120=compare]');await ready('#rival120');
  await p.selectOption('#rival120',{label:'Monster Energy'});
  await p.selectOption('#rival120',{label:'Red Bull'});
  await p.selectOption('#rival120',{label:'Adrenaline Rush Zero'});
  await ready('.people120 .tier');await shot('duo');
  assert.match(await p.innerText('.side120:last-child'),/Adrenaline Rush Zero/);
  await close();
  await tap('[data-action120=share]');await ready('#tier-export a:visible');
  await p.waitForFunction(()=>document.querySelector('#tier-export img')?.naturalWidth===1080);
  assert.equal(await p.locator('#tier-export img').evaluate(i=>i.naturalHeight),1350);
  if(process.env.CAPTURE&&!small)fs.writeFileSync(process.env.CAPTURE+'/poster.png',Buffer.from(await p.locator('#tier-export img')
    .evaluate(async i=>Array.from(new Uint8Array(await (await fetch(i.src)).arrayBuffer())))));
  await tap('#tier-export .export-actions button');assert.equal(await p.evaluate(()=>window.shared),'image/png');
  await shot('export');await tap('#tier-export .dismiss');
  await go('scans');await tap('.scan-start .scan-button');
  const start=await p.evaluate(()=>window.pulses);
  await p.setInputFiles('#scan-photo','tests/fixtures/ean13.png');
  await ready('.scan110');await p.waitForFunction(()=>document.querySelector('.drink-main img')?.naturalWidth);
  assert.equal(await p.evaluate(()=>window.pulses)-start,small?0:1);
  assert.equal(await p.evaluate(()=>window.arrivals),small?0:1);await shot('scan');
  await tap('[data-action120=info]');await ready('.label120 button');
  assert.equal(await p.locator('#point120').count(),0);
  await tap('.label120 button');await ready('.nutrients120');
  assert.deepEqual(await p.locator('.nutrients120 b').allTextContents(),['0 г','32 мг','3 ккал']);await shot('label');
  await close();await tap('#to-add');await tap('.scan-start .scan-button');
  fault=true;await p.setInputFiles('#scan-photo','tests/fixtures/ean13.png');await ready('#scan-local');await shot('weak');
  await tap('#scan-local');await ready('.stale120');await shot('cached');
  await tap('#edit');await ready('#scanner');assert.equal(await p.locator('.editor').count(),0);
  fault=false;
  await go('sample');await ready('.scan110');await tap('#edit');
  await tap('[data-grade=B]');await tap('#send');await ready('.drink-info');
  assert.equal(await p.locator('.completed110').count(),0,'Two ratings do not complete Adrenaline Rush');
  await go('sample');await tap('[data-action120=info]');await ready('.period120');
  await tap('.period120 button:last-child');await ready('#point120');
  assert.match(await p.innerText('.history120'),/на этом устройстве/);
  assert.match(await p.innerText('#reading120'),/70 \/ 100/);
  await p.locator('#point120').press('Home');assert.match(await p.innerText('#reading120'),/80 \/ 100/);
  await shot('observed');await close();
  assert.deepEqual(errors,[]);
 }catch(e){await save('failure');throw e}
 finally{await b.close();stage.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
