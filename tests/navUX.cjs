'use strict';
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
async function test(b,host,width){
 const small=width===320;
 const p=await b.newPage({viewport:{width,height:small?640:844},isMobile:true,hasTouch:true,locale:'ru-RU',serviceWorkers:'block',colorScheme:small?'light':'dark',reducedMotion:small?'reduce':'no-preference'});
 const errors=[];p.setDefaultTimeout(9500);
 p.on('pageerror',e=>errors.push(e.message));
 await p.route(/^https?:/,async r=>{
 const url=new URL(r.request().url());if(url.origin!==host){errors.push(url.origin);return r.abort()}
 if(url.pathname==='/_stage/fn'&&r.request().postDataJSON().args?.op==='feed')return r.fulfill({json:{data:{friends:[]}}});
 if(url.pathname==='/_stage/rpc'&&r.request().postDataJSON().name==='udtl_social35'&&['sync','list'].includes(r.request().postDataJSON().args?.op))return r.fulfill({json:{data:{id:'531208644',items:[]}}});
 return r.continue()
 });
 const wait=s=>p.waitForSelector(s),tap=s=>p.locator(s).first().tap(),tab=n=>tap('nav [data-tab="'+n+'"]'),selected=()=>p.getAttribute('nav [aria-current=page]','data-tab');
 try{
 await p.goto(host+'/?demo=passport&as=participant');
  await p.locator('#launch').waitFor({state:'detached'});
  await wait('#home100');
 await tap('#layout100');
  await wait('[data-do=reset]');
  assert.match(await p.innerText('#back100'),/На главную/);
  await tap('#back100');
 await tap('.h11-daily');
  await wait('.daily-overview');
  assert.equal(await selected(),'0');
 await tap('.daily-overview');
  await wait('#xp-back');
  assert.equal(await selected(),'0');
 await tap('#calendar-open');
  await wait('#daily-back');
  assert.equal(await selected(),'0');
  await tap('#daily-back');
  await tap('#xp-back');
 await tap('.daily-tabs button:last-child');
  await wait('.daily-log .period');
  await tap('#daily-back');
 await p.locator('[data-route100=passport]').evaluate(e=>e.scrollIntoView({block:'center'}));
  await p.waitForTimeout(300);const top=await p.locator('main').evaluate(e=>e.scrollTop);
 await tap('[data-route100=passport]');
  await wait('.license100');
  await tap('#back100');
  await wait('#home100');
  await p.waitForTimeout(450);
 const backTop=await p.locator('main').evaluate(e=>e.scrollTop);console.log('scroll',top,backTop);assert(Math.abs(top-backTop)<3);
 await tab(1);
  await p.fill('#query','Манг');
  await wait('[data-match]');
  assert.match(await p.innerText('#match-count'),/Среди оценённых/);
  await p.fill('#query','Абвгдеёжзикл');
  await wait('.search-empty .match-catalogue');
  const cta=p.locator('.search-empty .match-catalogue');
  assert(await cta.evaluate(e=>{
   const b=e.getBoundingClientRect(),m=e.closest('main').getBoundingClientRect();
   return b.top>=m.top&&b.bottom<=m.bottom+1&&b.height>=44
  }),'whole catalogue action visible without scrolling');
  assert.equal(await p.getAttribute('#query','placeholder'),'Поиск');
  assert.equal(await p.getAttribute('#query','aria-label'),'Поиск в тир-листах по оценённым напиткам');
  assert(await p.getByRole('heading',{name:'Тир-листы',exact:true}).isVisible());
  assert(await p.locator('[role="search"] #query').isVisible());
  await cta.tap();await wait('#drink-search input');
  assert.equal(await p.inputValue('#drink-search input'),'Абвгдеёжзикл');
  await tap('#drink-search .dismiss');await p.locator('#drink-search').waitFor({state:'detached'});
  assert.equal(await p.inputValue('#query'),'Абвгдеёжзикл');
 await p.locator('#reset-filters').press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'query');
 await tap('.collection');await wait('#hide-empty');
 const actions=await p.locator('.board-actions button').evaluateAll(nodes=>nodes.map(n=>{
  const b=n.getBoundingClientRect();return [b.y,b.height]
 }));
 assert.equal(actions.length,2);
 assert(actions.every(([y,h])=>Math.abs(y-actions[0][0])<2&&h>=44),'toggle and scanner share a row');
 await tab(3);
  await tap('[data-pane=awards]');
  await tab(0);
  await tap('[data-rank-view=friends]');
  await wait('#feed-filter:enabled');
  await p.selectOption('#feed-filter','ratings');
  assert.equal(await p.innerText('.rank-head h1'),'Лента');
  assert.equal(await p.innerText('#feed-filter option:checked'),'Без отзыва');
  await tap('[data-feed-scope=friends]');
  await wait('#feed-friends');
  await tap('#feed-friends');
  await p.waitForTimeout(400);
 await wait('#friends-start');
  await tap('#discussion-back');
  await wait('#feed-friends');
  assert.equal(await p.inputValue('#feed-filter'),'ratings');
 await p.goto(host+'/?demo=activity');
 await p.locator('#launch').waitFor({state:'detached'});
 await tap('.h11-daily');
 const flame=p.locator('.daily-figure .blaze.kindled.in-view');
 await flame.waitFor();
 const pixels=()=>flame.locator('canvas[data-lit]').evaluate(c=>c.toDataURL());
 const checkFire=async expected=>{
  const before=await pixels();await p.waitForTimeout(440);
  assert.equal((await pixels())!==before,expected,'streak fire motion')
 };
 await p.locator('.moment97').waitFor({state:'detached'});
 await checkFire(!small);
 if(small)await p.emulateMedia({reducedMotion:'no-preference'});
 await p.waitForSelector('.daily-figure .burning');await checkFire(true);
 await tap('.fire-switch');await checkFire(false);
 await tap('.fire-switch');await checkFire(true);
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.waitForSelector('.fire-switch:disabled');await checkFire(false);
 assert.deepEqual(errors,[]);console.log('PASS',width,'home, activity, search and empty friend feed return')
 }finally{await p.close()}
}
(async()=>{const s=await createStage();
  await new Promise(r=>s.listen(0,'127.0.0.1',r));const host='http://127.0.0.1:'+s.address().port;
 const width=process.env.NARROW==='1'?320:390;const b=width===320?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await test(b,host,width)}finally{await b.close();s.close()}})().catch(e=>{console.error(e);process.exit(1)})
