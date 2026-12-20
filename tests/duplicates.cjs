// Local, intercepted RPCs only. Run with node tests/duplicates.cjs.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other}=require('./ratings.cjs');
const {scan,edit,register}=require('./scan.cjs');
const cat='Энергетики';
const rush={...other,cat,name:'Адреналин',at:31};
const mine={...tea,cat,name:'Adrenaline Rush',at:30};
const zero={...rush,name:'Adrenaline Rush Zero',grade:'C',image:'z'.repeat(36)};
const fit=async p=>assert.ok(await p.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1));

async function ranking(browser){
 const old={...mine,name:'Адре-наЛИн  Раш',grade:'F',at:10};
 const {page:p,tab,errors}=await openPage(browser,320,[old,rush,mine,zero]);
 assert.equal(await p.textContent('[data-cat] small'),'2 напитка');
 await p.click('[data-scope="1"]');assert.equal(await p.textContent('[data-cat] small'),'1 напиток');
 await p.click('[data-scope="0"]');await p.click('[data-rank-view=drinks]');
 const rows=p.locator('[data-leader]');
 assert.equal(await rows.count(),2);
 assert.deepEqual(await rows.first().locator('.leader-stats span').allTextContents(),['S90','Пока 2 оценки']);
 await p.selectOption('#drink-sort','popular');
 assert.deepEqual(await rows.first().locator('.leader-stats span').allTextContents(),['Пока 2 оценки','S90']);
 await p.selectOption('#drink-sort','recent');assert.equal(await rows.count(),2);
 await tab(1);
 for(const q of ['адреналин','РАШ','ADREna-line']){
  await p.fill('#query',q);
  assert.equal(await p.locator('[data-match]:has-text("90")').count(),1)
 }
 await p.locator('[data-match]:has-text("90")').click();await edit(p);
 await p.fill('#body','Правка отзыва');await p.click('[data-grade=B]');await p.click('#send');
 await p.waitForSelector('.drink-info');assert.equal(await p.textContent('.drink-info .line b'),'80 из 100');
 assert.equal(await p.evaluate(()=>window.lastName),mine.name);
 await p.evaluate(()=>localStorage.setItem('udtl-library-v1:account-1',JSON.stringify({
  favorites:['Энергетики:адреналин','Энергетики:adrenalinerush'],wishlist:['Энергетики:адреналинраш'],
  history:[{id:'Энергетики:адреналин',grade:'F',at:10}]})));
 await p.reload();await p.waitForSelector('[data-overview]');await tab(3);
 assert.deepEqual((await p.getAttribute('[data-library=history]','aria-label')).match(/\d+/g),['1','1','1']);
 await p.click('[data-library=history]');await p.click('[data-journal=timeline]');
 assert.deepEqual(await p.locator('.library-score').allTextContents(),['FA','F']);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS one rank per drink, latest vote per person, flavours, search, edit and old bookmarks')
}
async function add(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,[rush]);
 await tab(2);await p.click('.scan-start button');
 await scan(p,{cat,name:'Adrenaline-RUSH!'});await fit(p);
 assert.equal(await p.textContent('.product-card h2'),rush.name);
 await require('./scan.cjs').taste(p);
 await p.fill('#body','Холодным вкуснее');await p.click('[data-grade=A]');
 await p.click('#send');
 await p.waitForSelector('.drink-info');
 assert.equal(await p.evaluate(()=>window.lastName),rush.name);
 assert.equal(await p.textContent('.drink-info .line b'),'90 из 100');
 assert.equal(await p.locator('.review').count(),2);
 assert.equal(await p.evaluate(()=>window.writes),1);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'one canonical drink for an alias scanned from a new package')
}
async function late(browser){
 const {page:p,tab,errors}=await openPage(browser,390,[tea]);
 await register(p,{'4006381333931':{cat,name:zero.name,off:'4006381333931'}});
 await tab(2);await p.click('.scan-start button');await scan(p);
 await require('./scan.cjs').taste(p);
 await p.fill('#body','Без сахара');await p.click('[data-grade=B]');
 await p.evaluate(rows=>rows.forEach(window.publishRating),[rush,zero]);
 await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.locator('.tile').count(),2);
 assert.equal(await p.evaluate(()=>window.lastName),zero.name);
 assert.equal(await p.evaluate(()=>window.writes),1);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS concurrent first publication reuses catalogue cover while distinct flavours stay separate')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  await ranking(browser);
  for(const width of [320,390])await add(browser,width);
  await late(browser)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
