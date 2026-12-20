const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const {createStage}=require('../tools/staging.cjs');
(async()=>{
 const small=process.env.NARROW==='1',capture=process.env.CAPTURE,app=await createStage();
 app.listen(0,'127.0.0.1');await once(app,'listening');
 const host='http://127.0.0.1:'+app.address().port;
 const browser=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const p=await browser.newPage({viewport:small?{width:320,height:589}:{width:390,height:844},deviceScaleFactor:small?1:2,
    hasTouch:true,isMobile:true,locale:'ru-RU',serviceWorkers:'block',colorScheme:small?'light':'dark',reducedMotion:small?'reduce':'no-preference'});
  p.setDefaultTimeout(10500);
  const errors=[];
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.message.slice(0,160))});
  let fail=false;
  await p.route(/^https?:/,async r=>{
   const url=new URL(r.request().url());
   if(url.origin!==host){errors.push('outbound');return r.abort()}
   if(fail&&url.pathname.endsWith('/rpc')&&r.request().postData().includes('udtl_competitions97'))return r.abort();
   return r.continue()
  });
  const click=s=>p.locator(s).first().click(),tab=n=>click('.daily-tabs button:nth-child('+n+')');
  const check=async name=>{
   await p.waitForTimeout(420);
   if(capture)await p.screenshot({path:capture+'/'+(small?'light-':'')+name+'.png'});
   assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('main,.daily-tabs,.daily-log,dialog[open],.month97,.race-list,.daily-tabs button,.xp-totals,.race-prefs'))
    .filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>[x.tagName,x.id||x.className,x.scrollWidth,x.clientWidth,x.textContent.slice(0,18)])),[]);

  };
  const path=host+'/index.html?demo=activity';
  const ready=async sel=>{await p.waitForSelector(sel);await p.waitForTimeout(100)};
  const selectPeriod=n=>click('#daily-body > .daily-log > .period button:nth-child('+n+')');
  const overview=async name=>{await p.evaluate(()=>document.querySelector('main').scrollTo(0,0));await check(name)};
  await p.goto(path+'#duels/aaaa0000-0000-0000-0000-000000000001');
  await p.locator('#launch').waitFor({state:'detached'});
  await click('[data-pane=awards]');await ready('#activity-link');assert.equal(await p.locator('#invite97').count(),0);
  await click('#activity-link');await ready('.record-grid');await check('calendar');
  assert.equal(await p.locator('.daily-tabs button').count(),3);
  assert.equal(await p.locator('[data-pref=invite]').count(),0);
  await tab(1);await ready('.race-prefs summary');
  await click('.race-prefs summary');await ready('[data-pref=lead]:enabled');
  for(const name of ['lead','passed','summary']){
   await click('[data-pref='+name+']');await ready('[data-pref='+name+'][aria-checked=true]')
  }
  await check('preferences');
  await tab(2);await ready('.race-list');await selectPeriod(3);await overview('month-board');
  assert.match(await p.innerText('.champion-btn'),/Чемпион месяца/);
  await click('.champion-btn');await ready('dialog canvas');await check('month-award');await click('.award-dialog .dismiss');
  await tab(3);await ready('.week-delta');await selectPeriod(3);
  await ready('.month-chart');await overview('monthly');
  await click('.results .period button:nth-child(2)');await ready('.month97 .replay-crown');
  await check('previous');
  const slider=p.locator('.month-pick input');await slider.press('Home');
  assert.match(await p.innerText('.month-pick output'),/^1 /);
  await click('#share-month');await ready('#tier-export img:not([hidden])');
  assert.deepEqual(await p.locator('#tier-export img').evaluate(async el=>{await el.decode();return [el.naturalWidth,el.naturalHeight]}),[1080,1350]);
  if(capture&&!small)require('fs').writeFileSync(capture+'/month.png',Buffer.from(await p.locator('#tier-export img').evaluate(async el=>Array.from(new Uint8Array(await (await fetch(el.src)).arrayBuffer())))));
  await check('month-poster');await click('#tier-export .dismiss');
  await tab(1);await click('.race-prefs summary');await ready('[data-pref=lead][aria-checked=true]');
  fail=true;await tab(2);await ready('.daily-log button:has-text("Повторить")');
  fail=false;await click('.daily-log button:has-text("Повторить")');await ready('.race-list');
  assert.equal(await p.locator('.race-list li.mine .xp-totals strong').count(),2);
  await selectPeriod(2);await ready('.xp-totals strong:nth-child(2).selected');
  await tab(3);await tab(1);await tab(2);await ready('.race-list');
  // Adjust only the isolated response. The production component, clock and
  // award calculations run unchanged for each milestone and protected date.
  let target=7;
  await p.route(host+'/_stage/rpc',async route=>{
   // Let photos and settings use their normal transport. In WebKit a pending
   // intercepted photo can otherwise be aborted by the next date fixture.
   if(route.request().postDataJSON()?.args?.op!=='get')return route.fallback();
   const response=await route.fetch(),json=await response.json();
   if(Array.isArray(json?.data?.xpHistory)){
    const day=86400000,now=Date.parse('2027-03-19T13:00:00Z')+target*day;
    Object.assign(json.data,{xpNow:now,freezeFrom:Math.floor(now/day)-130,
     xpHistory:(target?Array.from({length:target},(_,i)=>i):[2,4,5]).map(i=>{
      const at=now-i*day-5000;
      return {cat:'Чай',name:'Оценка '+i,at,xpMeta:{first:at,added:true},reviewed:true}
     })})
   }
   await route.fulfill({response,json})
  });
  for(target of (small?[7,0]:[7,14,30,60,100,0])){
   await p.waitForLoadState('networkidle');
   await p.goto(path+'&streak='+target+'#calendar');
   await p.locator('#launch').waitFor({state:'detached'});
   await p.waitForSelector('.daily-figure');
   if(target){
    const t=p.locator('.moment97');
    await t.waitFor({timeout:3800}).catch(async e=>{console.error(target,await p.locator('.daily-stats').innerText());throw e});assert.match(await t.innerText(),new RegExp(target+' '));
    if(small)assert.equal(await t.evaluate(x=>x.getAnimations({subtree:true}).length),0);
    if(target===100)await check('century')
   }else{
    await ready('.last-ice');
    assert.match(await p.innerText('.frost-line'),/1 из 3/);
    if(small)assert.equal(await p.locator('.ice-pop').count(),0)
   }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',small?'WebKit 320 reduced':'Chromium 390','retired links, personal records, XP settings, combined scores, podium, month, PNG and retry')
 }finally{await browser.close();app.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
