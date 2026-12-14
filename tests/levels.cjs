// Local snapshots and intercepted writes only. Optional WEBKIT_PATH for WebKit.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other}=require('./ratings.cjs');
const fit=async p=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,.award-tile,.award-dialog,#xp-notice')]
 .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)),[]);
async function profile(p,tab,level,xp,left,earned){
 await tab(3);
 assert.equal(await p.textContent('#achievements .level-line b'),'Уровень '+level);
 assert.equal(await p.textContent('#achievements .level-line span'),xp+' XP');
 assert.equal(await p.textContent('#achievements small'),'Ещё '+left+' XP до уровня '+(level+1));
 assert.equal(await p.textContent('.level-link span'),earned+' из 12');
 await p.click('#achievements');
 assert.equal(await p.locator('main [data-award]').count(),12);
 assert.equal(await p.locator('main .award-tile.won').count(),earned);
 await fit(p)
}
async function existing(browser){
 const rush={...tea,cat:'Энергетики',name:'Адреналин',body:'Вкусно'};
 const alias={...rush,name:'Adrenaline Rush',at:10,body:'Старый отзыв'};
 const {page:p,tab,errors}=await openPage(browser,320,[tea,other,rush,alias,{...tea,at:1,body:'Был текст'}]);
 await profile(p,tab,2,45,35,3);
 assert.equal(await p.locator('#xp-notice').count(),0);
 assert.equal(await p.textContent('[data-award=star] small'),'2 / 5');
 await p.click('.xp-rules summary');
 assert.equal(await p.locator('.xp-rules p').count(),3);
 await p.click('[data-award=cup]');
 assert.equal(await p.textContent('.award-dialog h2'),'Дебют');
 assert.equal(await p.locator('.award-spark').count(),0);
 await fit(p);await p.click('.award-dialog .dismiss');
 await p.click('[data-award=gem]');
 assert.equal(await p.textContent('.award-total'),'1 из 3');
 assert.match(await p.textContent('.award-dialog p'),/в одной категории/);
 await p.keyboard.press('Escape');await p.locator('.award-dialog').waitFor({state:'detached'});
 await p.click('#achievements-back');
 assert.equal(await p.textContent('main h1'),'Профиль');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS existing ratings, aliases, gallery, reduced motion and return')
}
async function save(browser){
 const {page:p,tab,errors}=await openPage(browser,390,[other]);
 await profile(p,tab,1,0,30,0);
 await tab(0);await p.click('[data-cat]');await p.click('.tile');await p.click('#edit');
 await p.fill('#body','Чай с лимоном');await p.click('[data-grade=B]');
 await p.evaluate(()=>window.mode='stale');await p.click('#send');
 await p.waitForSelector('#error:not(:empty)');
 assert.equal(await p.locator('#xp-notice').count(),0);
 await p.evaluate(()=>window.mode='lag');await p.click('#send');
 await p.waitForSelector('#xp-notice');
 assert.equal(await p.textContent('#xp-notice strong'),'+25 XP');
 assert.equal(await p.textContent('#xp-notice small'),'Дебют · Первое слово');
 await fit(p);
 await profile(p,tab,1,25,5,2);
 await p.click('[data-award=chat]');
 assert.ok(await p.locator('.award-dialog .award-spark').count()>0);
 await p.click('.award-dialog .dismiss');await p.locator('.award-dialog').waitFor({state:'detached'});
 await p.locator('#xp-notice').waitFor({state:'detached',timeout:6500});
 await tab(0);await p.click('[data-cat]');await p.click('.tile');await p.click('#edit');
 await p.fill('#body','Отредактированный отзыв');await p.click('[data-grade=A]');await p.click('#send');
 await p.waitForSelector('.tile');
 assert.equal(await p.locator('#xp-notice').count(),0);
 await profile(p,tab,1,25,5,2);
 await tab(0);await p.click('[data-cat]');await p.click('.tile');
 p.once('dialog',d=>d.accept());await p.click('#delete-review');
 await p.waitForSelector('#delete-review',{state:'detached'});
 await profile(p,tab,1,20,10,1);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS confirmed writes, stale response, multiple rewards, edits and removal')
}
async function levelUp(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[{...tea,name:'Ассам'},other]);
 await p.click('[data-cat]');await p.locator('article:has-text("Зелёный чай") .tile').click();await p.click('#edit');
 await p.click('[data-grade=C]');await p.click('#send');
 await p.waitForSelector('#xp-notice');
 assert.equal(await p.textContent('#xp-notice b'),'Новый уровень 2');
 assert.equal(await p.textContent('#xp-notice strong'),'+10 XP');
 assert.equal(await p.locator('.award-spark').count(),0);
 await fit(p);await profile(p,tab,2,30,50,1);
 assert.equal(await p.locator('main .level-row i').evaluate(el=>el.style.width),'0%');
 assert.deepEqual(errors,[]);await p.close();console.log('PASS level boundary, first category bonus only once')
}
async function complete(browser){
 const rows=Array.from({length:30},(_,i)=>({...tea,name:'Чай '+i,body:'Отзыв '+i}));
 for(const cat of ['Кофе','Какао','Лимонады','Молоко','Смузи','Энергетики','Молочные коктейли'])rows.push({...tea,cat});
 const {page:p,tab,errors}=await openPage(browser,900,rows);
 await profile(p,tab,7,600,30,12);
 assert.equal(await p.locator('#xp-notice').count(),0);
 assert.deepEqual(errors,[]);await p.close();console.log('PASS all medals, previous activity, desktop')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await existing(browser);await levelUp(browser);await complete(browser);await save(browser)}
 finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
