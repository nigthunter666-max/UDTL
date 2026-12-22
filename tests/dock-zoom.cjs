'use strict';
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');

async function run(){
 const server=await createStage();
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const host='http://127.0.0.1:'+server.address().port;
 const small=process.env.NARROW==='1';
 let browser;
 try{
  browser=await (small?webkit:chromium).launch(small?{}:{executablePath:process.env.CHROMIUM_PATH});
  const p=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true,locale:'ru-RU',
   colorScheme:small?'light':'dark',serviceWorkers:'block'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/,r=>new URL(r.request().url()).origin===host?r.continue():(errors.push('external'),r.abort()));
  await p.goto(host+'/?demo=passport&as=participant#profile');
  await p.locator('#launch').waitFor({state:'detached'});
  const fit=async()=>assert.deepEqual(await p.locator('nav button,.level-card button.cup-badge').evaluateAll(nodes=>
   nodes.filter(b=>b.clientWidth<44||b.clientHeight<44||b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1)
    .map(b=>[b.innerText,b.scrollWidth,b.clientWidth,b.scrollHeight,b.clientHeight])),[]);
  for(const width of [320,390]){
   await p.setViewportSize({width,height:width===320?640:844});
   await p.emulateMedia({reducedMotion:width===320?'reduce':'no-preference'});
   await p.waitForSelector('#shell:not(.dock-grid) nav');
   for(const rule of ['html{font-size:200%!important}','nav button,nav button span{font-size:clamp(1.5rem,6.7vw,1.75rem)!important}']){
    const style=await p.addStyleTag({content:rule});
    assert(await p.evaluate(async()=>{
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
     return !!document.querySelector('#shell.dock-grid nav')
    }),'dock must reflow by the next paint');
    await fit();
    for(const id of [0,1,2,3]){
     const button=p.locator('nav button[data-tab="'+id+'"]');
     await button.tap();
     await p.waitForSelector('nav [data-tab="'+id+'"][aria-current=page]');
     if(id===1){
      await p.waitForSelector('#query');
      assert(await p.locator('#query').evaluate(el=>{
       const c=getComputedStyle(el),ctx=document.createElement('canvas').getContext('2d');
       ctx.font=c.fontSize+' '+c.fontFamily;
       return !!el.placeholder&&ctx.measureText(el.placeholder).width+parseFloat(c.paddingLeft)+parseFloat(c.paddingRight)+24<=el.clientWidth
      }),'search hint fits at 200%')
     }
     await p.waitForFunction(()=>{
      const center=el=>{const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]};
      const a=center(document.querySelector('nav > i')),b=center(document.querySelector('nav [aria-current=page]'));
      return Math.abs(a[0]-b[0])<2&&Math.abs(a[1]-b[1])<2
     })
    }
    await p.tap('[data-pane=awards]');
    const caption=p.locator('.p19-caption:has([data-rack])');
    const doubled=await p.addStyleTag({content:'.p19-caption h2{font-size:44px!important}.p19-caption button{font-size:28px!important}'});
    assert(await caption.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1),'award caption fits at 200%');
    await doubled.evaluate(el=>el.remove());
    await p.tap('.level-link');
    await p.waitForSelector('.level-card button.cup-badge');await fit();
    await p.tap('.level-card button.cup-badge');await p.waitForSelector('.cup-dialog');
    await p.tap('.cup-dialog .dismiss');await p.tap('#achievements-back');
    await style.evaluate(el=>el.remove());
    await p.waitForSelector('#shell:not(.dock-grid) nav');await fit()
   }
   console.log('PASS',small?'WebKit':'Chromium',width,'200% root and label zoom, four taps, marker, 3D and restore')
  }
  assert.deepEqual(errors,[])
 }finally{await browser?.close();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
