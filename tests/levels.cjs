// Local snapshots and intercepted writes only. Optional WEBKIT_PATH for WebKit.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other}=require('./ratings.cjs');
async function fit(p){
 assert.deepEqual(await p.evaluate(()=>{
  // The hero clips decorative waves. Check the content bounds independently.
  const issues=[...document.querySelectorAll('main,.award-tile,.award-dialog,#xp-notice,.xp-task,.xp-hero>div,.xp-sum,.shield-tile,.level-row')]
   .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className);
  const hero=document.querySelector('.xp-hero');
  if(hero){
   const label=hero.firstElementChild,drink=hero.querySelector('.xp-drink');
   if(label.offsetLeft+label.offsetWidth+parseFloat(getComputedStyle(drink).width)>hero.clientWidth+1)issues.push('xp-hero');
  }
  return issues
 }),[]);
}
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
 assert.equal(await p.textContent('.level-material'),'Укреплённый щит');
 await p.click('#xp-open');
 assert.equal(await p.textContent('main h1'),'Как получить опыт?');
 assert.equal(await p.locator('.xp-task').count(),3);
 assert.equal(await p.textContent('#xp-total'),'+25 XP');
 assert.deepEqual(await p.locator('.xp-sum b').allTextContents(),['20 XP','5 XP','20 XP']);
 assert.equal(await p.textContent('.xp-balance b'),'45 XP');
 await p.click('#xp-reviews');assert.equal(await p.textContent('#xp-total'),'+20 XP');
 await p.click('#xp-categories');assert.equal(await p.textContent('#xp-total'),'+10 XP');
 await p.click('#xp-reviews');assert.equal(await p.textContent('#xp-total'),'+15 XP');
 assert.equal(await p.textContent('#xp-equation'),'10 + 5');
 assert.equal(await p.textContent('.xp-balance b'),'45 XP');
 assert.equal(await p.locator('.xp-drink').evaluate(el=>el.getAnimations().length),0);
 await fit(p);await p.click('#xp-levels');await fit(p);
 assert.equal(await p.locator('[data-shield]').count(),12);
 assert.equal(await p.getAttribute('.shield-tile[aria-current]','data-shield'),'2');
 assert.equal(await p.textContent('[data-shield="3"] small'),'80 XP');
 await p.click('[data-shield="1"]');await fit(p);
 assert.equal(await p.textContent('#shield-name'),'Деревянный щит');
 assert.equal(await p.isDisabled('.shield-view button:first-child'),true);
 assert.equal(await p.locator('.shield-dialog .award-spark').count(),0);
 await p.click('.shield-view button:last-child');assert.equal(await p.textContent('.shield-info b'),'Твой уровень');
 await p.click('.shield-view button:last-child');assert.equal(await p.textContent('.shield-info b'),'Ещё 35 XP');
 await p.click('.dismiss');await p.click('[data-step="1"]');await fit(p);
 await p.click('[data-shield="13"]');assert.equal(await p.textContent('#shield-name'),'Щит «Орион»');
 await p.keyboard.press('Escape');await p.locator('.shield-dialog').waitFor({state:'detached'});
 await p.click('[data-step="-1"]');await p.click('#levels-back');
 assert.equal(await p.textContent('#xp-total'),'+15 XP');
 assert.equal(await p.getAttribute('#xp-categories','aria-pressed'),'false');
 await p.click('#xp-back');assert.equal(await p.evaluate(()=>window.writes),0);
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
 assert.equal(await p.textContent('.level-material'),'Деревянный щит');
 await p.click('#xp-open');await fit(p);
 assert.equal(await p.textContent('.xp-balance b'),'0 XP');
 assert.deepEqual(await p.locator('.xp-sum b').allTextContents(),['0 XP','0 XP','0 XP']);
 await p.click('#xp-back');await p.click('#levels-open');await p.click('[data-shield="12"]');
 assert.equal(await p.textContent('#shield-name'),'Легендарный щит');
 assert.ok(await p.locator('.shield-dialog .award-spark').count()>0);
 await p.click('.dismiss');await p.locator('.shield-dialog').waitFor({state:'detached'});
 await p.click('#levels-back');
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
 assert.equal(await p.getAttribute('#xp-notice .level-crest','data-level'),'2');
 assert.equal(await p.textContent('#xp-notice small'),'Укреплённый щит');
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
 assert.equal(await p.textContent('.level-material'),'Сапфировый щит');
 await p.click('#levels-open');await fit(p);await p.click('#levels-back');
 await p.click('#xp-open');await fit(p);
 assert.equal(await p.textContent('.xp-balance b'),'600 XP');
 assert.equal(await p.locator('#xp-notice').count(),0);
 assert.deepEqual(errors,[]);await p.close();console.log('PASS all medals, previous activity, desktop')
}
async function stellar(browser){
 const rows=Array.from({length:167},(_,i)=>({...tea,name:'Чай '+i,at:i+1}));
 const {page:p,tab,errors}=await openPage(browser,320,rows);
 await profile(p,tab,13,1680,270,6);
 assert.equal(await p.textContent('.level-material'),'Щит «Орион»');
 await p.click('#levels-open');await fit(p);
 assert.equal(await p.getAttribute('.shield-tile[aria-current]','data-shield'),'13');
 await p.click('[data-shield="13"]');await p.click('.shield-view button:first-child');
 assert.equal(await p.textContent('#shield-name'),'Легендарный щит');
 await p.click('.dismiss');await p.click('#levels-back');await p.click('#xp-open');await fit(p);
 assert.equal(await p.textContent('.xp-balance b'),'1680 XP');
 assert.deepEqual(errors,[]);await p.close();console.log('PASS shield series above level twelve')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await existing(browser);await levelUp(browser);await complete(browser);await stellar(browser);await save(browser)}
 finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
