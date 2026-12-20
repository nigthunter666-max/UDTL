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
   assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('main,.daily-log,dialog[open],.week-story,.month-book,.daily-dates,.week-bars'))
    .filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.id||x.className)),[]);
   if(capture)await p.screenshot({path:capture+'/'+(small?'light-':'')+name+'.png'})
  };
  const path=host+'/index.html?demo=activity';
  await p.goto(path+'#calendar');await p.locator('#launch').waitFor({state:'detached'});
  const toggle=p.locator('.daily-log input');
  await p.waitForSelector('.daily-log input:enabled');
  assert(await toggle.isChecked());
  assert.equal(await p.locator('.daily-figure b').last().innerText(),'8 дней');
  assert.match(await p.innerText('.frost-line'),/Заморозки · [0-3] из 3/);
  await check('calendar');
  const prev='.month-heading button:first-child',next='.month-heading button:last-child';
  await click(prev);await click(next);await click(prev);await click(next);
  await click('.daily-dates [aria-current=date]');await click('.daily-overview');
  await p.waitForSelector('#calendar-open');await click('#xp-back');await p.waitForSelector('.daily-log input:enabled');
  await toggle.click();await p.waitForSelector('.daily-log input:enabled:not(:checked)');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});await p.waitForSelector('.daily-log input:enabled');
  assert(!await toggle.isChecked());
  await toggle.click();await p.waitForSelector('.daily-log input:enabled:checked');
  await tab(2);await p.waitForSelector('.race-list li.mine');
  assert.equal(await p.locator('.race-list li').count(),3);
  await click('.period button:nth-child(2)');await check('race');
  await click('.champion-btn');await p.waitForSelector('.award-stage canvas');await check('trophy');
  await click('.award-dialog .dismiss');await tab(3);await p.waitForSelector('.replay-crown');
  await check('summary');
  await click('#share-week');await p.waitForSelector('#tier-export img:not([hidden])');
  assert.deepEqual(await p.locator('#tier-export img').evaluate(async el=>{await el.decode();return [el.naturalWidth,el.naturalHeight]}),[1080,1350]);
  if(capture&&!small)require('fs').writeFileSync(capture+'/week.png',Buffer.from(await p.locator('#tier-export img').evaluate(async el=>Array.from(new Uint8Array(await (await fetch(el.src)).arrayBuffer())))));
  await check('poster');await click('#tier-export .dismiss');
  await click('.period button:first-child');await p.waitForSelector('.week-story');
  await tab(1);fail=true;await tab(2);await p.waitForSelector('.daily-log button:has-text("Повторить")');
  fail=false;await click('.daily-log button:has-text("Повторить")');await p.waitForSelector('.race-list');
  await click('#daily-back');await click('[data-pane=awards]');await p.waitForSelector('#activity-link');await click('#activity-link');await p.waitForSelector('.daily-dates');
  await click('nav [data-tab="0"]');await click('[data-rank-view=friends]');
  await p.waitForSelector('.feed-card .feed-rating');
  assert.equal(await p.locator('#daily-body').count(),0);
  await p.goto(host+'/index.html?#week');await p.locator('#launch').waitFor({state:'detached'});await p.waitForSelector('.week-story');
  await click('.period button:nth-child(2)');await p.waitForSelector('text=Пока нет итогов');
  await tab(1);await p.waitForSelector('.daily-log input:enabled');assert(!await toggle.isChecked());
  assert.deepEqual(errors,[]);
  console.log('PASS '+(small?'WebKit reduced motion 320':'Chromium touch 390')+' activity, reminders, repeat navigation, rankings, medals, sharing and errors')
 }finally{await browser.close();app.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
