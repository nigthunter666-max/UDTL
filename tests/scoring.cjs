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
async function check(browser,width,height){
 const {page:p,errors}=await openPage(browser,width,rows);
 await p.setViewportSize({width,height});
 const open=p.getByRole('button',{name:'Как считаются баллы?'}),guide=p.locator('#score-guide');
 const closed=()=>guide.waitFor({state:'detached'});
 assert.equal(await p.textContent('.winner .score'),'75');
 await open.click();
 assert.equal(await guide.getAttribute('aria-labelledby'),'guide-title');
 assert.equal(await guide.locator('.example-ring b').textContent(),'75');
 assert.deepEqual(await guide.locator('[data-example-grade] small').allTextContents(),['100','80','60','40','20','0']);
 await guide.locator('[data-example-grade="F"]').click();
 if(width!==390)assert.equal(await guide.evaluate(el=>el.getAnimations({subtree:true}).length),0);
 for(const mode of ['mine','all']){
  await guide.locator('[data-example-mode="'+mode+'"]').click();
  assert.equal(await guide.locator('[data-example-grade="F"]').getAttribute('aria-pressed'),'true');
  const rule=await guide.locator('.category-rule').textContent();
  if(mode==='mine'){
   assert.match(rule,/твои баллы/);
   assert.doesNotMatch(rule,/3 оценки/);
  }else{
   assert.match(rule,/3 оценки на 2 лимонада/);
   assert.match(rule,/один раз/);
  }
  // Exercise rapid changes too. Read the actual text before any motion finishes.
  const values=await guide.evaluate(el=>[...el.querySelectorAll('[data-example-grade]')].map(button=>{
   button.click();
   return [
    el.querySelector('.example-math').textContent,
    ...[...el.querySelectorAll('.guide-drink small,.flavour-points')].map(n=>n.textContent),
    el.querySelector('.calculation').textContent,
    el.querySelector('.example-ring b').textContent,
    el.querySelector('.example-ring circle+circle').getAttribute('stroke-dashoffset'),
    el.querySelectorAll('[data-example-grade][aria-pressed=true]').length
   ]
  }));
  for(const [i,grade] of [...'SABCDF'].entries()){
   const mine=mode==='mine',own=100-20*i,drink=mine?own:(own+100)/2,total=(drink+60)/2;
   assert.deepEqual(values[i],[
    (mine?grade:'('+own+' + 100) ÷ 2')+' = '+drink,
    mine?grade:grade+'S',String(drink),'B','60',
    '('+drink+' + 60) ÷ 2',String(total),String(100-total),1
   ])
  }
 }
 await guide.locator('.guide-note').scrollIntoViewIfNeeded();
 assert.equal(await guide.evaluate(el=>[el,el.querySelector('.guide-body'),...el.querySelectorAll('.guide-step')]
  .every(x=>x.scrollWidth<=x.clientWidth+1)&&el.getBoundingClientRect().bottom<=innerHeight+1&&
  el.querySelector('.guide-note').getBoundingClientRect().bottom<=innerHeight+1),true);
 await p.keyboard.press('Escape');await closed();
 assert.equal(await open.evaluate(el=>document.activeElement===el),true);
 assert.equal(await p.textContent('.winner .score'),'75');
 await p.click('[data-scope="1"]');
 assert.equal(await p.textContent('.winner .score'),'70');
 await open.click();
 assert.equal(await guide.locator('[data-example-mode="mine"]').getAttribute('aria-pressed'),'true');
 assert.equal(await guide.locator('.example-ring b').textContent(),'70');
 await guide.locator('[data-example-mode="all"]').click();
 await guide.locator('.dismiss').click();await closed();
 assert.equal(await p.getAttribute('[data-scope="1"]','aria-pressed'),'true');
 assert.equal(await p.textContent('.winner .score'),'70');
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
  assert.equal(await p.textContent('.example-ring b'),'60');
  await p.mouse.click(2,2);
  await p.locator('#score-guide').waitFor({state:'detached'});
  assert.equal(await p.locator('.winner,.standing').count(),0);
  assert.equal(await p.evaluate(()=>window.writes),0);
  assert.deepEqual(errors,[]);
  console.log('PASS empty catalogue and backdrop dismissal')
 }finally{await browser.close()}
})().catch(err=>{console.error(err.message.slice(0,600),err.stack?.split('\n').slice(-5));process.exitCode=1});
