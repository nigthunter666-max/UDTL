// Local snapshots and intercepted writes only. Optional WEBKIT_PATH for WebKit.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,xpTea:tea,other}=require('./ratings.cjs');
// Match workshop.cjs for WebGL interactions. Software GL may need to
// compile shaders on the first frame even with reduced motion enabled.
const webgl={timeout:23000};
async function fit(p){
 assert.deepEqual(await p.evaluate(()=>{
  // The hero clips decorative waves. Check the content bounds independently.
  const issues=[...document.querySelectorAll('main,.award-tile,.award-dialog,#xp-notice,.xp-task,.xp-top,.xp-scenes>div,.xp-bubble,.xp-prize,.xp-track,.xp-steps button,.xp-sum,.cup-tile,.level-row')]
   .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className);
  return issues
 }),[]);
}
async function profile(p,tab,level,xp,left,earned){
 await tab(3);
 assert.equal(await p.locator('main .cup-badge').count(),1);
 assert.equal(await p.locator('.account + .shortcuts + #achievements .cup-badge').count(),1);
 assert.equal(await p.locator('#demo-cups,#demo-actions').count(),0);
 assert.equal(await p.textContent('#achievements .level-line b'),'Уровень '+level);
 assert.equal(await p.textContent('#achievements .level-line span'),xp+' XP');
 assert.equal(await p.textContent('#achievements small'),left===null?'Максимальный уровень':'Ещё '+left+' XP до уровня '+(level+1));
 assert.equal(await p.textContent('.level-link span'),earned+' из 15');
 await p.click('#profile-level');
 assert.equal(await p.locator('main [data-award]').count(),15);
 assert.equal(await p.locator('main .award-tile.won').count(),earned);
 await fit(p)
}
async function reset(browser){
 const cutoff=Date.parse('2026-12-15T00:11:57Z');
 const before=Array.from({length:98},(_,i)=>({...tea,name:'Архивный чай '+i,body:'Мой отзыв',at:cutoff-i}));
 before[1].at='2026-12-15T03:11:57+03:00';
 before[2].at=String(cutoff/1000);
 before[3].at='unknown';
 delete before[4].at;
 const {page:p,tab,errors}=await openPage(browser,320,[...before,other]);
 await tab(3);
 assert.deepEqual(await p.locator('.account .stats b').allTextContents(),['98','1','98']);
 assert.equal(await p.textContent('#achievements .level-line span'),'0 XP');
 assert.equal(await p.textContent('#achievements .level-line b'),'Уровень 1');
 assert.equal(await p.textContent('.level-link span'),'9 из 15');
 assert.equal(await p.getAttribute('#achievements .level-cup','data-level'),'1');
 await p.click('.level-link');
 await p.click('#xp-open');
 assert.deepEqual(await p.locator('.xp-sum b').allTextContents(),['0 XP','0 XP','0 XP']);
 await p.click('.xp-all');
 assert.equal(await p.locator('.cup-tile.locked').count(),19);
 assert.equal(await p.locator('.cup-tile.locked img,.cup-tile.locked canvas').count(),0);
 assert.equal(await p.evaluate(()=>window.writes),0);
 await tab(0);await p.click('[data-cat]');
 await p.locator('article:has-text("Зелёный чай") .tile').click();
 await require('./scan.cjs').edit(p);await p.click('[data-grade=C]');await p.click('#send');
 assert.equal(await p.textContent('#xp-notice strong'),'+60 XP');
 await tab(3);
 assert.equal(await p.textContent('#achievements .level-line span'),'60 XP');
 assert.equal(await p.textContent('.level-link span'),'9 из 15');
 const after=[{...tea,at:cutoff+1,body:'Новый отзыв'},
  {...tea,name:'Дарджилинг',at:String(cutoff/1000+1)},
  {...tea,name:'Ассам',at:'2026-12-15T00:11:59Z'}];
 await p.addInitScript(rows=>{window.mockRows=rows;window.mockAccount='account-2'},[...before,...after]);
 await p.reload();
 await p.locator('#launch').waitFor({state:'detached'});
 await tab(3);
 assert.deepEqual(await p.locator('.account .stats b').allTextContents(),['101','1','99']);
 assert.equal(await p.textContent('#achievements .level-line span'),'110 XP');
 assert.equal(await p.textContent('#achievements .level-line b'),'Уровень 3');
 await p.click('.level-link');await p.click('#xp-open');
 assert.deepEqual(await p.locator('.xp-sum b').allTextContents(),['60 XP','10 XP','40 XP']);
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS shared XP reset, retained history and medals, locked cups, exact cutoff, mixed timestamps and another account')
}
async function existing(browser){
 const rush={...tea,cat:'Энергетики',name:'Адреналин',body:'Вкусно'};
 const alias={...rush,name:'Adrenaline Rush',at:10,body:'Старый отзыв'};
 const {page:p,tab,errors}=await openPage(browser,320,[tea,other,rush,alias,{...tea,at:1,body:'Был текст'}]);
 await profile(p,tab,3,130,50,3);
 assert.equal(await p.locator('#xp-notice').count(),0);
 assert.equal(await p.textContent('[data-award=star] small'),'2 / 5');
 assert.equal(await p.textContent('.level-material'),'Снова целый');
 await p.click('#xp-open');
 assert.equal(await p.textContent('main h1'),'Как получить опыт?');
 assert.equal(await p.locator('.xp-task').count(),4);
 assert.equal(await p.textContent('#xp-total'),'+70 XP');
 assert.deepEqual(await p.locator('.xp-sum b').allTextContents(),['40 XP','10 XP','80 XP']);
 assert.equal(await p.textContent('.xp-balance b'),'130 XP');
 await p.click('#xp-calc summary');
 await p.click('#xp-reviews');assert.equal(await p.textContent('#xp-total'),'+60 XP');
 await p.click('#xp-categories');assert.equal(await p.textContent('#xp-total'),'+20 XP');
 await p.click('#xp-reviews');assert.equal(await p.textContent('#xp-total'),'+30 XP');
 assert.equal(await p.textContent('#xp-equation'),'20 + 10');
 assert.equal(await p.textContent('.xp-balance b'),'130 XP');
 assert.equal(await p.locator('.xp-drink').evaluate(el=>el.getAnimations().length),0);
 await fit(p);
 assert.equal(await p.locator('#xp-levels .level-cup').count(),0);
 assert.equal(await p.locator('#xp-levels .cup-lock').count(),1);
 assert(!(await p.innerText('#xp-levels')).includes('Крышка'));
 await p.click('.xp-all');await fit(p);
 assert.equal(await p.locator('.cup-tile').count(),20);
 assert.equal(await p.locator('[data-cup]').count(),3);
 assert.equal(await p.getAttribute('.cup-tile[aria-current]','data-cup'),'3');
 assert.equal(await p.textContent('.cup-tile:nth-child(4) small'),'180 XP');
 assert.equal(await p.locator('.cup-tile.locked img,.cup-tile.locked canvas,.cup-tile.locked button').count(),0);
 await p.click('[data-cup="1"]',webgl);await fit(p);
 assert.equal(await p.textContent('#cup-name'),'Еле живой');
 assert.equal(await p.textContent('.cup-goal b'),'Уже открыт');
 assert.equal(await p.locator('.cup-goal i').evaluate(i=>i.style.width),'100%');
 assert.equal(await p.isDisabled('.cup-view button:first-child'),true);
 assert.equal(await p.locator('.cup-dialog .award-spark').count(),0);
 assert.equal(await p.isVisible('.cup-replay'),false);
 await p.click('.cup-view button:last-child',webgl);await p.click('.cup-view button:last-child',webgl);assert.equal(await p.textContent('.cup-goal b'),'Твой уровень');
 assert.equal(await p.textContent('.cup-goal small'),'Ещё 50 XP до уровня 4');
 assert.equal(await p.locator('.cup-goal i').evaluate(i=>i.style.width),'37.5%');
 assert(await p.isDisabled('.cup-view button:last-child'));
 await p.keyboard.press('Escape');await p.locator('.cup-dialog').waitFor({state:'detached'});
 await p.click('#levels-back');
 assert.equal(await p.textContent('#xp-total'),'+30 XP');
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
 await profile(p,tab,1,0,40,0);
 assert.equal(await p.textContent('.level-material'),'Еле живой');
 await p.click('#xp-open');await fit(p);
 assert.equal(await p.textContent('.xp-balance b'),'0 XP');
 assert.deepEqual(await p.locator('.xp-sum b').allTextContents(),['0 XP','0 XP','0 XP']);
 await p.click('#xp-back');await p.click('#levels-open');await p.click('[data-cup="1"]',webgl);
 assert.equal(await p.textContent('#cup-name'),'Еле живой');
 assert.equal(await p.textContent('.cup-goal b'),'Твой уровень');
 assert.equal(await p.locator('.cup-goal i').evaluate(i=>i.style.width),'0%');
 // The title and static badge are available before the optional renderer.
 await p.waitForSelector('.cup-art[data-playback]>canvas',webgl);
 assert.equal(await p.locator('.cup-art>canvas').count(),1);
 await p.click('.cup-replay',webgl);
 assert.equal(await p.getAttribute('.cup-art','data-level'),'1');
 assert.equal(await p.getAttribute('.cup-audio','aria-pressed'),'true');
 await p.click('.cup-audio',webgl);assert.equal(await p.getAttribute('.cup-audio','aria-pressed'),'false');
 await p.click('.dismiss');await p.locator('.cup-dialog').waitFor({state:'detached'});
 await p.click('#levels-back');
 await tab(0);await p.click('[data-cat]');await p.click('.tile');await require('./scan.cjs').edit(p);
 await p.fill('#body','Чай с лимоном');await p.click('[data-grade=B]');
 await p.evaluate(()=>window.mode='stale');await p.click('#send');
 await p.waitForSelector('#error:not(:empty)');
 assert.equal(await p.locator('#xp-notice').count(),0);
 await p.evaluate(()=>window.mode='lag');await p.click('#send');
 await p.waitForSelector('#xp-notice');
 assert.equal(await p.textContent('#xp-notice strong'),'+70 XP');
 assert.equal(await p.textContent('#xp-notice small'),'Заплатки · Дебют · Первое слово');
 await fit(p);
 await profile(p,tab,2,70,30,2);
 await p.click('[data-award=chat]');
 assert.ok(await p.locator('.award-dialog .award-spark').count()>0);
 await p.click('.award-dialog .dismiss');await p.locator('.award-dialog').waitFor({state:'detached'});
 assert.equal(await p.locator('#xp-notice').count(),0);
 await tab(0);await p.click('[data-cat]');await p.click('.tile');await require('./scan.cjs').edit(p);
 await p.fill('#body','Отредактированный отзыв');await p.click('[data-grade=A]');await p.click('#send');
 await p.waitForSelector('.tile');
 assert.equal(await p.locator('#xp-notice').count(),0);
 await profile(p,tab,2,70,30,2);
 await tab(0);await p.click('[data-cat]');await p.click('.tile');
 await p.click('#delete-review');await p.click('#confirm-removal');
 await p.waitForSelector('#delete-review',{state:'detached'});
 await profile(p,tab,2,70,30,0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS confirmed writes, stale response, multiple rewards, edits and removal')
}
async function levelUp(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[{...tea,name:'Ассам'},{...tea,name:'Улун'},other]);
 await p.click('[data-cat]');await p.locator('article:has-text("Зелёный чай") .tile').click();await require('./scan.cjs').edit(p);
 await p.click('[data-grade=C]');await p.click('#send');
 await p.waitForSelector('#xp-notice');
 assert.equal(await p.textContent('#xp-notice b'),'Новый уровень 3');
 assert.equal(await p.getAttribute('#xp-notice .level-cup','data-level'),'3');
 assert.equal(await p.textContent('#xp-notice small'),'Снова целый · Любитель');
 assert.equal(await p.textContent('#xp-notice strong'),'+20 XP');
 assert.equal(await p.locator('.award-spark').count(),0);
 assert.equal(await p.locator('#xp-notice canvas').count(),0);
 assert.equal(await p.textContent('.watch-label'),'Открыть в 3D');
 await p.click('.dismiss-notice');await fit(p);await profile(p,tab,3,100,80,2);
 assert.equal(await p.locator('main .level-row i').evaluate(el=>el.style.width),'0%');
 assert.deepEqual(errors,[]);await p.close();console.log('PASS level boundary, first category bonus only once')
}
async function complete(browser){
 const rows=Array.from({length:30},(_,i)=>({...tea,name:'Чай '+i,body:'Отзыв '+i}));
 for(const cat of ['Кофе','Какао','Лимонады','Молоко','Смузи','Энергетики','Молочные коктейли'])rows.push({...tea,cat});
 const {page:p,tab,errors}=await openPage(browser,900,rows);
 await profile(p,tab,12,1360,140,12);
 assert.equal(await p.textContent('.level-material'),'Гранёный хайбол');
 await p.click('#levels-open');await fit(p);await p.click('#levels-back');
 await p.click('#xp-open');await fit(p);
 assert.equal(await p.textContent('.xp-balance b'),'1360 XP');
 assert.equal(await p.locator('#xp-notice').count(),0);
 assert.deepEqual(errors,[]);await p.close();console.log('PASS all medals, previous activity, desktop')
}
async function progressInCup(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[tea,other]);
 await p.addInitScript(()=>window.mockXPBonus=1040);
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await tab(3);
 assert.equal(await p.textContent('#achievements .level-line span'),'1100 XP');
 assert.equal(await p.locator('#achievements .meter i').first().evaluate(i=>i.style.width),'10%');
 await p.click('#achievements .cup-badge',webgl);
 assert.equal(await p.getAttribute('.cup-art','data-level'),'11');
 assert.equal(await p.textContent('.cup-goal small'),'Ещё 180 XP до уровня 12');
 assert.equal(await p.locator('.cup-goal i').evaluate(i=>i.style.width),'10%');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS 1100 XP, level 11, 10% in profile and viewer')
}
async function allCups(browser){
 const rows=Array.from({length:178},(_,i)=>({...tea,name:'Чай '+i,at:tea.at+i+1}));
 const {page:p,tab,errors}=await openPage(browser,320,rows);
 await tab(3);await p.click('.level-link');await p.click('#levels-open');await fit(p);
 const items=await p.locator('.cup-tile').evaluateAll(nodes=>nodes.map(el=>({
  level:+el.dataset.cup,art:el.querySelector('img')?.src,status:el.querySelector('small').textContent
 })));
 assert.equal(items.length,20);
 assert.equal(new Set(items.map(x=>x.art)).size,20);
 items.forEach(({level,art,status},i)=>{
  assert.equal(level,i+1);assert(art.startsWith('data:image/png'));
  assert.equal(status,level===20?'Твой уровень':'Открыт')
 });
 await p.click('[data-cup="9"]',webgl);await p.click('.cup-view button:last-child',webgl);await fit(p);
 assert.equal(await p.textContent('#cup-name'),'Гранёное стекло');
 for(const name of ['Стеклянная трубочка','Гранёный хайбол','Гравировка','Аметист','Графит','Серебряное сияние','Рубиновое пламя','Платиновая филигрань','Сапфировый витраж','Корона UDTL']){
  await p.click('.cup-view button:last-child',webgl);await fit(p);
  assert.equal(await p.textContent('#cup-name'),name)
 }
 assert.equal(await p.textContent('.cup-goal b'),'Максимальный уровень');
 assert(await p.isDisabled('.cup-view button:last-child'));
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();console.log('PASS 20 earned 2D illustrations and gallery limit')
}
async function maximum(browser){
 // One category and one 20 XP rating per drink, no reviews.
 for(const count of [178,223,9998]){
  const rows=Array.from({length:count},(_,i)=>({...tea,name:'Напиток '+i,at:tea.at+i+1}));
  const {page:p,tab,errors}=await openPage(browser,320,rows);
  await tab(3);
  assert.equal(await p.textContent('#achievements .level-line b'),'Уровень 20');
  assert.equal(await p.textContent('#achievements .level-line span'),count*20+40+' XP');
  assert.equal(await p.textContent('#achievements small'),'Максимальный уровень');
  assert.equal(await p.locator('#achievements .meter i').evaluate(el=>el.style.width),'100%');
  await p.click('#profile-level');await p.click('#xp-open');await fit(p);
  assert.equal(await p.textContent('#xp-levels b'),'Максимальный уровень');
  assert.equal(await p.getAttribute('#xp-levels .level-cup','data-level'),'20');
  await p.click('.xp-all');await fit(p);
  assert.equal(await p.getAttribute('.cup-tile[aria-current]','data-cup'),'20');
  assert.equal(await p.locator('.cup-tile').count(),20);
  await p.click('[data-cup="20"]',webgl);
  assert.equal(await p.textContent('.cup-goal b'),'Максимальный уровень');
  assert(await p.isDisabled('.cup-view button:last-child'));
  assert.deepEqual(errors,[]);await p.close()
 }
 console.log('PASS level 20 at threshold and beyond, retained XP, full meter, no level 21')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await progressInCup(browser);await reset(browser);await existing(browser);await levelUp(browser);await complete(browser);await allCups(browser);await maximum(browser);await save(browser)}
 finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
