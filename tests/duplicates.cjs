// Local, intercepted RPCs only. Run with node tests/duplicates.cjs.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other}=require('./ratings.cjs');
const {fixture}=require('./drink-fixture.cjs');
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
 assert.deepEqual(await rows.first().locator('.leader-stats span').allTextContents(),['90 из 100','2 оценки']);
 await p.selectOption('#drink-sort','popular');
 assert.deepEqual(await rows.first().locator('.leader-stats span').allTextContents(),['2 оценки','90 из 100']);
 await p.click('[data-rank-view=recent]');assert.equal(await rows.count(),2);
 await tab(1);
 for(const q of ['адреналин','РАШ','ADREna-line']){
  await p.fill('#query',q);
  assert.equal(await p.locator('[data-match]:has-text("90")').count(),1)
 }
 await p.locator('[data-match]:has-text("90")').click();await p.click('#edit');
 await p.fill('#body','Правка отзыва');await p.click('[data-grade=B]');await p.click('#send');
 await p.waitForSelector('.drink-info');assert.equal(await p.textContent('.drink-info .line b'),'80 из 100');
 assert.equal(await p.evaluate(()=>window.lastName),mine.name);
 await p.evaluate(()=>localStorage.setItem('udtl-library-v1:account-1',JSON.stringify({
  favorites:['Энергетики:адреналин','Энергетики:adrenalinerush'],wishlist:['Энергетики:адреналинраш'],
  history:[{id:'Энергетики:адреналин',grade:'F',at:10}]})));
 await p.reload();await p.waitForSelector('[data-overview]');await tab(3);
 assert.deepEqual(await p.locator('.shortcuts b').allTextContents(),['1','1','1']);
 await p.click('[data-library=history]');await p.click('[data-journal=timeline]');
 assert.deepEqual(await p.locator('.library-score').allTextContents(),['FA','F']);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS one rank per drink, latest vote per person, flavours, search, edit and old bookmarks')
}
async function add(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,[rush]);
 await tab(2);await p.selectOption('#cat',cat);
 await p.fill('#name','Adrenaline-RUSH!');
 assert.match(await p.textContent('#similar'),/Уже есть в каталоге/);
 assert.equal(await p.locator('#similar button').count(),0);
 await p.fill('#body','Холодным вкуснее');await p.click('[data-grade=A]');
 await p.selectOption('#cat','Лимонады');
 await p.fill('#name','Адреналин');await p.waitForSelector('[data-use-drink]');await fit(p);
 await p.click('[data-use-drink]');assert.equal(await p.inputValue('#cat'),cat);
 await p.fill('#name','Адренлаин');
 await p.waitForSelector('[data-use-drink]');await fit(p);await p.click('#send');
 assert.equal(await p.evaluate(()=>window.writes),0);
 await p.click('[data-use-drink]');
 assert.equal(await p.inputValue('#cat'),cat);assert.equal(await p.inputValue('#name'),rush.name);
 assert.equal(await p.inputValue('#body'),'Холодным вкуснее');
 assert.equal(await p.getAttribute('[data-grade=A]','aria-pressed'),'true');
 await p.fill('#name','adrenaline rush');await p.click('#send');
 await p.waitForSelector('.tile');assert.equal(await p.locator('.tile').count(),1);
 assert.equal(await p.evaluate(()=>window.lastName),rush.name);
 await p.click('.tile');assert.equal(await p.textContent('.drink-info .line b'),'90 из 100');
 assert.equal(await p.locator('.review').count(),2);
 assert.equal(await p.evaluate(()=>window.writes),1);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'alias, category and typo choices, retain grade and body, no second photo required')
}
async function late(browser){
 const {page:p,tab,errors}=await openPage(browser,390,[tea]);
 await tab(2);await p.selectOption('#cat',cat);
 await p.fill('#name','Адреналин Зеро');await p.fill('#body','Без сахара');await p.click('[data-grade=B]');
 await p.setInputFiles('#file',await fixture(p));
 await p.waitForSelector('#photo-status.complete',{timeout:40000});
 const photo=await p.getAttribute('#preview img','src');
 await p.evaluate(row=>window.publishRating(row),rush);
 await p.click('#send');await p.waitForSelector('#similar .separate');
 assert.equal(await p.evaluate(()=>window.writes),0);
 await p.click('#similar .separate');
 // Confirmation for classic cannot dismiss a new, closer match for Zero.
 await p.evaluate(row=>window.publishRating(row),zero);
 await p.click('#send');
 await p.waitForSelector('[data-use-drink="1"]');
 assert.equal(await p.textContent('[data-use-drink="0"] b'),zero.name);
 assert.equal(await p.evaluate(()=>window.writes),0);
 await p.fill('#name','Адреналин Лайм');
 assert.equal(await p.getAttribute('#similar .separate','aria-pressed'),'false');
 await p.click('#similar .separate');
 assert.equal(await p.getAttribute('#preview img','src'),photo);
 await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.locator('.tile').count(),3);
 assert.equal(await p.evaluate(()=>window.writes),1);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS recheck a late publication even with review text, explicit distinct flavour with photo')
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
