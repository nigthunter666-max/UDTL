// Real browser client and two isolated staging roles, no live auth or services.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const {once}=require('node:events');
(async()=>{
 const small=process.env.NARROW==='1',engine=small?webkit:chromium;
 const server=await createStage();
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const host='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await engine.launch({executablePath:small?engine.executablePath():process.env.CHROMIUM_PATH});
  const p=await browser.newPage({viewport:small?{width:320,height:605}:{width:393,height:852},
   deviceScaleFactor:small?1:2,isMobile:true,hasTouch:true,locale:'ru-RU',colorScheme:small?'light':'dark',
   reducedMotion:small?'reduce':'no-preference',serviceWorkers:'block'});
  const calls=[],errors=[];
  p.setDefaultTimeout(12500);
  p.on('pageerror',e=>errors.push(e.message));
  let fail=true;
  await p.route(/^https?:/,async r=>{
   const req=r.request();
   if(new URL(req.url()).origin!==host){errors.push('outbound');return r.abort()}
   if(req.url().endsWith('/_stage/fn')){
    const {name,args}=req.postDataJSON();
    calls.push({name,op:args?.op});
    if(args.op==='suggest_review'&&fail){
     fail=false;
     // Drop the response only after the server has accepted the proposal.
     const response=await r.fetch();
     assert.equal((await response.json()).data.status,'sent');
     return r.fulfill({json:{data:{error:'unavailable'}}})
    }
   }
   return r.continue()
  });
  const go=async(role,hash)=>{
   await p.goto(host+'/?demo=review&as='+role+'#'+hash);
   await p.locator('#launch').waitFor({state:'detached'})
  };
  async function shot(key){
   const fits=await p.evaluate(()=>[...document.querySelectorAll('main,dialog[open],.scan-content, .proposal-grades,.proposal-review')]
    .every(el=>el.scrollWidth<=el.clientWidth+1));
   assert(fits,key+' fits');
   if(process.env.CAPTURE){
    await p.waitForTimeout(420);
    await p.screenshot({path:process.env.CAPTURE+'/'+key+'.png'})
   }
  }
  await go('participant','suggest');
  const panel=p.locator('#package-request'),body=p.locator('#proposal-review'),cta=panel.locator('button.primary');
  await panel.waitFor();
  await shot('start');
  await p.setInputFiles('#package-request input[type=file]:not([capture])','tests/fixtures/catalogue/4600494223013.jpg');
  await panel.locator('img:not([hidden])').waitFor();
  await p.check('#package-request input[value=A]');
  await body.fill('   ');assert(await cta.isDisabled());
  const review='Лёгкая кислинка и приятное цитрусовое послевкусие.';
  await body.fill(review);await body.blur();
  await cta.scrollIntoViewIfNeeded();
  await shot('submit');
  await cta.click();await panel.getByText(/Не удалось подтвердить/).waitFor();
  assert.equal(await body.inputValue(),review);
  assert(await p.locator('#package-request input[value=A]').isChecked());
  await cta.evaluate(el=>{el.click();el.click()});
  await p.getByText(/Заявка отправлена/).waitFor();
  assert.equal(calls.filter(r=>r.op==='suggest_review').length,2);
  await go('participant','requests');await p.getByText('На проверке',{exact:true}).waitFor();
  assert.equal(await p.locator('.request-state button').count(),0);
  await go('owner','queue/product');
  await p.waitForSelector('.proposal-review');
  assert.equal(await p.textContent('.proposal-review p'),review);
  assert.equal(await p.textContent('.proposal-review .tier'),'A');
  const title='Adrenaline Rush Цитрус';
  await p.fill('.drink-review input[name=title]',title);
  await p.selectOption('.drink-review select',{label:'Энергетики'});
  await p.locator('.drink-review input[name=title]').blur();
  await shot('owner');
  await p.locator('.drink-review .primary').evaluate(el=>{el.click();el.form.requestSubmit()});
  await p.getByText('Все заявки рассмотрены.').waitFor();
  assert.equal(calls.filter(r=>r.op==='approve').length,1);
  await go('participant','requests');await p.getByText('Открыть напиток').click();
  await p.waitForSelector('.drink-info');
  assert.equal(await p.textContent('h1'),title);
  assert.equal(await p.textContent('.personal-result .tier'),'A');
  assert.equal(await p.getByText(review,{exact:true}).count(),1);
  assert.equal(await p.textContent('#edit'),'Изменить свой отзыв');
  await shot('published');
  await p.click('#to-requests');await p.getByText('Открыть напиток').waitFor();
  assert(!calls.some(r=>r.name==='publish-rating'),'no extra save from the browser');
  assert.deepEqual(errors,[]);
  console.log('PASS',engine.name(),'two accounts, retry, rapid actions, review credited to submitter, no rescan or second publication')
 }finally{await browser?.close();server.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
