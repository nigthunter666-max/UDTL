// Synthetic owner, read-only. Verify real text fragments even inside a clipping ancestor.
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
  const button=p.locator('#published-covers');
  await button.waitFor();
  let initial;
  for(const scale of [100,200,100]){
   await p.evaluate(s=>document.documentElement.style.setProperty('font-size',s+'%','important'),scale);
   await button.evaluate(e=>e.scrollIntoView({block:'center'}));
   const targets=await p.locator('#mod-center .mod-foot button:visible').evaluateAll(items=>items.map(b=>{
    const box=b.getBoundingClientRect(),range=document.createRange();
    range.selectNodeContents(b);
    return {id:b.id,width:box.width,height:box.height,fits:b.scrollWidth<=b.clientWidth+1&&
     [...range.getClientRects()].every(r=>r.left>=box.left-1&&r.right<=box.right+1&&r.top>=box.top-1&&r.bottom<=box.bottom+1)}
   }));
   assert(targets.some(x=>x.id==='history-open')&&targets.some(x=>x.id==='published-covers'));
   for(const x of targets)assert(x.fits&&x.width>=44&&x.height>=44,JSON.stringify(x));
   if(initial&&scale===100)assert.deepEqual(targets,initial);
   initial??=targets;
   if(scale===200){
    await p.focus('#history-open');await p.keyboard.press('Tab');
    assert(await button.evaluate(b=>document.activeElement===b));
    for(const action of ['keyboard','tap']){
     if(action==='keyboard')await p.keyboard.press('Enter');else await button.tap();
     await p.locator('#published-list').waitFor({state:'attached'});
     await p.click('#published-back');await button.waitFor();
    }
   }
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
