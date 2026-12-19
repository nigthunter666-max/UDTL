// Isolated catalogue, two authenticated fixture roles, no outgoing requests.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const fs=require('node:fs');
(async()=>{
 const small=process.env.NARROW==='1',stage=await createStage({finishSeries:true});
 stage.listen(0,'127.0.0.1');await once(stage,'listening');
 const host='http://127.0.0.1:'+stage.address().port;
 const b=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 const p=await b.newPage({viewport:small?{width:320,height:640}:{width:390,height:844},deviceScaleFactor:1,
   locale:'ru-RU',hasTouch:true,isMobile:true,serviceWorkers:'block',colorScheme:small?'light':'dark',
   reducedMotion:small?'reduce':'no-preference'});
 const errors=[];let n=0,fault=false;
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.setDefaultTimeout(15500);
 await p.route(/^https?:/,r=>{
  const url=new URL(r.request().url());
  if(url.origin!==host){errors.push(url.origin);return r.abort()}
  if(fault&&url.pathname==='/_stage/rpc'&&r.request().postDataJSON().name==='udtl_collector110'){
   fault=false;return r.fulfill({status:503,body:'{}'})
  }
  return r.continue()
 });
 await p.addInitScript(()=>{
  Object.defineProperty(navigator,'canShare',{value:()=>true});
  Object.defineProperty(navigator,'share',{value:async d=>{window.shared=d.files[0].type}})
 });
 const tap=q=>p.locator(q).first().click(),ready=q=>p.waitForSelector(q);
 const go=async(route,guest=false)=>{
  if(n)await p.waitForLoadState('networkidle');
  await p.goto(host+'/?demo=passport&check='+(++n)+(guest?'&as=participant':'')+'#'+route);
  await p.locator('#launch').waitFor({state:'detached'})
 };
 const save=async label=>{if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+label+(small?'-small':'')+'.png'})};
 const shot=async label=>{
  await p.waitForTimeout(380);await save(label);
  const clipped=await p.evaluate(()=>[...document.querySelectorAll('main,.vault110,.podium110 button,.rank110,.track110,.slab100,.award110,dialog[open],.react110,.scan110,[data-grade110],.recent110,.lights110')]
   .filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth-el.clientWidth]));
  assert.deepEqual(clipped,[],label+' '+JSON.stringify(clipped));console.log('PASS',label)
 };
 const close=async()=>{await tap('.award-dialog .dismiss');await p.locator('.award-dialog').waitFor({state:'detached'})};
 try{
  await go('collections');await ready('#peer100');await ready('[data-near110]');await shot('catalogue');
  await tap('[data-jump110]');await ready('[data-fav110]');
  assert.match(await p.innerText('#title100'),/Adrenaline/);
  await tap('#back100');await tap('[data-award="1"]');await ready('.rarity110');
  assert.match(await p.innerText('.rarity110'),/Эпическая.*1 из 40/);await shot('medal');
  await tap('[data-share110]');await ready('#tier-export a:visible');
  await p.waitForFunction(()=>document.querySelector('#tier-export img')?.naturalWidth===1080);
  assert.equal(await p.locator('#tier-export img').evaluate(i=>i.naturalHeight),1350);
  if(process.env.CAPTURE&&!small)fs.writeFileSync(process.env.CAPTURE+'/poster.png',Buffer.from(await p.locator('#tier-export img')
    .evaluate(async i=>Array.from(new Uint8Array(await (await fetch(i.src)).arrayBuffer())))));
  await tap('#tier-export .export-actions button');assert.equal(await p.evaluate(()=>window.shared),'image/png');
  await tap('#tier-export .dismiss');await tap('[data-toggle-pin]:enabled');await ready('[data-toggle-pin][aria-pressed=true]:enabled');await close();
  await tap('[data-group="2"]');await tap('[data-fav110]');await ready('[data-fav110][aria-pressed=true]:enabled');await shot('line');
  await p.selectOption('#peer100',{label:'Мира'});await ready('.compare110');await shot('compare');
  await tap('#back100');await ready('.stats110');await shot('both');
  await tap('[data-board110]');await ready('.rank110.self110');await shot('leaders');
  assert.equal(await p.locator('.rank110').count(),3);
  assert.match(await p.innerText('.news110'),/Алиса/);
  await tap('[data-alert110]');await ready('[data-alert110][aria-checked=false]');
  assert.equal(await p.locator('.news110').count(),0);
  await tap('[data-light110=sun]');await ready('[data-light110=sun][aria-pressed=true]');await shot('lights');
  await go('club');await ready('[data-track110="2"]');await shot('club');
  await tap('[data-track110]');await ready('[data-fav110][aria-pressed=true]');await tap('[data-fav110]');await ready('[data-fav110][aria-pressed=false]:enabled');
  await go('collectors');await ready('[data-alert110][aria-checked=false]');await tap('[data-alert110]');await ready('[data-alert110][aria-checked=true]');
  await go('profile',true);await tap('[data-friend="426981735"]');
  await ready('#peer .account[data-aura110=sun]');await shot('peer');
  assert.equal(await p.locator('#peer .account[data-aura110=sun]').evaluate(el=>getComputedStyle(el,'::after').animationName),small?'none':'flow110');
  await tap('[data-pin="brand:Burn"]');await ready('[data-react110=fire]');
  fault=true;await tap('[data-react110=fire]');await ready('.react110 [role=status]');
  assert.equal(await p.getAttribute('[data-react110=fire]','aria-pressed'),'false');
  await tap('[data-react110=fire]');await ready('[data-react110=fire][aria-pressed=true]');await shot('reactions');
  await tap('[data-react110=heart]');await ready('[data-react110=heart][aria-pressed=true]');
  assert.equal(await p.locator('[data-toggle-pin]').count(),0);await close();
  await go('profile');await tap('[data-pin="brand:Burn"]');await ready('.react110 span');
  assert.match(await p.innerText('.react110'),/♥ 1/);await close();
  await go('founder');await ready('.tier5');await shot('founder');
  await go('scans');await tap('.scan-start .scan-button');await p.setInputFiles('#scan-photo','tests/fixtures/ean13.png');
  await ready('.scan110');assert.match(await p.innerText('.scan110'),/После оценки · 33 из 33/);await shot('scan');
  await tap('#edit');await tap('[data-grade=B]');await tap('#send');await ready('.completed110');await shot('completed');
  assert.equal(await p.locator('.completed110 .finish110').count(),small?0:1);
  await close();await go('scans');await ready('[data-recent-scan]');await p.fill('#search110','не найдено');await ready('#none110');
  await p.fill('#search110','Rush');await tap('[data-status110="2"]');await ready('[data-recent-scan]');await shot('history');
  await tap('.scan-start .scan-button');await p.setInputFiles('#scan-photo','tests/fixtures/ean13.png');
  await ready('.scan110 strong');assert.match(await p.innerText('.scan110'),/напиток · B/);await shot('rescanned');
  await go('sample');await ready('.scan110 strong');assert.match(await p.innerText('.scan110'),/напиток · B/);
  assert.deepEqual(errors,[]);
 }catch(e){await save('failure');throw e}
 finally{await b.close();stage.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
