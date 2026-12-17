// Intercepted catalogue and social RPCs only. Run with node tests/tastes.cjs.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea}=require('./ratings.cjs');
const nickname='<b>Однофамилец</b>'.repeat(3);
let photo=0;
const rating=(name,grade,author='self',cat='Чай',at=100)=>
 ({...tea,name,grade,author,cat,at,nick:nickname,image:String(++photo).padStart(36,'0')});
const pair=(name,mine,peer)=>[rating(name,mine),rating(name,peer,'peer')];
const fit=async p=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,#peer,.taste-pair,.taste-link,.taste-tabs,.taste-row,.taste-rules')]
 .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className)),[]);
async function session(browser,width,rows,links={}){
 const {page:p,tab,errors}=await openPage(browser,width,rows);
 await p.addInitScript(({photos,links,nickname})=>{
  const friend={id:'123456789',name:nickname,status:'friend',ticket:'1'};
  window.socialRPC=async op=>op==='view'?{...friend,status:window.revoked?'none':'friend',photos}:
    {id:'987654321',items:window.revoked?[]:[friend]};
  window.duplicatesMock=()=>({data:{version:2,links}});
 },{photos:rows.filter(r=>r.author==='peer').map(r=>r.image),links,nickname});
 await p.reload();await p.waitForSelector('[data-overview]');await p.locator('#launch').waitFor({state:'detached'});
 await tab(3);await p.click('[data-friend]');await p.waitForSelector('#taste-open');
 return {p,tab,finish:async()=>{assert.deepEqual(errors,[]);await p.close()}}
}
async function comparison(browser){
 const rows=[
  ...pair('Мята','A','A'),rating('Мята','F','self','Чай',10),rating('Мята','D','stranger'),
  ...pair('Бергамот','B','A'),...pair('Эрл Грей','S','F'),...pair('Очень длинное название '.repeat(5)+'<b>Чай</b>','F','F'),
  rating('Адреналин','D','self','Энергетики'),rating('Adrenaline Rush','S','self','Энергетики',10),
  rating('Классика','B','peer','Лимонады'),rating('Классика','C','self','Лимонады',5),
  rating('Другой','S'),rating('Другой','F','stranger'),rating('Мята','S','peer','Кофе'),rating('Латте','C','peer','Кофе')
 ];
 const {p,finish}=await session(browser,390,rows,{'Лимонады:классика':{name:'Адреналин',cat:'Энергетики'}});
 const dial=()=>p.textContent('.taste-dial b');
 assert.equal(await dial(),'68%'); // (100 + 80 + 0 + 100 + 60) / 5
 await p.click('[data-peer-grade=A]');assert.equal(await dial(),'68%');
 await p.click('#taste-open');await fit(p);
 assert.equal(await p.textContent('.taste-person:last-child b'),nickname);
 assert.equal(await p.locator('.taste-person b b,.taste-row b').count(),0);
 assert.deepEqual(await p.locator('.taste-tabs b').allTextContents(),['5','2','3','1']);
 assert.equal(await p.locator('.taste-picks .taste-row').count(),1);
 assert.match(await p.textContent('.taste-picks'),/Кофе/);
 assert.equal(await p.locator('.taste-rows .taste-row').count(),5);
 await p.click('[data-taste-filter=favorites]');
 assert.equal(await p.locator('.taste-rows .taste-row').count(),1);
 assert.ok((await p.locator('.taste-rows .tier').allTextContents()).every(x=>['A','S'].includes(x)));
 await p.click('[data-taste-filter=same]');
 assert.equal(await p.locator('.taste-rows .taste-row').count(),2);
 await p.click('[data-taste-filter=different]');
 const first=p.locator('.taste-rows .taste-row').first();
 assert.deepEqual(await first.locator('.tier').allTextContents(),['S','F']);
 assert.deepEqual(await p.locator('.taste-rows small').allTextContents(),['Чай · 0%','Энергетики · 60%','Чай · 80%']);
 await p.click('.taste-rules summary');
 assert.equal(await p.textContent('.taste-average b'),'(100 × 2 + 80 + 60 + 0) ÷ 5 = 68%');
 await first.click();await p.waitForSelector('#to-friend');
 assert.match(await p.textContent('#to-friend'),/К сравнению/);
 await p.click('#to-friend');await p.waitForSelector('[data-taste-filter=different][aria-pressed=true]');
 assert.equal(await p.locator('.taste-rules[open]').count(),1);
 await p.click('#friends-back');await p.waitForSelector('[data-peer-grade=A][aria-pressed=true]');
 await p.click('#taste-open');
 await p.evaluate(()=>{window.revoked=true;document.dispatchEvent(new Event('visibilitychange'))});
 await p.waitForSelector('#achievements');
 assert.equal(await p.locator('#taste-open,.taste-hero,.taste-row').count(),0);
 assert.equal(await p.evaluate(()=>window.writes),0);
 await finish();console.log('PASS taste scores, aliases and merged cards, identity, filters, return, revoked friendship')
}
async function firstDrink(browser){
 const {p,finish}=await session(browser,320,[rating('Сенча','S','peer'),rating('Сенча','A','self','Кофе')]);
 const dial=()=>p.textContent('.taste-dial b');
 assert.equal(await dial(),'?');await p.click('#taste-open');await fit(p);
 assert.equal(await p.locator('.taste-tabs').count(),0);
 assert.match(await p.textContent('.taste-hero'),/Общих оценок пока нет/);
 await p.click('.taste-picks .taste-row');await require('./scan.cjs').edit(p);await p.click('[data-grade=F]');await p.click('#send');
 await p.waitForSelector('#to-friend');await p.click('#to-friend');await p.waitForSelector('.taste-hero');
 assert.equal(await dial(),'0%');assert.match(await p.textContent('.taste-hero small'),/Предварительный/);
 assert.ok(await p.isDisabled('[data-taste-filter=same]'));
 await p.click('.taste-rows .taste-row');await require('./scan.cjs').edit(p);await p.click('[data-grade=S]');await p.click('#send');
 await p.waitForSelector('#to-friend');await p.click('#to-friend');await p.waitForSelector('.taste-hero');
 assert.equal(await dial(),'100%');assert.ok(await p.isDisabled('[data-taste-filter=different]'));
 assert.equal(await p.locator('.taste-picks').count(),0);
 assert.equal(await p.locator('.taste-progress').evaluate(el=>el.getAnimations().length),0);
 await fit(p);await finish();console.log('PASS no overlap, first rating, true zero, re-rating, 100% and reduced motion')
}
async function many(browser){
 const rows=Array.from({length:27},(_,i)=>pair('Напиток '+i,'A',i===0?'C':'S')).flat();
 const {p,finish}=await session(browser,900,rows);
 await p.click('#taste-open');await fit(p);assert.equal(await p.textContent('.taste-dial b'),'79%');
 await p.click('#taste-more');const cards=p.locator('.taste-rows .taste-row');
 assert.equal(await cards.count(),27);await cards.last().click();await p.click('#to-friend');
 await p.waitForSelector('.taste-hero');assert.equal(await cards.count(),27);
 assert.ok(await p.locator('main').evaluate(el=>el.scrollTop>0));
 await finish();console.log('PASS rounding, pagination and scroll')
}
async function emptyFriend(browser){
 const {p,finish}=await session(browser,320,[tea]);
 await p.click('#taste-open');await fit(p);
 assert.equal(await p.locator('.taste-row,.taste-table,.taste-progress').count(),0);
 assert.match(await p.textContent('.taste-hero'),/один и тот же/);
 await p.click('#friends-back');
 assert.match(await p.textContent('#peer'),/пока нет оценок/);
 await finish();console.log('PASS friend with no ratings')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await comparison(browser);await firstDrink(browser);await many(browser);await emptyFriend(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
