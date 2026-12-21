const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {openPage,xpTea:tea,other}=require('./ratings.cjs');
async function gainDetails(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[{...tea,name:'Ассам'},other]);
 p.setDefaultTimeout(11000);
 await tab(0);await p.click('[data-cat]');await p.locator('article:has-text("Зелёный чай") .tile').click();
 await require('./scan.cjs').edit(p);await p.click('[data-grade=F]');await p.click('#send');
 await p.waitForSelector('#xp-notice .xp-gain140');
 // A full-width button used to leave zero space for the level and meter.
 const checkNotice=async()=>{
  const layout=await p.locator('#xp-notice').evaluate(note=>{
   const copy=note.querySelector('.grow'),button=note.querySelector('.xp-gain140');
   return {copy:copy.offsetWidth,meter:copy.querySelector('.rating-progress').offsetWidth,
    fits:[note,copy,button].every(el=>el.scrollWidth<=el.clientWidth+1),
    lines:copy.querySelector('b').getClientRects().length}
  });
  assert(layout.fits&&layout.copy>=100&&layout.meter>=100&&layout.lines<=2,JSON.stringify(layout))
 };
 await checkNotice();
 assert.equal(await p.textContent('#xp-notice strong'),'+20 XP');
 assert.match(await p.textContent('#toast'),/Место в категории 1 → 2/);
 await p.click('.xp-gain140');
 assert.match(await p.textContent('#gain-detail140'),/за фото/i);
 await checkNotice();
 await p.evaluate(()=>document.documentElement.style.fontSize='200%');
 await checkNotice();
 await p.click('.xp-gain140');
 assert.equal(await p.getAttribute('.xp-gain140','aria-expanded'),'false');
 await checkNotice();
 assert.equal(await p.evaluate(()=>window.writes),1);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS category movement and XP details after one confirmed rating')
}
async function challenge(browser,width){
 const first=Date.UTC(2026,11,16);
 const rows=[{...tea,name:'Ассам',xpMeta:{first}},{...tea,name:'Улун',xpMeta:{first}},other];
 const {page:p,tab,errors}=await openPage(browser,width,rows);
 p.setDefaultTimeout(12000);
 await tab(3);await p.click('.level-link');await p.click('#xp-open');
 assert.match(await p.innerText('#xp-lucky'),/Кофе/);
 assert.match(await p.locator('.xp-goal').first().innerText(),/2 \/ 3/);
 await p.click('#xp-calc summary');
 await p.click('#xp-added');assert.equal(await p.textContent('#xp-total'),'+100 XP');
 assert.equal(await p.locator('#xp-photos').count(),0);
 await p.click('#xp-added');assert.equal(await p.textContent('#xp-total'),'+70 XP');
 assert.equal(await p.evaluate(()=>window.writes),0);
 await tab(0);await p.click('[data-cat]');await p.locator('article:has-text("Зелёный чай") .tile').click();
 await require('./scan.cjs').edit(p);assert.equal(await p.locator('#attach-own,#file').count(),0);
 await p.click('[data-grade=F]');await p.click('#compare-tools summary');
 await p.selectOption('#compare-with',{label:'Ассам'});
 const prefix=await p.inputValue('#body');
 assert.match(prefix,/^По сравнению с «Ассам»/);
 await p.click('#send');assert.equal(await p.evaluate(()=>window.writes),0);
 await p.fill('#body',prefix+'намного более терпкий, с долгой горчинкой.');
 assert.match(await p.textContent('#rating-preview'),/\+170 XP/);
 await p.click('#send');await p.waitForSelector('#xp-notice.promoted');
 assert.equal(await p.textContent('#xp-notice strong'),'+170 XP');
 assert.equal(await p.textContent('#xp-notice b'),'Новый уровень 4');
 assert.match(await p.textContent('#xp-notice small'),/Задание дня/);
 if(width===390){
  assert(await p.locator('#xp-notice img').evaluate(el=>el.src===cupBadges.image(2)));
  await p.click('.cup-watch');
  await p.waitForSelector('.cup-art[data-level="3"][data-playback="playing"]');
  await p.waitForSelector('.cup-art[data-level="4"][data-playback="still"]',{timeout:60000});
  await p.keyboard.press('Escape');await p.locator('.cup-dialog').waitFor({state:'detached'});
  assert.equal(await p.locator('.cup-return,#xp-notice,[data-upgrade]').count(),0);
  await tab(3);
  for(const n of [3,4])await p.waitForSelector('#achievements [data-upgrade="'+n+'"]');
  await p.locator('#achievements [data-upgrade]').waitFor({state:'detached'});
  assert(await p.locator('#achievements .level-cup img').evaluate(el=>el.currentSrc===cupBadges.image(4)));
  assert.equal(await p.locator('.cup-return,#xp-notice').count(),0)
 }else await p.click('.dismiss-notice');
 await tab(3);await p.click('.level-link');await p.click('#xp-open');
 assert.equal(await p.textContent('.xp-balance b'),'250 XP');
 assert.match(await p.locator('.xp-goal.complete').innerText(),/3 \/ 3/);
 assert.deepEqual(await p.locator('.xp-sum b').allTextContents(),['60 XP','10 XP','40 XP','60 XP','80 XP']);
 assert.equal(await p.evaluate(()=>document.querySelector('main').scrollWidth>document.querySelector('main').clientWidth),false);
 await tab(0);await p.click('[data-cat]');await p.locator('article:has-text("Зелёный чай") .tile').click();
 await require('./scan.cjs').edit(p);await p.click('[data-grade=S]');await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.locator('#xp-notice').count(),0);
 await tab(3);assert.equal(await p.textContent('.level-line span'),'250 XP');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'catalogue photo, valid comparison, daily goal, multi-level unlock, F to S and unchanged XP')
}
async function legacy(browser){
 const old={...tea,name:'Улун',at:'2026-12-14T20:00:00Z',body:'Отзыв до сброса'};
 const {page:p,tab,errors}=await openPage(browser,320,[tea,old]);
 await p.addInitScript(()=>window.legacyXP=true);await p.reload();
 await tab(3);await p.click('.level-link');await p.click('#xp-open');
 assert.equal(await p.locator('#xp-lucky,#xp-photos').count(),0);
 assert.equal(await p.textContent('.xp-balance b'),'60 XP');
 await tab(0);await p.click('[data-cat]');
 await p.locator('.tile[title="Улун"]').click();await require('./scan.cjs').edit(p);
 await p.fill('#body','Правка старого отзыва');await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.locator('#xp-notice').count(),0);
 await tab(3);assert.equal(await p.textContent('.level-line span'),'60 XP');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS missing migration falls back to the original API on initial read only')
}
async function resetEdits(browser){
 const cutoff=Date.parse('2026-12-15T00:11:57Z');
 const old={...tea,at:cutoff,body:'Старый отзыв'};
 const otherOld={...old,name:'Ассам',at:tea.at,xpMeta:{first:null,own:true,added:true,shared:true}};
 const before={...old,name:'Улун',at:tea.at,xpMeta:{first:cutoff-1,own:true}};
 const after={...tea,name:'Матча',at:cutoff+1,body:'Новый отзыв'};
 const {page:p,tab,errors}=await openPage(browser,320,[old,otherOld,before,after]);
 const check=async()=>{
  await tab(3);
  assert.equal(await p.textContent('#achievements .level-line span'),'70 XP');
  assert.deepEqual(await p.locator('.account .stats b').allTextContents(),['4','1','4']);
  await p.click('#xp-profile');
  assert.deepEqual(await p.locator('.xp-sum b').allTextContents(),['20 XP','10 XP','40 XP']);
  assert.match(await p.locator('.xp-goal').first().innerText(),/0 \/ 3/)
 };
 await check();
 for(const [name,body] of [['Зелёный чай','По сравнению с «Ассам» вкус ярче и дольше чувствуется горчинка.'],
   ['Зелёный чай','Правка второй раз'],['Ассам','Снова пробую этот чай'],['Матча','Текст к новой оценке']]){
  await tab(0);await p.click('[data-cat]');
  await p.locator('.tile[title="'+name+'"]').click();await require('./scan.cjs').edit(p);
  await p.fill('#body',body);
  if(name!=='Матча'){
   assert.doesNotMatch(await p.textContent('#compare-tools'),/\+60 XP|для бонуса/i);
   assert.equal(await p.locator('#tier-reward span,#review-reward:visible').count(),0)
  }
  await p.click('#send');await p.waitForSelector('.tile');
  assert.equal(await p.locator('#xp-notice').count(),0);
  await check()
 }
 assert.equal(await p.evaluate(()=>window.writes),4);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS cutoff, null first save, comparison, repeated edits, post-reset XP and daily progress')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await gainDetails(browser);await resetEdits(browser);await legacy(browser);await challenge(browser,320);await challenge(browser,390)}
 finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
