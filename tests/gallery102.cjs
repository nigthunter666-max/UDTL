// Two roles in a disposable UDTL session. No real accounts or external traffic.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const {once}=require('node:events');
(async()=>{
 const small=process.env.NARROW==='1',stage=await createStage();
 stage.listen(0,'127.0.0.1');await once(stage,'listening');
 const host='http://127.0.0.1:'+stage.address().port;
 const b=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const p=await b.newPage({viewport:small?{width:320,height:640}:{width:390,height:844},deviceScaleFactor:1,
   locale:'ru-RU',hasTouch:true,isMobile:true,serviceWorkers:'block',colorScheme:small?'light':'dark',
   reducedMotion:small?'reduce':'no-preference'});
  const errors=[];let fail=false,writes=0,visit=0;
  p.setDefaultTimeout(15500);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await p.route(/^https?:/,r=>{
   const url=new URL(r.request().url());
   if(url.origin!==host){errors.push(url.origin);return r.abort()}
   if(url.pathname==='/_stage/fn'){
    const {name,args}=r.request().postDataJSON();
    if(name==='profile-style'&&args.op==='save'){
     writes++;if(fail)return r.fulfill({status:503,body:''})
    }
   }
   return r.continue()
  });
  const click=s=>p.locator(s).first().click(),ready=s=>p.waitForSelector(s);
  const go=async(route,role='',demo='passport')=>{
   if(visit)await p.waitForLoadState('networkidle');
   await p.goto(host+'/?demo='+demo+'&visit='+(++visit)+role+'#'+route);
   await p.locator('#launch').waitFor({state:'detached'})
  };
  const pins=()=>p.locator('[data-pin]').evaluateAll(nodes=>nodes.map(el=>el.dataset.pin));
  const shot=async label=>{
   await p.waitForTimeout(330);
   if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+label+(small?'-small':'')+'.png'});
   assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('main,.look-rack,.pin102,.replace102,.style-item,#filter102,dialog[open],.style-item-label,button[data-pin]'))
    .filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+1).map(x=>[x.className,x.scrollWidth,x.clientWidth])),[])
  };
  const close=async()=>{await click('dialog[open] .dismiss');await p.locator('dialog[open]').waitFor({state:'detached'})};
  const action='[data-toggle-pin]';
  const pin=async()=>{await click(action+':enabled');await ready(action+'[aria-pressed=true]:enabled')};
  const filter=async key=>p.selectOption('#filter102 select',key);
  await go('founder');await ready('.award-stage canvas');await ready(action+':enabled');
  assert.match(await p.innerText('.award-dialog'),/№ 00001/);await shot('founder');
  fail=true;await click(action);await p.getByText(/Не удалось сохранить/).first().waitFor();
  assert.equal(await p.getAttribute(action,'aria-pressed'),'false');fail=false;
  await p.locator(action).evaluate(b=>{b.click();b.click()});
  await ready(action+'[aria-pressed=true]:enabled');assert.equal(writes,2);
  await close();await go('collections');await click('[data-award="1"]');await pin();await close();
  await click('[data-award="2"]');await ready('.award-dialog');assert.equal(await p.locator(action).count(),0);await close();
  await go('season');await click('[data-trophy="1"]');await pin();await close();
  await go('profile');await ready('[data-pin="brand:Burn"] .medal-art[style]');
  assert.deepEqual(await pins(),['founder-1','brand:Burn','season6']);await shot('shelf');
  await click('[data-edit-pins]');await ready('[data-choice="season6"]');await ready('#filter102 select');
  await p.waitForSelector('#filter102 option[value=brand]',{state:'attached'});
  await filter('special');assert.equal(await p.locator('[data-choice]').count(),1);
  await filter('brand');assert.ok(await p.locator('[data-choice]').count()>=100);
  await click('[data-choice="brand:Monster Energy"]');assert.ok(await p.isDisabled('#style-save'));await click('[data-untry]');
  await filter('game');assert.equal(await p.locator('[data-choice]').count(),3);
  await filter('season');assert.equal(await p.locator('[data-choice]').count(),3);
  await filter('earned');await p.locator('#style-back').scrollIntoViewIfNeeded();
  await shot('gallery');
  await p.locator('[data-swap="0"]').press('Enter');
  assert.ok(await p.locator('[data-swap="0"]').evaluate(el=>el===document.activeElement));
  await click('[data-swap="1"]');await click('#style-save');await ready('[data-pin="founder-1"]');
  assert.deepEqual(await pins(),['brand:Burn','season6','founder-1']);
  await go('profile','&as=participant');await click('[data-friend="426981735"]');
  await ready('#peer [data-pin="brand:Burn"] .medal-art[style]');
  assert.deepEqual(await pins(),['brand:Burn','season6','founder-1']);await shot('friend');
  await click('[data-pin="founder-1"]');await ready('.award-stage canvas[data-side=front]');
  await p.locator('.award-stage canvas').tap();await ready('.award-stage canvas[data-side=back]');
  assert.match(await p.innerText('.award-dialog'),/№ 00001/);
  assert.equal(await p.locator(action+',.replay-award,[data-edit-pins]').count(),0);await shot('number');await close();
  await click('[data-pin="brand:Burn"]');await ready('.award-stage canvas');assert.match(await p.innerText('.award-dialog'),/Burn/);await close();
  await go('season');await click('[data-trophy="0"]');await click(action+':enabled');await ready('[data-replace="2"]');
  await shot('replace');await click('[data-replace="1"]');await ready(action+'[aria-pressed=true]:enabled');await close();
  await go('profile');await ready('[data-pin="season3"]');assert.deepEqual(await pins(),['brand:Burn','season3','founder-1']);
  await click('[data-pin="season3"]');await click(action+'[aria-pressed=true]:enabled');
  await ready(action+'[aria-pressed=false]:enabled');await close();assert.deepEqual(await pins(),['brand:Burn','founder-1']);
  await click('[data-edit-pins]');await ready('#filter102 select');
  await go('profile','','medals');await click('.photo-ribbon');await click('[data-choose="50"]');
  const viewport=p.viewportSize();
  for(const [width,height] of [[320,568],[375,710]]){
   await p.setViewportSize({width,height});await ready('#medal-prism');
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   const box=await p.locator('#medal-dialog').evaluate(d=>({
    overflow:[d.scrollHeight-d.clientHeight,d.scrollWidth-d.clientWidth],
    button:d.querySelector('[data-choose]').offsetWidth,model:d.querySelector('canvas').clientWidth,
    rows:[...d.children].map(c=>c.offsetHeight)
   }));
   assert.ok(box.overflow.every(px=>px<=1)&&box.model>=94&&box.button>=44,'Photo actions at '+height+' '+JSON.stringify(box))
  }
  await p.setViewportSize(viewport);await click('[data-choose="5"]');await pin();await close();
  await ready('[data-pin="photo5"]');
  await click('#style-open');await click('[data-choice="space"]');await click('#style-prism');
  await pin();await close();await click('#style-save');await ready('.account.scene-space [data-pin="photo50"]');
  assert.deepEqual(await pins(),['photo5','photo50']);
  assert.deepEqual(errors,[]);
  console.log('PASS',small?'WebKit / 320 reduced':'Chromium / 390','1.0.2 owner and friend, founder serial, brand, season, photo, filters, order, replacement, retries and double taps')
 }finally{await b.close();stage.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
