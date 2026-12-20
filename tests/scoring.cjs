// The example must agree with the real ranking and must not submit any ratings.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other}=require('./ratings.cjs');
const orange={...tea,cat:'Лимонады',name:'Апельсин'};
const rows=[
 {...orange,at:1,grade:'F'},orange,
 {...orange,author:other.author,grade:'S'},
 {...orange,name:'Вишня',grade:'B'}
];
async function checkBlender(guide){
 const row=guide.locator('.orange-mix');
 const replay=guide.getByRole('button',{name:/Повторить смешивание/});
 const frames=await row.evaluate(el=>{
  const animations=el.getAnimations({subtree:true}).filter(a=>a.animationName);
  const score=el.querySelector('.flavour-points');
  const tier=el.querySelector('small b');
  const duration=animations.find(a=>a.animationName==='pourScore').effect.getTiming().duration;
  for(const a of animations)a.pause();
  return [.1,.4,.55,.7,.8,.93,1.1].map(t=>{
   for(const a of animations)a.currentTime=duration*t;
   const jar=el.querySelector('.blender').getBoundingClientRect();
   const box=score.getBoundingClientRect();
   const label=tier.getBoundingClientRect();
   return {
    tier:{x:label.x,y:label.y,opacity:Number(getComputedStyle(tier).opacity)},
    badges:[...el.querySelectorAll('.mix-inputs b')].map(b=>{
     const r=b.getBoundingClientRect();
     return [Number(getComputedStyle(b).opacity),Math.abs(r.x+r.width/2-jar.x-jar.width/2)]
    }),
    swirl:Number(getComputedStyle(el.querySelector('.mix-swirl')).opacity),
    opacity:Number(getComputedStyle(score).opacity),
    glow:Number(getComputedStyle(score.firstChild,'::before').opacity),
    x:box.x,y:box.y
   }
  })
 });
 const [start,inside,spin,flight,land,fade,end]=frames;
 assert.equal(start.badges.length,2);
 assert(start.badges.every(([opacity,distance])=>opacity===1&&distance>25));
 assert(inside.badges.every(([opacity,distance])=>opacity===1&&distance<12));
 assert(spin.swirl>.9&&spin.opacity===0);
 assert(spin.tier.opacity===0&&end.tier.opacity===1);
 assert(flight.tier.x>end.tier.x&&flight.tier.y<end.tier.y);
 assert(flight.opacity===1&&flight.x<end.x&&flight.y<end.y);
 assert(land.glow>fade.glow&&fade.glow>0&&end.glow===0);
 assert(end.badges.every(([opacity])=>opacity===0)&&end.opacity===1);
 await replay.click();
 assert(await row.evaluate(el=>el.getAnimations({subtree:true}).some(a=>
  a.animationName==='pourScore'&&a.playState==='running'&&a.currentTime<1000)));
 await row.evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.finish()));
 assert.equal(await row.locator('.flavour-points').textContent(),'72')
}
async function check(browser,width,height){
 const {page:p,errors}=await openPage(browser,width,rows);
 await p.setViewportSize({width,height});
 const open=p.getByRole('button',{name:'Как считаются баллы?'}),guide=p.locator('#score-guide');
 const closed=()=>guide.waitFor({state:'detached'});
 assert.equal(await p.textContent('[data-cat] small'),'2 напитка');
 await open.click();
 assert.equal(await guide.getAttribute('aria-labelledby'),'guide-title');
 assert.equal(await guide.locator('.example-total strong').textContent(),'«Апельсин» на 1‑м месте');
 assert.equal(await guide.locator('.calculation').textContent(),'Отрыв в 12 баллов');
 assert.doesNotMatch(await guide.innerText(),/Балл категории|категории делят место/);
 assert.deepEqual(await guide.locator('.guide-drink small b').allTextContents(),['S','B']);
 assert.deepEqual(await guide.locator('.mix-inputs b').allTextContents(),['A','S']);
 if(width===390)await checkBlender(guide);
 else{
  assert(await guide.locator('.remix').isHidden());
  assert.equal(await guide.locator('.orange-mix .flavour-points').evaluate(el=>getComputedStyle(el).opacity),'1')
 }
 const gaps=await guide.locator('.guide-drink').evaluateAll(rows=>rows.map(row=>{
  const name=row.querySelector('strong').getBoundingClientRect();
  const tier=row.querySelector('small b').getBoundingClientRect();
  return tier.left-name.right
 }));
 assert(gaps.every(g=>Math.abs(g-8)<1),'each result tier sits next to its drink name');
 assert.deepEqual(await guide.locator('[data-example-grade] small').allTextContents(),['100','80','60','40','20','0']);
 await guide.locator('[data-example-grade="F"]').click();
 if(width!==390)assert.equal(await guide.evaluate(el=>el.getAnimations({subtree:true}).length),0);
 for(const mode of ['mine','all']){
  await guide.locator('[data-example-mode="'+mode+'"]').click();
  assert.equal(await guide.locator('[data-example-grade="F"]').getAttribute('aria-pressed'),'true');
  const rule=await guide.locator('.category-rule').textContent();
  if(mode==='mine'){
   assert.equal(await guide.locator('.orange-mix').count(),0);
   assert(await guide.locator('.blender>svg').isHidden());
   assert.match(rule,/твои баллы/);
   assert.doesNotMatch(rule,/3 оценки/);
  }else{
   assert.match(rule,/напитков одной категории/);
  }
  // Exercise rapid changes too. Read the actual text before any motion finishes.
  const values=await guide.evaluate(el=>[...el.querySelectorAll('[data-example-grade]')].map(button=>{
   button.click();
   return [
    el.querySelector('.example-math').textContent,
    ...[...el.querySelectorAll('.guide-drink small,.flavour-points')].map(n=>n.textContent),
    el.querySelector('.calculation').textContent,
    el.querySelector('.example-total strong').textContent,
    el.querySelectorAll('[data-example-grade][aria-pressed=true]').length
   ]
  }));
  for(const [i,grade] of [...'SABCDF'].entries()){
   const mine=mode==='mine',own=100-20*i,drink=mine?own:(own+100)/2,index=mine?drink:(2*drink+180)/5,gap=Math.abs(index-60);
   assert.deepEqual(values[i],[
    (mine?grade:'('+own+' + 100) ÷ 2')+' = '+drink,
    mine?grade:'SSAABB'[i],String(index),'B','60',
    gap?'Отрыв в '+gap+(!mine&&gap===4?' балла':' баллов'):'По 60 баллов',
    drink===60?'Оба на 1‑м месте':drink>60?'«Апельсин» на 1‑м месте':'«Вишня» на 1‑м месте',1
   ])
  }
 }
 await guide.locator('.guide-note').scrollIntoViewIfNeeded();
 assert.equal(await guide.evaluate(el=>[el,el.querySelector('.guide-body'),...el.querySelectorAll('.guide-step')]
  .every(x=>x.scrollWidth<=x.clientWidth+1)&&el.getBoundingClientRect().bottom<=innerHeight+1&&
  el.querySelector('.guide-note').getBoundingClientRect().bottom<=innerHeight+1),true);
 await p.keyboard.press('Escape');await closed();
 assert.equal(await open.evaluate(el=>document.activeElement===el),true);
 assert.equal(await p.textContent('[data-cat] small'),'2 напитка');
 await p.click('[data-scope="1"]');
 assert.equal(await p.locator('[data-cat] .score,[data-cat] .medal').count(),0);
 await open.click();
 assert.equal(await guide.locator('[data-example-mode="mine"]').getAttribute('aria-pressed'),'true');
 assert.equal(await guide.locator('.calculation').textContent(),'Отрыв в 20 баллов');
 await guide.locator('[data-example-mode="all"]').click();
 await guide.locator('.dismiss').click();await closed();
 assert.equal(await p.getAttribute('[data-scope="1"]','aria-pressed'),'true');
 assert.equal(await p.locator('[data-cat] .score,[data-cat] .medal').count(),0);
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);
 await p.close();console.log('PASS',width,'all grades, both modes, guide layout, focus, isolated scores')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  for(const [width,height] of [[320,568],[390,844],[900,560]])await check(browser,width,height);
  const {page:p,errors}=await openPage(browser,375,[]);
  await p.click('#open-scoring');
  await p.click('[data-example-grade="D"]');
  assert.equal(await p.textContent('.example-total strong'),'Оба на 1‑м месте');
  await p.mouse.click(2,2);
  await p.locator('#score-guide').waitFor({state:'detached'});
  assert.equal(await p.locator('[data-cat]').count(),0);
  assert.equal(await p.evaluate(()=>window.writes),0);
  assert.deepEqual(errors,[]);
  console.log('PASS empty catalogue and backdrop dismissal')
 }finally{await browser.close()}
})().catch(err=>{console.error(err.message.slice(0,600),err.stack?.split('\n').slice(-5));process.exitCode=1});
