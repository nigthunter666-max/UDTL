// Russian medal requirements, separate additional flavours and unreviewed packages.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const {once}=require('node:events');
(async()=>{
 const small=process.env.NARROW==='1',stage=await createStage();
 stage.listen(0,'127.0.0.1');await once(stage,'listening');
 const host='http://127.0.0.1:'+stage.address().port;
 const b=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 const p=await b.newPage({viewport:small?{width:320,height:605}:{width:390,height:844},deviceScaleFactor:1,
   locale:'ru-RU',hasTouch:true,isMobile:true,serviceWorkers:'block',colorScheme:small?'light':'dark',
   reducedMotion:small?'reduce':'no-preference'});
 const errors=[];let loads=0;
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.setDefaultTimeout(15500);
 await p.route(/^https?:/,r=>{
  const url=new URL(r.request().url());
  if(url.origin!==host){errors.push(url.origin);return r.abort()}
  if(url.pathname==='/workshop/energy-other121.mjs')loads++;
  return r.continue()
 });
 const tap=q=>p.locator(q).first().click(),ready=q=>p.waitForSelector(q);
 const shot=async label=>{
  await p.waitForTimeout(380);
  if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+label+(small?'-small':'')+'.png'});
  const clipped=await p.evaluate(()=>[...document.querySelectorAll('main,#book100,.row100,.scope,.scope button,.slab100,dialog[open]')]
   .filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth-el.clientWidth]));
  assert.deepEqual(clipped,[],label+' '+JSON.stringify(clipped));console.log('PASS',label)
 };
 try{
  await p.goto(host+'/?demo=passport#collections');
  await p.locator('#launch').waitFor({state:'detached'});await ready('#peer100');
  await shot('brands');
  assert.equal(await p.locator('[data-group]').count(),112);
  await p.fill('#line-query','monster');await tap('[data-group="2"]');
  await ready('[data-filter="1"]');await shot('monster');
  assert.match(await p.innerText('[data-do=award]'),/1 из 41/);
  await tap('[data-filter="1"]');await p.fill('#taste121','Mango Loco');
  assert.equal(await p.locator('#flavours121 .product100').count(),1);
  await tap('#back100');await p.fill('#line-query','burn');await tap('[data-group="1"]');
  assert.match(await p.innerText('[data-do=award]'),/3 из 19/);
  await shot('burn');
  await tap('[data-filter="1"]');
  assert.equal(await p.locator('#flavours121 .product100').count(),16);
  await p.fill('#taste121','5449000159014');await tap('[data-pack121]');
  await ready('[data-check-pack]');await shot('unrated');
  await tap('[data-check-pack]');await ready('#scanner');
  assert.match(await p.innerText('#scanner'),/Burn Energy Drink Blue/);
  await tap('#scanner .dismiss');await p.locator('#scanner').waitFor({state:'detached'});
  assert.equal(loads,0);
  await tap('[data-filter="2"]');await ready('#flavours121 .product100');await shot('other');
  assert.equal(loads,1);
  await tap('#back100');await p.fill('#line-query','hqd');await tap('[data-group="31"]');
  await tap('[data-filter="2"]');await ready('.waiting121');await shot('waiting');
  assert.equal(await p.locator('.waiting121').count(),2);
  assert.equal(await p.locator('.waiting121 button').count(),0);
  await tap('#back100');await p.fill('#line-query','celsius');await tap('[data-group="115"]');
  await ready('#flavours121 .product100');await shot('no-ru');
  await tap('[data-do=award]');await ready('.award-dialog');assert.match(await p.innerText('.award-dialog'),/Пока вне зачёта/);
  assert.equal(await p.locator('.replay-award').count(),0);
  await tap('.award-dialog .dismiss');await p.locator('.award-dialog').waitFor({state:'detached'});
  await tap('[data-filter="0"]');await tap('[data-filter="2"]');await tap('[data-filter="1"]');
  assert.equal(await p.locator('#flavours121 .product100').count(),0);
  assert.match(await p.innerText('#flavours121'),/нет подтверждённых/);
  assert.deepEqual(errors,[]);
 }catch(e){if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/failure.png'});throw e}
 finally{await b.close();stage.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
