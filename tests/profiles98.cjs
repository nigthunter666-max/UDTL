const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const {createStage}=require('../tools/staging.cjs');
(async()=>{
 const small=process.env.NARROW==='1',stage=await createStage({legacyProfile:true});
 stage.listen(0,'127.0.0.1');await once(stage,'listening');
 const host='http://127.0.0.1:'+stage.address().port;
 const b=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const p=await b.newPage({viewport:small?{width:320,height:640}:{width:390,height:844},deviceScaleFactor:1,
   locale:'ru-RU',hasTouch:true,isMobile:true,serviceWorkers:'block',colorScheme:small?'light':'dark',
   reducedMotion:small?'reduce':'no-preference'});
  const errors=[];
  p.setDefaultTimeout(11000);
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
  let offline=false,records=0,visit=0;
  await p.route(/^https?:/,r=>{
   const url=new URL(r.request().url());
   if(url.origin!==host){errors.push(url.origin);return r.abort()}
   if(url.pathname==='/_stage/rpc'&&r.request().postDataJSON().name==='udtl_records98'){
    records++;if(offline)return r.abort()
   }
   return r.continue()
  });
  const click=s=>p.locator(s).first().click(),ready=s=>p.waitForSelector(s);
  const pins=()=>p.locator('[data-pin]').evaluateAll(nodes=>nodes.map(el=>el.dataset.pin));
  async function go(demo){
   await p.goto(host+'/index.html?demo='+demo+'&layout=classic&visit='+(++visit)+'#profile');
   await p.locator('#launch').waitFor({state:'detached'});
   if(!await p.locator('#style-open').count())await click('nav [data-tab="3"]');
   await ready('#style-open')
  }
  async function fit(){
   await p.waitForTimeout(330);
   assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('main,.shelf-label,.account>*,.look-rack,.pin-mark,.record-grid,.record-score,.spotlight98,.style-item,.style-tabs,.records98'))
    .filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>[x.className,x.scrollWidth,x.clientWidth])),[]);
   // Profile backgrounds (including Prism's rings) extend past the crop.
   // Text and all interactive content must stay inside the card.
   assert.equal(await p.locator('.account').evaluateAll(cards=>cards.every(card=>{
    const rect=card.getBoundingClientRect();
    return [...card.querySelectorAll('button,.identity,.stats,.look-rack')].every(node=>{
     const r=node.getBoundingClientRect();
     return !r.width||r.left>=rect.left-1&&r.right<=rect.right+1
    })
   })),true);
   assert.equal(await p.locator('.pin-mark').evaluateAll(nodes=>nodes.every(n=>{
    const a=n.querySelector('.medal-art'),label=n.nextElementSibling;
    return a&&label&&a.getBoundingClientRect().bottom<=label.getBoundingClientRect().top+1
   })),true);
   if(small)assert.equal(await p.locator('.scene-enter98').count(),0)
  }
  const base='activity';
  await go(base);await ready('#activity-link');await fit();
  assert.match(await p.innerText('[data-spotlight]'),/Манго и лайм/);
  await click('#activity-link');await ready('.record-grid');await fit();
  assert.deepEqual(await p.locator('.record-grid b').allTextContents(),['8','445','6']);
  assert.equal(await p.locator('.battle98,.record-score').count(),0);await click('#daily-back');
  await click('[data-edit-pins]');await ready('[data-choice=winner]');
  for(const id of ['winner','fire7','monthly'])await click('[data-choice='+id+']');
  await click('[data-choice=weekly]');assert.match(await p.innerText('#style-message'),/уже три/);
  await fit();
  await click('[data-style-tab=background]');await click('[data-choice=space]');
  await click('[data-style-tab=frame]');await click('[data-choice=crystal]');
  await p.selectOption('#month-pick98','1');
  await click('#style-save');await ready('[data-pin=monthly]');
  const wanted=['winner','fire7','monthly'];
  assert.deepEqual(await pins(),wanted);
  await go(base);await ready('.account.scene-space .frame-crystal');await fit();
  assert.deepEqual(await pins(),wanted);assert.match(await p.innerText('[data-spotlight]'),/Колд-брю/);
  assert.equal(await p.locator('.scene-enter98').count(),small?0:1);
  for(const id of wanted){
   await click('[data-pin='+id+']');
   await ready('dialog .award-stage canvas');await click('dialog.award-dialog .dismiss');
   await p.locator('dialog.award-dialog').waitFor({state:'detached'})
  }
  await click('[data-spotlight]');await click('#to-profile');await ready('#activity-link');
  offline=true;await go(base);assert.deepEqual(await pins(),wanted);
  await click('#activity-link');await ready('.records98 .ghost');
  offline=false;await click('.records98 .ghost');await ready('.record-grid');await click('#daily-back');await ready('[data-pin]');
  const before=records;
  await click('[data-friend="531208644"]');await ready('#peer .account');
  await ready('#peer [data-pin]');await fit();
  assert.equal(await p.locator('.records98,[data-edit-pins]').count(),0);assert.equal(records,before);
  await click('#peer [data-pin]');await ready('dialog.award-dialog');
  assert.match(await p.innerText('.award-dialog'),/Медаль друга/);
  assert.equal(await p.locator('.replay-award').count(),0);await click('dialog.award-dialog .dismiss');
  await go('medals');await ready('#activity-link');
  await click('#style-open');await click('[data-style-tab=badges]');await click('[data-choice=photo50]');
  await click('#style-save');await ready('[data-pin=photo50]');await fit();
  assert.equal(await p.locator('.photo-ribbon').count(),0);
  await click('[data-pin=photo50]');await ready('#medal-model');await click('#medal-dialog .dismiss');
  assert.deepEqual(errors,[]);
  console.log('PASS',small?'WebKit / 320 reduced':'Chromium / 390','3D shelf, month pick, stats, reload, private results, peer, retry and photo')
 }finally{await b.close();stage.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
