const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {openPage,other}=require('./ratings.cjs');
const date=Date.UTC(2026,11,16),cat='Энергетики';
const rows=Array.from({length:29},(_,i)=>({...other,cat,name:'Test '+(i+1),at:date-100+i,
 image:(i+1).toString().padStart(36,'0'),author:'peer',xpMeta:{first:date-100+i}}));
const friend={id:'123456789',name:'Друг',ticket:'123',status:'friend',photos:rows.map(r=>r.image)};
function install({friend,bonus}){
 window.mockLedger={xpHistory:[],photoCount:0,medalXP:0,xpBonus:bonus,otherGrants:bonus?[{points:bonus,at:Date.UTC(2026,11,15,12)}]:[]};
 window.socialRPC=async op=>op==='view'?friend:{id:'987654321',items:[friend]};
 window.communityMock=async({op,targets})=>{
  if(op==='feed')return {data:{friends:[friend]}};
  if(op!=='levels'||window.offlineLevels)return {error:'offline'};
  const data=await window.project(targets);
  if(window.older)for(const item of data.levels)item.xp=1090;
  if(window.delayLevels)await new Promise(resolve=>window.releaseLevels=resolve);
  return {data}
 }
}
async function session(browser,entries,bonus,modern=false){
 const {levelSummaries}=await import('../supabase/functions/community/levels.mjs');
 const {page:p,tab,errors}=await openPage(browser,402,entries);
 p.setDefaultTimeout(12000);
 await p.exposeFunction('project',targets=>levelSummaries(targets,async ids=>ids.map(id=>{
  const own=id==='self',points=own?bonus:200;
  return {id,snapshot:{entries20:own?entries.filter(e=>e.author==='self'):rows,xpNow:date+3600000,
   xpHistory:[],xpBonus:points,otherGrants:points?[{at:date-3600000,points}]:[]}}
 }),async()=>({})));
 await p.addInitScript(install,{friend,bonus});
 if(modern)await p.goto('https://udtl.test/index.html');
 else await p.reload();
 await p.locator('#launch').waitFor({state:'detached'});
 return {p,tab,finish:async()=>{assert.deepEqual(errors,[]);await p.close()}}
}
async function peer(browser,modern=false){
 const {p,tab,finish}=await session(browser,rows,0,modern);
 await tab(3);await p.evaluate(()=>window.delayLevels=true);
 if(modern)await p.click('[data-stat=friends]');
 await p.click('[data-friend]');await p.waitForSelector('#peer .mine-row');
 assert.equal(await p.locator('#peer .level-line').count(),0,'no guessed level while waiting');
 assert.equal(await p.locator('#peer [data-mini-level],#peer .cup-badge').count(),0);
 if(modern)assert.equal(await p.locator('#peer .frame-level,#p19-wall[data-cup-finish]').count(),0);
 await p.waitForFunction(()=>window.releaseLevels!==undefined);
 await p.evaluate(()=>{window.delayLevels=false;window.releaseLevels()});
 await p.waitForSelector('#peer .level-line');
 assert.equal(await p.textContent('#peer .level-line b'),'Уровень 12');
 assert.equal(await p.textContent('#peer .level-line span'),'1290 XP');
 const checkLocked=async()=>{
  assert.equal(await p.getAttribute('#peer .cup-badge.sealed','data-cup-level'),'12');
  assert.equal(await p.locator('#peer :is([data-inspect],.level-material,.level-cup,.cup-chip)').count(),0)
 };
 await checkLocked();
 if(modern){
  assert.equal(await p.textContent('#peer [data-mini-level]'),'Ур. 12');
  await p.waitForSelector('#peer .p19-card[data-cup-finish="12"] .frame-level');
  assert.equal(await p.getAttribute('#p19-wall','data-cup-finish'),'12');
 }
 // The older refresh finishes last. It must not move 12 back to 11.
 await p.evaluate(()=>{
  delete window.releaseLevels;window.delayLevels=window.older=true;
  window.dispatchEvent(new Event('online'))
 });
 await p.waitForFunction(()=>window.releaseLevels!==undefined);
 await p.evaluate(()=>{
  window.delayLevels=window.older=false;
  window.newResponse=false;
  const before=window.communityMock;
  window.communityMock=async req=>{
   const answer=await before(req);
   if(req.op==='levels')window.newResponse=true;
   return answer
  };
  document.dispatchEvent(new Event('visibilitychange'))
 });
 await p.waitForFunction(()=>window.newResponse);
 await p.evaluate(()=>window.releaseLevels());
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 assert.equal(await p.textContent('#peer .level-line b'),'Уровень 12');
 await tab(0);await p.click('[data-rank-view=friends]');
 await p.waitForSelector('.feed-level');
 assert.match(await p.locator('.feed-card').first().innerText(),/Новый уровень 12/);
 await tab(3);await p.evaluate(()=>window.offlineLevels=true);
 if(modern)await p.click('[data-stat=friends]');
 await p.click('[data-friend]');await p.getByText('Не удалось обновить уровень').waitFor();
 assert.equal(await p.locator('#peer .level-line').count(),0);
 assert.equal(await p.locator('#peer [data-mini-level],#peer .cup-badge').count(),0);
 if(modern)assert.equal(await p.locator('#peer .frame-level,#p19-wall[data-cup-finish]').count(),0);
 assert(await p.locator('#peer .mine-row').count()>0);
 await p.evaluate(()=>window.offlineLevels=false);
 await p.click('[data-retry-level]');
 await p.waitForSelector('#peer .level-line');
 assert.equal(await p.textContent('#peer .level-line span'),'1290 XP');
 await checkLocked();
 await finish();
 console.log('PASS profile and feed agree at 1290, no speculative friend XP when slow or offline')
}
async function owner(browser,bonus){
 const own=rows.slice(0,28).map(r=>({...r,author:'self'}));
 const {p,tab,finish}=await session(browser,[...own,rows[28]],bonus);
 const old=bonus===200?11:12;
 await tab(3);assert.equal(await p.textContent('#profile-level b'),'Уровень '+old);
 await tab(1);await p.fill('#query','Test 29');await p.click('[data-match]');
 await require('./scan.cjs').edit(p);await p.click('[data-grade=A]');await p.fill('#body','Отзыв');
 await p.evaluate(old=>{if(old===12)window.replyWithZero=true;else window.replyWithoutLedger=true},old);
 await p.click('#send');await p.waitForSelector('#xp-notice');
 assert.equal(await p.textContent('#xp-notice b'),old===11?'Новый уровень 12':'Уровень 12');
 assert.equal(await p.textContent('#xp-notice strong'),'+30 XP');
 assert.equal(await p.evaluate(()=>window.writes),1);
 await tab(3);assert.equal(await p.textContent('#profile-level b'),'Уровень 12');
 assert.equal(await p.textContent('#profile-level .level-line span'),(1090+bonus)+' XP');
 await finish();
 console.log('PASS incomplete save response verified once, '+old+' → 12, no duplicate write')
}
async function board(browser){
 const {page:p,tab,errors}=await openPage(browser,402,rows.slice(0,2));
 await p.clock.install();
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await tab(1);await p.click('[data-cat]');
 await p.waitForSelector('#tier-board');
 assert.equal(await p.locator('.tile').count(),2);
 await p.evaluate(newRow=>{
  window.publishRating(newRow);
  document.dispatchEvent(new Event('visibilitychange'))
 },rows[2]);
 await p.getByText('3 напитка',{exact:true}).first().waitFor();
 assert.equal(await p.locator('.tile').count(),3);
 // Count the catalogue decisions fetched alongside each snapshot. Leave
 // one read pending across the next tick to check request coalescing.
 await p.evaluate(row=>{
  window.publishRating(row);
  window.reads=0;
  window.duplicatesMock=async()=>{
   if(++window.reads===1)await new Promise(resolve=>window.releaseRead=resolve);
   return {data:{version:0,links:{}}}
  };
  Object.defineProperty(document,'hidden',{configurable:true,value:true})
 },rows[3]);
 const tick=()=>p.clock.fastForward(15000);
 const reads=()=>p.evaluate(()=>window.reads);
 await tick();assert.equal(await reads(),0);
 await p.evaluate(()=>{delete document.hidden;Object.defineProperty(navigator,'onLine',{configurable:true,value:false})});
 await tick();assert.equal(await reads(),0);
 await p.evaluate(()=>{delete navigator.onLine});
 await tick();assert.equal(await reads(),1);
 await tick();assert.equal(await reads(),1);
 await p.evaluate(()=>window.releaseRead());
 await p.getByText('4 напитка',{exact:true}).first().waitFor();
 assert.equal(await p.locator('.tile').count(),4);
 await tab(0);await p.click('[data-rank-view=friends]');
 await p.waitForSelector('#feed-refresh:enabled');
 const before=await reads();
 await p.evaluate(row=>window.publishRating(row),rows[4]);
 await tick();
 await p.locator('.feed-product b').filter({hasText:rows[4].name}).waitFor();
 assert.equal(await reads(),before+1,'only the feed should poll');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS resume and 15-second board/feed updates, paused when hidden or offline, no overlapping reads')
}
(async()=>{
 const b=process.env.NARROW?await webkit.launch({executablePath:webkit.executablePath()}):await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await peer(b,true);await peer(b);await board(b);if(!process.env.NARROW){await owner(b,200);await owner(b,240)}}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
