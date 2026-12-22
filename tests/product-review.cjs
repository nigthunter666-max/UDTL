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
  const context=await browser.newContext({viewport:small?{width:320,height:605}:{width:393,height:852},
   deviceScaleFactor:small?1:2,isMobile:true,hasTouch:true,locale:'ru-RU',colorScheme:small?'light':'dark',
   reducedMotion:small?'reduce':'no-preference',serviceWorkers:'block'});
  const p=await context.newPage();
  const calls=[],errors=[];
  p.setDefaultTimeout(12500);
  p.on('pageerror',e=>errors.push(e.message));
  let fail=true,offline=false;
  await p.route(/^https?:/,async r=>{
   const req=r.request();
   if(new URL(req.url()).origin!==host){errors.push('outbound');return r.abort()}
   if(req.url().endsWith('/_stage/fn')){
    const {name,args}=req.postDataJSON();
    calls.push({name,op:args?.op});
    if(args.op==='suggest_review'&&offline)return r.fulfill({json:{data:{error:'unavailable'}}});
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
   if(p.url().startsWith(host))await p.waitForLoadState('networkidle');
   if(p.url().split('#')[0]===host+'/?demo=review&as='+role)await p.goto('about:blank');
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
  async function checkPhotos(role,n){
   await go(role,'awards');
   await p.waitForSelector('.contribution .medal-info');
   await p.locator('.contribution').scrollIntoViewIfNeeded();
   assert.equal(await p.textContent('.contribution .medal-info span'),'Опубликовано · '+n);
   assert.equal(await p.textContent('.contribution .medal-info b'),n?'+75 XP':'+0 XP');
   assert.equal(await p.locator('.contribution .earned').count(),n)
  }
  await checkPhotos('participant',0);
  // The participant keeps both screens open while a separate role approves.
  async function watcher(hash){
   const tab=await p.context().newPage();
   tab.setDefaultTimeout(9000);
   tab.on('pageerror',e=>errors.push(e.message));
   await tab.route(/^https?:/,r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
   await tab.addInitScript(()=>{
    const interval=window.setInterval.bind(window);
    window.polls=[];
    window.setInterval=(callback,ms,...args)=>ms===15000?window.polls.push(callback):interval(callback,ms,...args)
   });
   await tab.goto(host+'/?demo=review&as=participant#'+hash);
   await tab.locator('#launch').waitFor({state:'detached'});
   return tab
  }
  const watching=await watcher('awards'),pending=await watcher('requests');
  await pending.waitForSelector('#requests [data-pending]');
  await watching.waitForSelector('.contribution .medal-info');
  assert.equal(await watching.textContent('.contribution .medal-info b'),'+0 XP');
  const tick=async tab=>{
   await tab.bringToFront();
   await tab.evaluate(()=>{
    const now=Date.now();Date.now=()=>now+16000;
    for(const run of polls){run();run()}
   })
  };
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
  await tick(pending);
  await pending.getByText('Открыть напиток').waitFor();
  await pending.waitForLoadState('networkidle');
  await pending.close();
  await watching.focus('[data-goal="1"]');
  await tick(watching);
  await watching.waitForFunction(()=>document.querySelector('.medal-info b')?.textContent==='+75 XP');
  assert.equal(await watching.locator('.contribution .earned').count(),1);
  assert.equal(await watching.evaluate(()=>document.activeElement.dataset.goal),'1');
  await watching.waitForLoadState('networkidle');
  await watching.close();
  await p.bringToFront();
  await go('participant','requests');await p.getByText('Открыть напиток').click();
  await p.waitForSelector('.drink-info');
  assert.equal(await p.textContent('h1'),title);
  assert.equal(await p.textContent('.personal-result .tier'),'A');
  assert.equal(await p.getByText(review,{exact:true}).count(),1);
  assert.equal(await p.textContent('#edit'),'Изменить оценку и отзыв');
  await shot('published');
  await p.click('#to-requests');await p.getByText('Открыть напиток').waitFor();
  await checkPhotos('participant',1);await shot('photo-credit');
  await checkPhotos('owner',0);
  await checkPhotos('participant',1);
  assert(!calls.some(r=>r.name==='publish-rating'),'no extra save from the browser');
  assert.deepEqual(errors,[]);
  console.log('PASS',engine.name(),'two accounts, retry, rapid actions, review credited to submitter, no rescan or second publication')
  // Start in a fresh isolated room. A draft belongs to this account and device.
  await p.evaluate(()=>localStorage.clear());
  await go('participant','suggest');
  await p.setInputFiles('#package-request input[type=file]:not([capture])','tests/fixtures/catalogue/4600494223013.jpg');
  await panel.locator('img:not([hidden])').waitFor();
  await p.check('#package-request input[value=B]');
  await body.fill(review);
  await panel.locator('summary').click();
  await p.fill('[name=suggestion]',title+' 330 мл');
  await panel.locator('select').selectOption({label:'Энергетики'});
  await go('participant','requests');
  await p.getByText('Продолжить',{exact:true}).click();
  assert.equal(await body.inputValue(),review);
  await panel.locator('img:not([hidden])').waitFor();
  offline=true;
  await cta.click();await panel.getByText(/Повторим автоматически/).waitFor();
  offline=false;
  await p.evaluate(()=>window.dispatchEvent(new Event('online')));
  await p.getByText('На проверке',{exact:true}).waitFor();
  await go('owner','queue/product');
  assert.equal(await p.inputValue('.drink-review input[name=title]'),title+' 330 мл');
  await p.click('[data-reject]');
  await p.click('[data-reason=text]');
  await shot('reason');
  await p.click('#reject-confirm');
  await p.getByText('Все заявки рассмотрены.').waitFor();
  // Same credentials, no local receipts, just as on a second device.
  await p.evaluate(()=>{for(const k of Object.keys(localStorage))if(/^udtl-(submitted|proposal)-/.test(k))localStorage.removeItem(k)});
  await go('participant','requests');
  await p.getByText(/Отклонено · Исправь текст отзыва/).waitFor();
  await shot('declined');
  await p.getByRole('button',{name:'Исправить заявку'}).click();
  await panel.locator('img:not([hidden])').waitFor();
  assert.equal(await body.inputValue(),review);
  assert(await p.locator('#package-request input[value=B]').isChecked());
  await body.fill('Заметная кислинка, послевкусие апельсина.');
  await cta.click();await p.getByText(/Заявка отправлена/).waitFor();
  await go('owner','queue/product');
  assert.equal(await p.textContent('.proposal-review p'),'Заметная кислинка, послевкусие апельсина.');
  await p.click('.drink-review .primary');
  await p.getByText('Все заявки рассмотрены.').waitFor();
  await go('participant','requests');
  await p.getByText('Открыть напиток').click();
  assert.equal(await p.textContent('.personal-result .tier'),'B');
  await go('participant','photos');
  await p.locator('.need-photo').first().waitFor();
  assert(!calls.some(r=>r.op==='find_covers'));
  await go('owner','photos');
  const found=p.locator('.cover-suggestion').first();
  await found.locator('summary').click();
  await found.evaluate(el=>el.scrollIntoView({block:'center'}));
  await shot('source');
  const code=await found.evaluate(e=>e.previousElementSibling.querySelector('small:last-child').textContent);
  await found.getByText('Опубликовать фото').click();
  await p.getByText('Фото опубликовано',{exact:true}).waitFor();
  await go('owner','photos');
  await found.waitFor();
  assert.equal(await p.locator('.need-photo').filter({hasText:code}).count(),0);
  await found.locator('summary').click();
  await found.getByText('Пропустить').click();
  await p.waitForFunction(()=>!document.querySelector('.cover-suggestion[open]'));
  assert.deepEqual(errors,[]);
  console.log('PASS',engine.name(),'restore, reconnect, remote receipt, reason, correction and owner-only external photo decisions')
 }finally{await browser?.close();server.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
