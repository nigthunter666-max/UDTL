// Exercise the public controls against an isolated staging session and real barcode pixels.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
async function run(browser,host,narrow){
 const p=await browser.newPage({viewport:{width:narrow?320:390,height:narrow?656:844},isMobile:true,hasTouch:true,
  serviceWorkers:'block',locale:'ru-RU',colorScheme:narrow?'light':'dark',reducedMotion:narrow?'reduce':'no-preference'});
 let refreshes=0,release,first;
 const underScanner=new Promise(resolve=>{first=resolve});
 const late=new Promise(resolve=>{release=resolve});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
  if(new URL(r.request().url()).origin===host){
   if(r.request().url().endsWith('/_stage/fn')&&r.request().postDataJSON()?.args?.op==='catalogue_additions'&&++refreshes<=2)
    return (refreshes===1?underScanner:late).then(()=>r.fulfill({json:{data:{items:[{code:'4006381333931',cat:'Чай',name:'Чай'}]}}}));
   return r.continue()
  }
  errors.push('external request');return r.abort()
 });
 await p.addInitScript(()=>{
  window.cameraCalls=0;
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{
   window.cameraCalls++;throw new DOMException('Denied','NotAllowedError')
  }}})
 });
 p.setDefaultTimeout(18000);
 const click=s=>p.locator(s).first().click(),photo=code=>p.setInputFiles('#scan-photo','tests/fixtures/'+code+'.png');
 const code='4602441021116',query='черноголовка',row='[data-code="'+code+'"]',list=p.locator('#drink-search .picker-list');
 const view=()=>list.evaluate(el=>[el.scrollTop,el.querySelectorAll('[data-code]').length]);
 const body='Яркий мандарин, в меру сладкий.';
 await p.goto(host+'/?as=participant');await p.locator('#launch').waitFor({state:'detached'});
 await click('nav [data-tab="2"]');await click('#browse-drinks');
 await p.locator('#drink-search select').selectOption({label:'Газированные напитки'});
 await p.fill('#drink-search input',query);
 await p.waitForFunction(()=>document.querySelectorAll('#drink-search [data-code]').length===20);
 await p.locator(row).scrollIntoViewIfNeeded();
 assert.equal(await p.locator('.edit-own').count(),0);
 await click(row);
 await p.getByText(/Нет доступа к камере/).waitFor();
 const oldRow=await p.locator(row).elementHandle();
 first();await oldRow.waitForElementState('hidden');await p.waitForSelector(row);
 await photo('ean8');await p.getByText(/Это другой код/).waitFor();
 assert.equal(await p.innerText('#scan-read span'),'Код не совпадает');
 assert.equal(await p.locator('#send').count(),0);
 await click('#return-catalogue');await p.locator('#scanner').waitFor({state:'detached'});
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.code),code);
 const before=await view();assert(before[0]>0);
 await click(row);await p.getByText(/Нет доступа к камере/).waitFor();
 await photo(code);await p.locator('#scanner').waitFor({state:'detached'});await p.waitForSelector('.product-card');
 await click('#rescan');await p.getByText(/Нет доступа к камере/).waitFor();
 await photo(code);await p.locator('#scanner').waitFor({state:'detached'});await p.waitForSelector('#to-catalogue');
 await click('[data-grade=B]');await p.fill('#body','Только для первого кода');
 await click('#rescan');await p.getByText(/Нет доступа к камере/).waitFor();
 await photo('4600286110477');await p.locator('#scanner').waitFor({state:'detached'});await p.waitForSelector('#to-catalogue');
 assert.equal(await p.inputValue('#body'),'');
 await click('#send');assert.equal(await p.innerText('#grade-error'),'Выбери оценку.');
 await click('#rescan');await p.getByText(/Нет доступа к камере/).waitFor();
 await photo(code);await p.locator('#scanner').waitFor({state:'detached'});await p.waitForSelector('.product-card');
 await click('[data-grade=A]');await p.fill('#body',body);
 await click('#taste100');await click('#send');await p.waitForSelector('.tile');
 await click('#to-catalogue');await p.waitForSelector('.edit-own');
 assert.equal(await p.inputValue('#drink-search input'),query);
 assert.equal(await p.innerText('#drink-search select option:checked'),'Газированные напитки');
 assert.deepEqual(await view(),before);
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.code),code);
 const original=await p.locator(row).elementHandle();
 release();
 await original.waitForElementState('hidden');
 await p.waitForSelector('.edit-own');
 assert.deepEqual(await view(),before);
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.code),code);
 const calls=await p.evaluate(()=>cameraCalls);
 await click('.edit-own');assert.equal(await p.inputValue('#body'),body);
 assert.equal(await p.locator('#scanner').count(),0);
 await p.fill('#body','Чуть кислее, чем ожидал.');
 await click('#taste100');await p.locator('.taste-fields input').first().check();await click('#send');
 await click('[data-skip-taste]');assert.equal(await p.locator('.taste-fields').count(),0);
 await click('#send');await p.waitForSelector('#edit');
 await click('#to-catalogue');await p.locator('[data-drink]').filter({has:p.locator(row)}).locator('.peek').click();await click('[data-edit-own]');
 assert.equal(await p.inputValue('#body'),'Чуть кислее, чем ожидал.');
 assert.equal(await p.evaluate(()=>cameraCalls),calls);
 assert.deepEqual(errors,[]);
 console.log('PASS catalogue, camera denial, wrong and correct photo, optional taste, return and edit',narrow?'320':'390')
}
(async()=>{
 const s=await createStage();await new Promise(r=>s.listen(0,'127.0.0.1',r));
 const narrow=process.env.NARROW==='1';
 const b=narrow?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await run(b,'http://127.0.0.1:'+s.address().port,narrow)}finally{await b.close();s.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
