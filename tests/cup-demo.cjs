// Feed either the --cups HTML file or a local test server URL to Playwright.
const {chromium}=require('playwright');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
 const input=process.argv[2]||'cups.html';
 const local=/^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(input);
 const url=local?input:'https://udtl.test/cups.html';
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},colorScheme:'dark'}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(20000);
  await p.route(/^https?:/,r=>{
   if(!local&&r.request().url()===url)return r.fulfill({path:path.resolve(input)});
   if(local&&new URL(r.request().url()).origin===new URL(url).origin)return r.continue();
   errors.push('Unexpected request');return r.abort()
  });
  const ready=()=>p.locator('#launch').waitFor({state:'detached'});
  const xp=()=>p.textContent('#achievements .level-line span');
  await p.goto(url);await ready();assert.equal(await xp(),'0 XP');
  assert.deepEqual(await p.locator('main h1').allTextContents(),['Профиль']);
  assert.equal(await p.locator('main .cup-badge').count(),1);
  assert.equal(await p.locator('.account + #achievements .level-row .cup-badge').count(),1);
  assert.equal(await p.locator('#achievements + #demo-cups').count(),1);
  await p.click('#demo-gallery');
  assert.equal(await p.locator('.cup-tile.locked').count(),14);
  await p.click('#levels-back');
  await p.click('#achievements .level-link');
  await p.click('#achievements-back');
  const model=await p.waitForSelector('#demo-stage:not(.flat) #demo-model');
  await p.fill('#demo-amount','13');await p.click('#demo-grant button');
  assert.equal(await xp(),'13 XP');
  assert.ok(await model.evaluate(el=>el===document.querySelector('#demo-model')&&el.width>0));
  // Previewing locked artwork in the demo cannot grant a level or mark a
  // future reward as seen. The ordinary gallery must still show the locks.
  const history=()=>p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('udtl-cup-view-'))
   .sort().map(k=>[k,localStorage.getItem(k)]));
  const before=await history();
  await p.click('#demo-browse');
  assert.equal(await p.locator('[data-sample]').count(),15);
  await p.click('[data-sample="15"]');
  await p.waitForSelector('.cup-art[data-level="15"][data-playback="still"]');
  assert.equal(await p.textContent('#cup-name'),'Горный хрусталь');
  await p.click('.sample-fill button:last-child');
  assert.equal(await p.textContent('.sample-fill [aria-pressed=true]'),'Полный');
  await p.click('.dismiss');await p.waitForSelector('.cup-dialog',{state:'detached'});
  assert.deepEqual(await history(),before);
  await p.click('#demo-return');assert.equal(await xp(),'13 XP');
  await p.click('#demo-gallery');
  assert.equal(await p.locator('.cup-tile.locked').count(),14);
  await p.click('#levels-back');
  await p.click('#demo-next');assert.equal(await xp(),'40 XP');
  await p.waitForSelector('#xp-notice.promoted');
  assert.equal(await p.locator('.cup-dialog').count(),0);
  await p.reload();await ready();assert.equal(await xp(),'40 XP');
  await p.click('#demo-max');assert.equal(await xp(),'2000 XP');
  console.log('PASS custom amount, level-up, reload and max');
  // Record stages atomically. The pause between two levels is only 260ms.
  await p.evaluate(()=>{
   window.stages=[];window.upgrades=[];window.badgeNodes=new Set();
   new MutationObserver(()=>{
    const a=document.querySelector('.cup-art');
    const badge=document.querySelector('[data-upgrade]');
    if(badge){
     if(a)throw Error('Badge played before the 3D viewer closed');
     window.badgeNodes.add(badge);
     const n=Number(badge.dataset.upgrade);
     if(window.upgrades.at(-1)!==n)window.upgrades.push(n)
    }
    if(!a)return;
    const event=a.dataset.level+':'+a.dataset.playback;
    if(window.stages.at(-1)!==event){window.stages.push(event);console.log(event)}
   }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-playback','data-upgrade']})
  });
  p.on('console',msg=>{if(msg.text().endsWith(':still'))console.log(msg.text())});
  await p.click('#demo-all');
  await p.waitForSelector('.cup-auto[aria-pressed=true]');
  await p.waitForSelector('.cup-auto[aria-pressed=false]',{timeout:150000});
  const expected=Array.from({length:15},(_,i)=>['playing','still'].map(s=>(i+1)+':'+s)).flat();
  assert.deepEqual(await p.evaluate(()=>window.stages),expected);
  assert.deepEqual(await p.evaluate(()=>window.upgrades),[]);
  assert.equal(await p.locator('.cup-art canvas').count(),1);
  await p.click('.dismiss');await p.waitForSelector('.cup-dialog',{state:'detached'});
  await p.waitForSelector('#achievements [data-upgrade="1"]');
  await p.locator('#achievements .level-cup').evaluate(el=>{
   const icon=el.getBoundingClientRect(),screen=el.closest('main').getBoundingClientRect();
   if(icon.top<screen.top||icon.bottom>screen.bottom)throw Error('Badge out of view')
  });
  assert.equal(await p.locator('.cup-return,#xp-notice').count(),0);
  await p.waitForSelector('#achievements [data-upgrade]',{state:'detached',timeout:45000});
  assert.deepEqual(await p.evaluate(()=>window.upgrades),Array.from({length:15},(_,i)=>i+1));
  assert.equal(await p.evaluate(()=>window.badgeNodes.size),1);
  await p.click('#demo-gallery');
  assert.equal(await p.locator('.cup-tile .awaiting').count(),0);
  assert.equal(await p.locator('[data-cup]').count(),15);
  await p.click('#levels-back');await p.click('#demo-reset');
  await p.reload();await ready();assert.equal(await xp(),'0 XP');
  await p.click('#demo-watch');await p.waitForSelector('.cup-art[data-playback=playing]');
  assert.deepEqual(errors,[]);
  console.log('PASS 15 full 3D and badge transitions, final icons, reset and no external requests')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
