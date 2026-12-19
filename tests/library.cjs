// Run in Chromium with the same intercepted API as ratings.cjs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other}=require('./ratings.cjs');
const day=n=>Date.UTC(2026,0,n,12);
const rows=[
 {...tea,grade:'F',at:day(1)}, {...tea,grade:'A',at:day(2)},
 {...tea,grade:'A',body:'Только отзыв',at:day(3)}, {...other,at:day(4)},
 {...other,cat:'Кофе',name:'Зеленый-чай',at:day(4)},
 {...other,name:'С чабрецом',at:day(3)},
 {...tea,cat:'Кофе',name:'Капучино',grade:'S',at:'invalid'},
 {...tea,grade:'X',at:day(5)}
];
const store='udtl-library-v1:account-1';
const saved=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),store);
const counts=async p=>(await p.getAttribute('[data-library=history]','aria-label')).match(/\d+/g);
const badgeText=p=>p.locator('.library-score').allTextContents();
const fit=async p=>assert.deepEqual(await p.evaluate(()=>Array.from(
 document.querySelectorAll('main,.library-row,[data-library-item],.shortcuts button,.save-drink button')
).filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className||el.tagName)),[]);
const refetch=async p=>{await p.reload();await p.waitForSelector('[data-overview]')};

async function lists(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,rows);
 const favorite=p.locator('[data-save-list=favorites]'),want=p.locator('[data-save-list=wishlist]');
 const items=p.locator('[data-library-item]');
 await tab(3);assert.deepEqual(await counts(p),['0','0','2']);await fit(p);
 await p.click('[data-library=history]');await p.click('[data-section-tab=wishlist]');await p.click('#browse-library');
 const same=p.locator('[data-leader][data-item="зеленыйчай"]');
 assert.equal(await same.count(),2);
 await p.click('[data-leader][data-group="Чай"][data-item="зеленыйчай"]');
 await favorite.tap();await want.tap();await fit(p);
 assert.equal(await favorite.getAttribute('aria-pressed'),'true');
 assert.equal(await want.getAttribute('aria-pressed'),'true');
 await p.click('#to-leaders');
 await p.click('[data-leader][data-group="Кофе"][data-item="зеленыйчай"]');
 assert.equal(await favorite.getAttribute('aria-pressed'),'false');
 assert.equal(await want.getAttribute('aria-pressed'),'false');
 await favorite.press('Enter');
 await tab(3);assert.deepEqual(await counts(p),['2','1','2']);
 await p.click('[data-library=history]');await p.click('[data-section-tab=favorites]');await fit(p);
 assert.deepEqual(await items.evaluateAll(els=>els.map(e=>e.dataset.group)),['Кофе','Чай']);
 await items.first().click();
 assert.equal(await p.getAttribute('nav [aria-current=page]','data-tab'),'3');
 await require('./scan.cjs').edit(p);await p.click('#to-drink');await p.click('#to-library');
 await p.locator('[data-remove]').first().click();
 assert.equal(await items.count(),1);
 await refetch(p);await tab(3);assert.deepEqual(await counts(p),['1','1','2']);
 await p.click('[data-library=history]');await p.click('[data-section-tab=wishlist]');await items.first().click();await want.click();await p.click('#to-library');
 await p.waitForSelector('.library-empty');
 await p.click('#library-back');assert.deepEqual(await counts(p),['1','0','2']);
 await p.click('[data-library=history]');await fit(p);
 assert.deepEqual(await badgeText(p),['A','S']);
 await p.click('[data-journal=timeline]');
 assert.deepEqual(await badgeText(p),['FA','F','S']);
 assert.equal(await p.locator('.rank-date').last().textContent(),'Без даты');
 assert.equal(await p.evaluate(()=>window.writes),0);
 const data=await saved(p);
 assert.deepEqual(data.favorites,['Чай:зеленыйчай']);
 assert.deepEqual(Object.keys(data.history[0]).sort(),['at','grade','id']);
 assert.doesNotMatch(JSON.stringify(data),/Только отзыв|Капучино|image|author|body|nick/);
 await items.first().click();await require('./scan.cjs').edit(p);await p.click('[data-grade=B]');
 await p.evaluate(()=>window.mode='stale');await p.click('#send');
 await p.waitForFunction(()=>document.querySelector('#error').textContent.includes('подтвердил'));
 assert.deepEqual(await saved(p),data);
 await p.evaluate(()=>window.mode='lag');await p.click('#send');await p.waitForSelector('#to-library');
 if(await p.locator('#xp-notice .dismiss-notice').isVisible())await p.click('#xp-notice .dismiss-notice');
 await p.click('#to-library');
 assert.deepEqual(await badgeText(p),['AB','FA','F','S']);
 await items.first().click();await require('./scan.cjs').edit(p);
 await p.fill('#body','Новое описание');await p.click('#send');await p.waitForSelector('#to-library');
 if(await p.locator('#xp-notice .dismiss-notice').isVisible())await p.click('#xp-notice .dismiss-notice');
 await p.click('#to-library');
 assert.deepEqual(await badgeText(p),['AB','FA','F','S']);
 // Only the current rating survives in some server snapshots.
 await p.addInitScript(row=>window.mockRows=[row],{...tea,at:day(40),grade:'B'});
 await refetch(p);await tab(3);await p.click('[data-library=history]');await p.click('[data-journal=timeline]');
 assert.deepEqual(await badgeText(p),['AB','FA','F']);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'independent lists, category keys, history, rejected writes, reload and navigation')
}

