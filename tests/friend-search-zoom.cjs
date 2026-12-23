// Synthetic ID lookup. Never send a friend request.
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
async function check(engine,width,theme,b,host){
 const p=await b.newPage({viewport:{width,height:780},colorScheme:theme,
  isMobile:true,hasTouch:true,locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'});
 const errors=[];
 try{
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/,r=>new URL(r.request().url()).origin===host?r.continue():(errors.push('external'),r.abort()));
  await p.goto(host+'/?demo=home&as=owner');await p.locator('#launch').waitFor({state:'detached'});
  await p.click('nav [data-tab="3"]');
  await p.click('[data-stat=friends]');await p.click('#find-friends');
  const field=p.locator('#people-query'),button=p.locator('.id-search form button');
  await field.fill('999999999');
  let initial;
  for(const scale of [100,200,100]){
   await p.evaluate(s=>document.documentElement.style.setProperty('font-size',s+'%','important'),scale);
   await field.evaluate(e=>e.scrollIntoView({block:'center'}));
   const pair=await p.locator('.id-search form .line').evaluate(row=>[...row.children].map(el=>{
    const {x,y,width,height,right}=el.getBoundingClientRect();
    return {x,y,width,height,right,overflow:el.scrollWidth-el.clientWidth,font:parseFloat(getComputedStyle(el).fontSize)}
   }));
   assert.equal(pair.length,2);
   for(const r of pair)assert(r.x>=0&&r.right<=width+1&&r.height>=44&&r.width>=44&&r.overflow<=1,JSON.stringify(r));
   if(scale===100){
    assert(Math.abs(pair[0].y-pair[1].y)<5);
    if(initial)assert.deepEqual(pair,initial);
    initial=pair;
   }else{
    assert(pair[1].y>=pair[0].y+pair[0].height);
    assert(pair[0].font>=initial[0].font*2);
    await field.focus();await p.keyboard.press('Tab');
    assert(await button.evaluate(el=>document.activeElement===el));
    for(const action of ['keyboard','click','tap']){
     if(action==='keyboard')await p.keyboard.press('Enter');else await button[action]();
     await p.waitForFunction(()=>{const r=document.querySelector('#people-results');return r.innerText&&r.innerText!=='Ищем…'});
     assert.equal(await field.getAttribute('aria-invalid'),null);
     assert.equal(await field.inputValue(),'999999999');
     await field.fill('');await field.fill('999999999');
    }
   }
   console.log(engine,width,theme,scale,JSON.stringify(pair))
  }
  assert.deepEqual(errors,[]);console.log(engine,width,theme,'PASS')
 }finally{await p.close()}
}
(async()=>{
 const s=await require('../tools/staging.cjs').createStage();await new Promise(r=>s.listen(0,'127.0.0.1',r));
 try{
  for(const engine of ['chromium','webkit']){
   const b=await(engine==='chromium'?chromium.launch({executablePath:process.env.CHROMIUM_PATH}):webkit.launch({executablePath:process.env.WEBKIT_PATH}));
   try{for(const width of [320,390])for(const theme of ['dark','light'])
    await check(engine,width,theme,b,'http://127.0.0.1:'+s.address().port)
   }finally{await b.close()}
  }
 }finally{s.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
