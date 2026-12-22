// Real staging profile with a deliberately late friend response. No external traffic.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
(async()=>{
 const server=await createStage();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const host='http://127.0.0.1:'+server.address().port;
 const wk=!!process.env.WEBKIT;
 const browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},deviceScaleFactor:2,
   serviceWorkers:'block',colorScheme:'dark',locale:'ru-RU',reducedMotion:'no-preference'});
  const errors=[];
  p.setDefaultTimeout(20000);
  p.on('pageerror',e=>errors.push(e.message));
  let held,blocked;
  await p.route('**/*',async r=>{
   const req=r.request(),url=new URL(req.url());
   if(url.origin!==host)return r.abort();
   if(held&&url.pathname==='/_stage/fn'){
    const {name,args}=req.postDataJSON();
    if(name==='community'&&args.op==='levels'){blocked=true;await held}
   }
   await r.continue()
  });
  const click=s=>p.locator(s).first().evaluate(b=>b.click());
  const visit=async demo=>{
   await p.goto(host+'/?demo='+demo+'&as=participant#profile');
   await p.locator('#launch').waitFor({state:'detached'});
   await p.waitForSelector('.p19-card')
  };
  await visit('individual');
  for(const leave of [false,true]){
   await p.waitForSelector('#friends-area [data-friend]');
   let release;blocked=false;
   const levelRequest=p.waitForRequest(req=>req.url()===host+'/_stage/fn'&&req.postDataJSON()?.args?.op==='levels');
   held=new Promise(resolve=>release=resolve);
   await click('#friends-area [data-friend]');
   await levelRequest;
   await p.waitForSelector('#peer .mine-row');
   const row=await p.locator('#peer .mine-row').first().elementHandle();
   assert(blocked&&!await p.locator('#peer [data-mini-level]').count(),'Expected a pending friend level');
   if(leave)await click('#friends-back');
   else await row.focus();
   held=null;release();
   if(leave){
    await p.waitForSelector('#friends-area [data-friend]');await p.waitForTimeout(300);
    assert.equal(await p.locator('#peer').count(),0)
   }else{
    await p.waitForSelector('#peer [data-mini-level]');
    assert(await row.evaluate(b=>b.isConnected&&b===document.activeElement),'Late response replaced the focused row');
    await click('#friends-back')
   }
  }
  await visit('passport');
  const cup='.p19-card button.cup-badge';
  await p.waitForSelector(cup);
  await p.locator(cup).evaluate(c=>localStorage.setItem('udtl-cup-view-v2:staging-participant:'+c.dataset.inspect,'seen'));
  await p.evaluate(()=>{
   window.widths=[];
   new MutationObserver(rs=>{
    for(const r of rs)if(r.target.matches('canvas')&&r.target.closest('.cup-art'))widths.push(r.target.width)
   }).observe(document,{subtree:true,attributes:true,attributeFilter:['width']})
  });
  await click(cup);
  await p.waitForFunction(()=>document.querySelector('.cup-art[data-playback=still] canvas')?.width>=640);
  const widths=await p.evaluate(()=>window.widths);
  const native=await p.locator('.cup-art canvas').evaluate(c=>Math.ceil(c.clientWidth*devicePixelRatio));
  assert(widths.length&&widths.every(n=>n>=native)&&widths.at(-1)>=640,JSON.stringify({widths,native}));
  // The actual WebGL backing store, including reversals and slow gestures,
  // must be as sharp as the still. CSS width alone would miss a downgrade.
  const canvas=p.locator('.cup-art canvas'),box=await canvas.boundingBox();
  const size=await canvas.evaluate(c=>[c.width,c.height]);
  const x=box.x+box.width*.3,y=box.y+box.height*.52;
  await p.mouse.move(x,y);await p.mouse.down();
  for(const delta of [30,70,-12]){
   await p.mouse.move(x+delta,y);
   const sample=await canvas.evaluate(async c=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return [c.width,c.height]
   });
   assert.deepEqual(sample,size,'3D resolution changed while dragging')
  }
  await p.mouse.up();
  assert.deepEqual(await canvas.evaluate(c=>[c.width,c.height]),size);
  console.log('PASS 3D resolution during drag and reversal',size);
  await click('.cup-dialog .dismiss');await p.locator('.cup-dialog').waitFor({state:'detached'});
  await click(cup);await p.waitForSelector('.cup-art[data-playback=still] canvas');
  await click('.cup-dialog .dismiss');await p.locator('.cup-dialog').waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('PASS late profile responses, retained focus, leave, first 3D and final size',widths)
 }finally{await browser.close();server.close()}
})().catch(err=>{console.error(err);process.exit(1)})
