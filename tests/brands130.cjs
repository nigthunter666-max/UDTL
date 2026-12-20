// End-to-end collection, wish list and moderated proposal with isolated scanner fixtures.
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
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.setDefaultTimeout(15500);
 await p.route(/^https?:/,r=>{
  const url=new URL(r.request().url());
  if(url.origin!==host){errors.push(url.origin);return r.abort()}
  return r.continue()
 });
 const tap=q=>p.locator(q).first().click(),ready=q=>p.waitForSelector(q);
 const shot=async label=>{
  await p.waitForTimeout(380);
  if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+label+(small?'-small':'')+'.png'});
  const clipped=await p.evaluate(()=>[...document.querySelectorAll('main,#book100,.row100,.scope,.scope button,.slab100,.banner130,.tools130,.taste130,dialog[open]')]
   .filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth-el.clientWidth]));
  assert.deepEqual(clipped,[],label+' '+JSON.stringify(clipped));console.log('PASS',label)
 };
 try{
  await p.goto(host+'/?demo=passport#collections');
  await p.locator('#launch').waitFor({state:'detached'});await ready('#peer100');
  const open=async (id,term='')=>{
   if(await p.locator('[data-do=award]').count())await tap('#back100');
   await p.fill('#line-query','');
   await tap('[data-group="'+id+'"]');await ready('.banner130');
   if(term)await p.fill('#taste121',term)
  };
  const filter=i=>tap('[data-filter="'+i+'"]');
  const want='[data-wish]',saved=want+'[aria-pressed=true]';
  // The loading message and the empty state share .note100. Only the
  // resolved list can prove that another brand has no saved flavours.
  const emptyList=()=>p.locator('#flavours121 .note100').filter({hasText:/закладкой/}).waitFor();
  const touch=async q=>p.locator(q).first().scrollIntoViewIfNeeded();
  await open(3);await shot('rush');
  await open(1,'5060608742790');
  await shot('burn-title');
  const img='#flavours121 .front130 img';
  await touch(img);await p.locator(img).first().evaluate(i=>i.decode());
  await shot('cover');
  await p.locator(want).first().evaluate(b=>{b.click();b.click();b.click()});
  await ready(saved);
  assert.match(await p.innerText('.banner130'),/3 из 19/);
  await filter(3);await ready(saved);
  assert.equal(await p.locator(want).count(),1);
  assert.match(await p.innerText('#flavours121'),/Burn Тёмная/i);
  await shot('wishlist');
  await open(2);await filter(3);await emptyList();
  assert.match(await p.innerText('#flavours121'),/закладкой/);
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});await ready('#peer100');
  await open(1);await filter(3);await ready(saved);
  await tap(saved);await emptyList();
  assert.equal(await p.locator(want).count(),0);
  await open(87);await filter(4);await ready('[data-pack121]');
  assert.equal(await p.locator('#flavours121 .product100').count(),4);
  await p.fill('#taste121','4601025117504');await tap('[data-pack121]');await ready('[data-check-pack]');
  assert.equal(await p.locator('[data-check-pack]').count(),1);
  assert.match(await p.innerText('#package-peek'),/4601025117504/);
  await tap('#package-peek .dismiss');await p.locator('#package-peek').waitFor({state:'detached'});
  for(const [brand,code,market] of [[94,'4606745003663','РФ'],[97,'4620005810778','РФ'],
   [111,'4870212940021','Казахстан'],[113,'4870071003745','Казахстан']]){
   await open(brand);await filter(4);await p.fill('#taste121',code);await ready('[data-pack121]');
   assert((await p.innerText('#flavours121')).includes(market))
  }
  await touch('[data-pack121]');await shot('market');
  await open(42);await filter(2);await ready('.waiting121');
  assert.equal(await p.locator('.waiting121').count(),4);
  await tap(want);await filter(3);await ready(saved);await touch('.waiting121');await shot('pending-wish');
  await open(31,'Purpp');await ready('.edition130');
  await touch('.edition130');await shot('limited');
  assert.match(await p.innerText('#flavours121'),/Лимитированная серия/);
  await open(2);await filter(2);await p.fill('#taste121','Mad Dog');await ready('.edition130');
  assert.match(await p.innerText('#flavours121'),/Снят с производства/);
  await touch('.edition130');await shot('archive');
  await open(115);await ready('.product100');await tap(want);await filter(3);await ready(saved);
  await open(1);await tap('[data-do=suggest]');await ready('#scanner');
  assert.match(await p.innerText('#scanner'),/Burn/);
  await shot('suggest');
  await p.setInputFiles('#scan-photo','tests/fixtures/4690363226269.png');
  await ready('#package-request button');
  assert(await p.locator('#package-request button').isDisabled());
  await p.setInputFiles('#package-request input[type=file]:not([capture])','tests/fixtures/catalogue/5060608742790.jpg');
  await tap('#package-request input[value=B]');
  await p.fill('#proposal-review','Мягкий вкус, сладости в меру.');
  await ready('#package-request button:enabled');await shot('submit');
  await tap('#package-request button');await p.getByText('Заявка отправлена.',{exact:false}).waitFor();
  await tap('#scanner .dismiss');await p.locator('#scanner').waitFor({state:'detached'});
  await ready('.banner130');
  await tap('nav [data-tab="2"]');await tap('#browse-drinks');
  await p.fill('#drink-search input[type=search]','4630372408003');
  await ready('#drink-search [data-code="4630372408003"]');
  await ready('#drink-search .front130 img');await shot('search');
  await tap('#drink-search .peek');await ready('#package-peek .peek-score');
  assert.equal(await p.locator('#package-peek .front130').count(),0,'Keep the rated cover');
  await tap('#package-peek .dismiss');await p.locator('#package-peek').waitFor({state:'detached'});
  await p.fill('#drink-search input[type=search]','5060608742790');
  await ready('#drink-search [data-code="5060608742790"]');
  await tap('#drink-search .peek');await ready('#package-peek .credit130');await shot('photo');
  assert.deepEqual(errors,[]);

 }catch(e){if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/fail130.png'});throw e}
 finally{await b.close();stage.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
