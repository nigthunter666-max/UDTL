// Local UI, intercepted reads and writes only.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,xpTea:tea,other}=require('./ratings.cjs');

async function lesson(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,[tea,other]);
 p.setDefaultTimeout(10000);
 await tab(3);await p.click('#xp-profile');
 const lesson=p.locator('.xp-lesson'),step=n=>lesson.locator('.xp-steps button').nth(n-1);
 const score=()=>lesson.locator('.xp-track span').textContent();
 const play=p.locator('#xp-play');
 const earned=()=>p.textContent('.xp-balance b');
 assert.equal(await earned(),'60 XP');
 assert.match(await p.innerText('.xp-calendar'),/даст в два раза больше опыта/);
 assert.doesNotMatch(await p.innerText('.xp-calendar'),/вместо/);
 if(width===390){
  await p.waitForSelector('.xp-lesson.running[data-step="1"]');
  await p.waitForFunction(()=>document.querySelector('.xp-track span').textContent==='Всего 20 XP');
  await play.click();
  const fraction=()=>step(1).evaluate(b=>b.querySelector('em').style.transform);
  const stopped=await fraction();
  await p.waitForTimeout(300);
  assert.equal(await fraction(),stopped);
  assert.equal(await lesson.evaluate(el=>el.getAnimations({subtree:true}).some(a=>a.playState==='running')),false);
  await play.click();
  await p.waitForSelector('.xp-lesson.running[data-step="2"]');
  await p.evaluate(()=>document.querySelector('main').scrollTop=99999);
  await p.waitForSelector('.xp-lesson:not(.running)',{state:'attached'});
  await p.evaluate(()=>document.querySelector('main').scrollTop=0);
  await p.waitForSelector('.xp-lesson.running[data-step="3"]');
  await p.waitForFunction(()=>document.querySelector('.xp-track span').textContent==='Всего 70 XP');
  await p.waitForSelector('.xp-lesson[data-step="4"]:not(.running)');
  assert.equal(await play.textContent(),'Ещё раз');
  await play.click();
  assert.equal(await lesson.getAttribute('data-step'),'1');
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.waitForSelector('.xp-lesson:not(.running)')
 }else{
  assert.equal(await lesson.getAttribute('data-step'),'4');
  await play.click();assert.equal(await score(),'Всего 20 XP');
  await play.click();assert.equal(await score(),'Всего 30 XP')
 }
 const height=(await lesson.boundingBox()).height;
 for(const [i,n] of [20,10,40,70].entries()){
  await step(i+1).click();
  assert.equal(await step(i+1).getAttribute('aria-current'),'step');
  assert.equal(await lesson.locator('.xp-amount .active').textContent(),'+'+n+' XP');
  assert.equal(await score(),['Всего 20 XP','Всего 30 XP','Всего 70 XP','30 XP до уровня 3'][i]);
  assert.equal((await lesson.boundingBox()).height,height);
  assert.equal(await lesson.evaluate(el=>el.getAnimations({subtree:true}).length),0);
  assert.equal(await earned(),'60 XP')
 }
 assert.equal(await lesson.locator('.xp-track b').textContent(),'Уровень 1 → 2');
 await p.click('#xp-back');assert.equal(await p.textContent('main h1'),'Профиль');
 assert.equal(await p.textContent('#achievements .level-line span'),'60 XP');
 await p.click('#xp-profile');await p.click('#xp-catalog');
 await p.waitForSelector('[data-cat]');
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'step navigation, accessibility, isolated balance, profile and catalogue')
}
async function motion(browser){
 const {page:p,tab,errors}=await openPage(browser,390,[tea,other]);
 await tab(3);await p.click('#xp-profile');await p.waitForSelector('.xp-lesson.running');
 const lesson=p.locator('.xp-lesson');
 await p.waitForTimeout(600);
 for(const i of [1,2,3,0]){
  await lesson.locator('.xp-steps button').nth(i).click();
  await p.waitForFunction(()=>document.querySelector('.xp-scenes>.active').getAnimations().some(a=>a.transitionProperty==='transform'));
  const transitions=await lesson.evaluate(card=>{
   const style=el=>el.getAnimations().map(a=>a.transitionProperty);
   return [...card.querySelectorAll('.xp-scenes>div')].filter(el=>style(el).includes('opacity')).length
  });
  assert.equal(transitions,2);
  await p.waitForTimeout(550)
 }
 // Drive a single run at each display cadence, independent of the test monitor.
 // Only replace the frame scheduler during this synchronous sample.
 const sample=hz=>lesson.evaluate((card,hz)=>{
  const raf=window.requestAnimationFrame,cancel=window.cancelAnimationFrame;
  const pending=new Map(),values=new Set(),track=card.querySelector('.xp-track i');
  let id=0;
  try{
   window.requestAnimationFrame=fn=>{pending.set(++id,fn);return id};
   window.cancelAnimationFrame=key=>pending.delete(key);
   card.querySelector('.xp-steps button').click();
   card.querySelector('#xp-play').click();
   let peak=0,previous=0;
   for(let f=0;f<=hz*3;f++){
    const now=f*1000/hz;
    const queue=[...pending.values()];pending.clear();
    for(const fn of queue)fn(now);
    const value=Number(track.style.transform.slice(7,-1));
    peak=Math.max(peak,Math.abs(value-previous));previous=value;
    values.add(value)
   }
   card.querySelector('.xp-steps button').click();
   return {count:values.size,final:previous,peak}
  }finally{window.requestAnimationFrame=raf;window.cancelAnimationFrame=cancel}
 },hz);
 for(const hz of [60,120]){
  const result=await sample(hz);
  assert(result.count>=hz-1,JSON.stringify(result));
  assert.equal(result.final,.5);assert(result.peak<.8/hz);
  console.log('PASS simulated',hz,'Hz',result)
 }
 assert.deepEqual(errors,[]);await p.close()
}
async function hints(browser){
 const coffee={...other,cat:'Кофе',name:'Латте'};
 const {page:p,tab,errors}=await openPage(browser,320,[{...tea,body:'Мой отзыв'},coffee]);
 await tab(3);await p.click('#xp-profile');await p.click('#xp-lucky');
 await p.click('.tile');await require('./scan.cjs').edit(p);
 assert.deepEqual(await p.locator('#tier-reward span').allTextContents(),['Оценка ×2','Новая категория +40 XP']);
 await p.click('[data-grade=B]');await p.fill('#body','С корицей.');
 assert.equal(await p.textContent('#review-reward.ready'),'+10 XP');
 await p.fill('#body','  ');
 assert.equal(await p.locator('#review-reward.ready').count(),0);
 await tab(0);await p.click('[data-cat=Чай]');
 await p.click('.tile');await require('./scan.cjs').edit(p);
 assert.equal(await p.textContent('#tier-reward'),'');
 assert(await p.isHidden('#review-reward'));
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS first category, double XP and no repeated rewards on edits')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await motion(browser);await hints(browser);for(const w of [320,390,900])await lesson(browser,w)}
 finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
