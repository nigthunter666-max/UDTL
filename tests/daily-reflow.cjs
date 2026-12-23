const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
async function check(engine,width,theme,b,host){
 const p=await b.newPage({viewport:{width,height:width===320?640:844},colorScheme:theme,
  isMobile:true,hasTouch:true,locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'});
 const errors=[];
 try{
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/,r=>new URL(r.request().url()).origin===host?r.continue():(errors.push('external'),r.abort()));
  await p.goto(host+'/?demo=activity');await p.locator('#launch').waitFor({state:'detached'});
  await p.tap('.h11-daily');await p.locator('.moment97').waitFor({state:'detached'});
  const group=p.locator('.scope.daily-tabs'),buttons=group.locator('button');
  await group.waitFor();assert.deepEqual(await buttons.allTextContents(),['Календарь','Рейтинг XP','Итоги']);
  for(const pct of [100,200]){
   if(pct===200)await p.addStyleTag({content:'html{font-size:200%!important}'});
   const result=await group.evaluate(async g=>{
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const a=g.getBoundingClientRect(),inside=(x,y)=>x.left>=y.left-1&&x.right<=y.right+1&&x.top>=y.top-1&&x.bottom<=y.bottom+1;
    const info=[...g.children].map(b=>{
     const r=b.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(b);
     return {line:Math.round(r.top-a.top),outside:Math.round(r.right-a.right),font:getComputedStyle(b).fontSize,
      ok:r.width>=44&&r.height>=44&&inside(r,a)&&r.left>=0&&r.right<=innerWidth&&
       [...range.getClientRects()].every(t=>inside(t,r))}
    });
    const dock=[...document.querySelectorAll('nav button')];
    return {info,dock:dock.length>0&&dock.every(b=>b.clientWidth>=44&&b.clientHeight>=44&&b.scrollWidth<=b.clientWidth+1)}
   });
   const key=[engine,width,theme,pct].join('-');console.log(key,JSON.stringify(result));
   if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+key+'.png'});
   assert(result.info.every(x=>x.ok)&&result.dock,key);
   if(pct===100)assert.equal(new Set(result.info.map(x=>x.line)).size,1);
   for(const i of [1,2,0]){
    await buttons.nth(i).tap();
    assert.equal(await buttons.nth(i).getAttribute('aria-pressed'),'true');
    assert.equal(await group.locator('[aria-pressed=true]').count(),1);
   }
  }
  assert.deepEqual(errors,[])
 }finally{await p.close()}
}
(async()=>{
 const s=await require('../tools/staging.cjs').createStage();await new Promise(r=>s.listen(0,'127.0.0.1',r));
 try{
  for(const engine of ['chromium','webkit']){
   const b=await(engine==='chromium'?chromium.launch({executablePath:process.env.CHROMIUM_PATH}):webkit.launch());
   try{for(const width of [320,390])for(const theme of ['dark','light'])
    await check(engine,width,theme,b,'http://127.0.0.1:'+s.address().port)
   }finally{await b.close()}
  }
 }finally{s.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