async function accounts(browser){
 const {page:p,tab,errors}=await openPage(browser,390,[tea]);
 await tab(3);await p.click('[data-library=history]');await p.click('.mine-row');await p.click('[data-save-list=favorites]');
 const snapshot=await saved(p);
 await p.evaluate(()=>window.authEvent('SIGNED_IN',{user:{id:'account-2'}}));
 assert.equal(await p.locator('#shell').count(),0);
 await p.addInitScript(()=>{window.mockAccount='account-2';window.mockRows=[]});
 await refetch(p);await tab(3);assert.deepEqual(await counts(p),['0','0','0']);
 assert.deepEqual(await saved(p),snapshot);
 await p.click('[data-library=history]');await p.waitForSelector('.library-empty');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS separate Auth accounts with the same "self" marker')
}
async function twoTabs(browser){
 const context=await browser.newContext({viewport:{width:390,height:760},hasTouch:true});
 const {page:p,tab,errors}=await openPage(context,390,[tea]);
 await tab(3);
 const second=await context.newPage();
 await second.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<p>Local example</p>'}));
 await second.goto('https://udtl.test/example');
 const change=async list=>second.evaluate(({key,list})=>{
  const data=JSON.parse(localStorage.getItem(key));
  data.favorites=list;
  localStorage.setItem(key,JSON.stringify(data))
 },{key:store,list});
 await change(['Чай:зеленыйчай']);
 await p.waitForFunction(()=>document.querySelector('[data-library]').ariaLabel.includes('Избранное 1'));
 await p.click('[data-library=history]');await p.click('[data-section-tab=favorites]');await p.click('[data-library-item]');
 await change([]);
 await p.waitForSelector('[data-save-list=favorites][aria-pressed=false]');
 await p.click('[data-save-list=wishlist]');
 assert.deepEqual((await saved(p)).favorites,[]);
 await p.click('#to-library');await p.waitForSelector('.library-empty');
 assert.deepEqual(errors,[]);await context.close();
 console.log('PASS cross-tab list and profile updates')
}
async function unavailable(browser){
 for(const type of ['quota','malformed']){
  const {page:p,errors,tab}=await openPage(browser,320,[tea]);
  if(type==='quota')await p.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new Error('quota')}});
  else await p.evaluate(k=>localStorage.setItem(k,'{bad json'),store);
  await refetch(p);await tab(3);await p.click('[data-library=history]');await p.click('.mine-row');await p.click('[data-save-list=wishlist]');
  await tab(3);assert.deepEqual(await counts(p),['0','1','1']);await p.click('[data-library=history]');await p.click('[data-section-tab=wishlist]');
  assert.match(await p.textContent('.library-note'),/до перезагрузки/);
  assert.equal(await p.locator('[data-library-item]').count(),1);
  assert.deepEqual(errors,[]);await p.close()
 }
 console.log('PASS unavailable and malformed storage keeps the app usable')
}
async function longList(browser){
 const name='Напиток '.repeat(7)+'<b>чай</b>';
 const entries=Array.from({length:28},(_,i)=>({...tea,name:name+i,at:day(i+1)}));
 const {page:p,errors,tab}=await openPage(browser,320,entries);
 await tab(3);await p.click('[data-library=history]');
 const items=p.locator('[data-library-item]');
 assert.equal(await items.count(),24);await p.click('#library-more');
 assert.equal(await items.count(),28);
 assert.equal(await p.locator('[data-library-item] .grow b').count(),0);
 await fit(p);
 await items.last().scrollIntoViewIfNeeded();
 const top=await p.locator('main').evaluate(el=>el.scrollTop);
 await items.last().click();await p.click('#to-library');
 assert.equal(await items.count(),28);
 assert.equal(await p.locator('main').evaluate(el=>el.scrollTop),top);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS long history, escaping, pagination and scroll')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  for(const width of [320,390,900])await lists(browser,width);
  await accounts(browser);await twoTabs(browser);await unavailable(browser);await longList(browser)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
