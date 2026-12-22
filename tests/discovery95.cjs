// Isolated test accounts, fake transport and catalogue. Capture only on request.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const {createStage}=require('../tools/staging.cjs');

async function visit(host,small){
 const prior=process.env.PRIOR==='1',capture=process.env.CAPTURE;
 // On CI the preinstalled browser is Chrome. NARROW=1 requires real WebKit.
 const ios=small&&(process.env.NARROW||require('node:fs').existsSync(webkit.executablePath()));
 const browser=await (ios?webkit:chromium).launch({executablePath:ios?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const p=await browser.newPage({viewport:small?{width:320,height:589}:{width:390,height:844},deviceScaleFactor:small?1:2,
   isMobile:true,hasTouch:true,colorScheme:small?'light':'dark',locale:'ru-RU',serviceWorkers:'block',reducedMotion:small?'reduce':'no-preference'});
  const errors=[];
  p.setDefaultTimeout(15500);
  p.on('dialog',d=>d.accept());p.on('pageerror',err=>errors.push(err.message));
  await p.route(/^https?:/,r=>{
   if(new URL(r.request().url()).origin===host)return r.continue();
   errors.push('outbound');return r.abort()
  });
  const click=s=>p.locator(s).first().click(),tab=i=>click('nav [data-tab="'+i+'"]');
  const go=async path=>{
   await p.goto(host+(prior?'/before':'')+'/index.html'+path);
   await p.locator('#launch').waitFor({state:'detached'});
   await p.waitForSelector('nav [data-tab="0"]')
  };
  const page=async label=>{
   await p.waitForTimeout(capture?870:small?60:485);
   const spill=await p.evaluate(()=>Array.from(document.querySelectorAll('main, .award-log button, .choice, dialog[open], .challenge, #recent-scans, .taste-tabs'))
    .filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.id||x.className));
   assert.deepEqual(spill,[],label);
   if(capture)await p.screenshot({path:capture+'/'+(prior?'old-':'new-')+label+'.png'})
  };
  const center=sel=>p.locator(sel).first().evaluate(el=>el.scrollIntoView({block:'center'}));
  await go('?demo=discovery');
  await p.waitForSelector('[data-cat]');await page('home');
  if(prior){
   await tab(3);await click('#pass-entry100');await click('[data-section-tab=stats]');await center('#picked');await page('picks');
   await tab(1);await p.fill('#query','Манго и гуава');await click('[data-match]')
  }else{
   assert(!(await p.innerText('#home-picks')).includes('Колд-брю'));
   if(!small){
    const cdp=await p.context().newCDPSession(p);
    await center('#home-picks .choice-rail');
    const {x,y,width,height}=await p.locator('#home-picks .choice-rail').boundingBox();
    for(let i=0;i<9;i++){
     await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:x+width*.86-i*24,y:y+height*.56}]});
     await p.waitForTimeout(20)
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await p.waitForFunction(()=>document.querySelector('#home-picks .choice-rail')?.scrollLeft>25);
   }
   await click('#open-picks');await click('#taste11');await p.waitForSelector('#choice-peers .choice');
   assert.equal(await p.locator('.choice-group').count(),6);
   const titles=await p.locator('.choice-group .choice b').allTextContents();
   assert.equal(new Set(titles).size,titles.length);
   assert(await p.locator('#choice-liked .choice').count());
   assert(await p.locator('#choice-recent .choice').count());
   await page('picks');
   await click('#choice-top .choice');await p.waitForSelector('#friend-marks .tier');
   assert.match(await p.textContent('.forecast'),/Скорее всего/);
   assert.match(await p.textContent('#friend-marks'),/Мира/);
  }
  await page('detail');
  if(!prior){
   await click('#to-picks');await p.waitForSelector('#choice-top');
   assert.equal(await p.evaluate(()=>document.activeElement?.dataset.choice),'0')
  }
  if(!prior){
   for(const [i,selector,back] of [[0,'[data-cat]','#to-rank'],[1,'.collection','#to-lists']]){
    await tab(i);await click(selector);
    const category=await p.textContent('.board-heading h1');
    await click('.board-actions [data-add]');
    await p.setInputFiles('#scan-photo','tests/fixtures/ean8.png');
    await p.waitForSelector('#to-scan-board');
    assert.equal(await p.getAttribute('#edit','aria-haspopup'),null);
    await click('#to-scan-board');
    assert.equal(await p.textContent('.board-heading h1'),category);
    await click(back)
   }
  }
  await tab(1);await p.fill('#query','грйепфрут');
  if(!prior)assert.match(await p.innerText('#matches'),/грейпфрут/);
  await page('search');
  await tab(2);await click('.scan-start .scan-button');
  await p.setInputFiles('#scan-photo','tests/fixtures/ean8.png');await p.waitForSelector('#to-add');
  if(!prior)assert.equal(await p.locator('.forecast').count(),1);
  await page('scan');await click('#to-add');
  if(!prior){
   await p.waitForLoadState('networkidle');await p.reload();await p.locator('#launch').waitFor({state:'detached'});await tab(2);
   await p.waitForSelector('[data-recent-scan]');await center('#recent-scans');
  }
  await page('scans');
  if(!prior){
   await click('[data-recent-scan]');await click('#edit');
   await p.waitForSelector('#scanner');
   assert.equal(await p.getAttribute('#edit','aria-haspopup'),'dialog');
   await click('#scanner .dismiss');await click('#to-add');
   await click('#clear-scans');assert.equal(await p.locator('#recent-scans').count(),0);
  }
  await tab(3);await click('[data-friend="531208644"]');await click('#taste-open');
  await p.waitForSelector('.taste-tabs');await page('friends');
  if(!prior){
   await click('[data-taste-filter=favorites]');assert(await p.locator('.taste-rows button').count()>0)
  }
  await tab(3);if(!prior)await click('[data-pane=awards]');await click('.level-link');
  await p.waitForSelector('[data-award=star]');await p.waitForTimeout(480);
  if(await p.locator('#medal-notice').count())await click('#medal-notice .dismiss');
  const balance=await p.textContent('.level-line span');
  if(!prior){
   assert.equal(await p.locator('[data-award]').count(),15);
   assert.equal(await p.locator('.photo-medals [data-goal]').count(),5);
   await p.waitForSelector('#streak-open');
   assert.match(await p.innerText('#open-challenge'),/XP/);
  }
  await center('.award-grid');await page('awards');
  await click('[data-award=star]');await p.waitForSelector('.award-dialog');await page('star');
  if(!prior){
   const model='.award-stage canvas';
   await click(model);await p.waitForSelector(model+'[data-side=back]');
   if(!small){
    await click('.replay-award');await click('.replay-award');
    await p.waitForSelector(model+'[data-side=front]');
   }else assert.equal(await p.locator('.award-spark').count(),0)
  }
  await click('.award-dialog .dismiss');
  if(!prior){
   await click('#history-view');await p.waitForSelector('[data-replay]');
   assert.equal(await p.locator('[data-replay]').count(),parseInt(await p.textContent('.award-heading span')));
   await center('[data-replay="2"]');await page('history');
   await click('[data-replay]');await p.waitForSelector('.award-dialog,#medal-dialog');
   await click('dialog[open] .dismiss');assert.equal(await p.textContent('.level-line span'),balance);
   await click('#open-challenge');await p.waitForSelector('#xp-week[open]')
  }else{
   await click('#xp-open');await click('#xp-week summary')
  }
  await center('#xp-week');await page('week');
  if(!prior){
   await center('#xp-streak');await page('streak');
   const factor=await p.innerText('.streak-title strong');
   assert.equal(await p.locator('.streak-steps [aria-current] b').innerText(),factor);
   assert.equal(await p.locator('.streak-steps span').count(),5);
   await click('#xp-ledger summary');await center('#xp-ledger');await page('ledger');
   const sums=await p.locator('.xp-sum b').allTextContents();
   assert.equal(sums.reduce((sum,t)=>sum+parseInt(t),0),parseInt(balance));
   assert(sums.includes('2500 XP')&&sums.includes('925 XP'));
   await click('#xp-calc summary');
   if(factor==='×1,5')assert.equal(await p.textContent('#xp-total'),'+105 XP')
  }
  if(!prior){
   await p.waitForLoadState('networkidle');
   await go('?#foryou');await click('[data-prefer="Ягоды"]');
   await p.waitForSelector('[data-prefer="Ягоды"][aria-pressed=true]');
   await p.waitForLoadState('networkidle');await p.reload();await p.waitForSelector('[data-prefer="Ягоды"][aria-pressed=true]');
   await p.locator('#launch').waitFor({state:'detached'});await page('cold')
  }
  assert.deepEqual(errors,[]);
  console.log('PASS '+(prior?'baseline':small?(ios?'WebKit 320 reduced':'Chromium 320 reduced'):'Chromium 390 touch')+' recommendations, friend votes, scans, history, medals and challenge')
 }finally{await browser.close()}
}
(async()=>{
 const external=Number(process.env.LOCAL_COMPARE_PORT);
 const app=external?null:await createStage();
 if(app){app.listen(0,'127.0.0.1');await once(app,'listening')}
 const host='http://127.0.0.1:'+(external||app.address().port);
 try{
  if(!process.env.NARROW)await visit(host,false);
  if(process.env.NARROW||!process.env.CAPTURE)await visit(host,true)
 }finally{app?.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
