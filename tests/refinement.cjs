// Run against the in-memory fixture only. WebKit on Linux can lack WebGL.
const {webkit,chromium}=require('playwright');
const assert=require('node:assert/strict');
const {createStage}=require('../tools/staging.cjs');
const {appendFileSync}=require('node:fs');
async function run(){
 const server=await createStage();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const host='http://127.0.0.1:'+server.address().port;
 const engine=process.env.COMPARE_CHROMIUM?chromium:webkit;
 let browser;
 try{
  browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']}:{});
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ru-RU',
   colorScheme:'dark',reducedMotion:'no-preference',serviceWorkers:'block'});
  p.setDefaultTimeout(20000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  let saves=0,block=true;
  await p.route('**/*',async r=>{
   const req=r.request(),url=new URL(req.url());
   if(url.origin!==host)return r.abort();
   if(url.pathname==='/_stage/rpc'&&req.postDataJSON().args?.op==='save'){
    saves++;
    if(block)return r.abort('failed')
   }
   return r.continue()
  });
  const start=async s=>{await p.goto(host+'/?demo='+s);await p.locator('#launch').waitFor({state:'detached'})};
  const tap=sel=>p.locator(sel).first().tap();
  const measure=(selector,ready)=>p.evaluate(async([selector,ready])=>{
   const button=document.querySelector(selector);
   const frame=()=>new Promise(r=>requestAnimationFrame(r));
   const t=performance.now();button.click();
   while(!document.querySelector(ready)){
    if(performance.now()-t>15000)throw Error('Missing '+ready);
    await frame()
   }
   await frame();await frame();
   return Math.round(performance.now()-t)
  },[selector,ready]);
  await start('passport&as=participant');
  await tap('nav [data-tab="1"]');await tap('main [data-cat]');
  const cards=[];
  for(let n=0;n<3;n++){
   await p.waitForSelector('.tile');
   cards.push(await measure('.tile','.rate-action #edit'));
   assert(await p.locator('#edit').evaluate(el=>el.getBoundingClientRect().bottom<document.querySelector('nav').getBoundingClientRect().top));
   await tap('#to-board')
  }
  const median=cards.sort((a,b)=>a-b)[1];
  assert(median<1500,'Card response '+JSON.stringify(cards));
  await tap('nav [data-tab="3"]');
  await p.waitForSelector('.p19-card button.cup-badge');
  // The dated fixture can earn a different daily bonus across midnight.
  // Read the advertised level before opening, then verify both rendered poses.
  const level=Number(await p.getAttribute('.p19-card button.cup-badge','data-inspect'));
  assert(Number.isInteger(level)&&level>1&&level<=20);
  assert.equal(await p.innerText('.p19-card [data-mini-level]'),'Ур. '+level);
  const gl=await p.evaluate(level=>{
   localStorage.setItem('udtl-cup-view-v2:staging-participant:'+level,'seen');
   const ctx=document.createElement('canvas').getContext('webgl2');
   ctx?.getExtension('WEBGL_lose_context')?.loseContext();
   return !!ctx
  },level);
  const cups=[];
  for(let n=0;n<2;n++){
   cups.push(await measure('.p19-card button.cup-badge',gl?'.cup-art[data-playback] canvas':'.cup-art .level-cup img'));
   assert.equal(await p.getAttribute('.cup-art','data-level'),String(level));
   if(gl){
    await p.waitForFunction(()=>document.querySelector('.cup-art canvas')?.width>=640);
    if(n===1){
     await tap('.cup-view button:first-child');
     await p.waitForSelector('.cup-art[data-level="'+(level-1)+'"]');
     await p.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));window.dispatchEvent(new Event('pageshow'))});
     await p.waitForSelector('.cup-art[data-level="'+(level-1)+'"][data-playback="still"] canvas')
    }
   }
   await tap('.cup-dialog .dismiss');await p.locator('.cup-dialog').waitFor({state:'detached'})
  }
  const line=engine.name()+' · card median '+median+' ms · '+(gl?'3D':'2D fallback')+' first / repeat '+cups.join(' / ')+' ms';
  console.log(line);
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,line+'\n');
  assert(cups[0]<9500&&cups[1]<3500,line);
  await p.emulateMedia({reducedMotion:'reduce',colorScheme:'light'});
  await p.setViewportSize({width:320,height:640});
  await tap('nav [data-tab="2"]');await tap('#browse-drinks');
  await p.waitForFunction(()=>document.activeElement?.matches('#drink-search input[type=search]'));
  await p.fill('#drink-search input','адреналин');
  await p.waitForSelector('#drink-search [data-code]');
  await tap('#drink-search .dismiss');
  // Change an existing score, i.e. no image or queued upload involved.
  await tap('nav [data-tab="1"]');await tap('main [data-cat]');await tap('.tile');await tap('#edit');
  await tap('[data-grade=B]');await p.fill('#body','Черновик 1110');
  await tap('#send');await p.waitForSelector('#send:not([aria-busy])');
  await p.evaluate(()=>{for(let i=0;i<5;i++)window.dispatchEvent(new Event('online'))});
  await p.waitForTimeout(700);
  assert.equal(await p.inputValue('#body'),'Черновик 1110');
  assert.equal(saves,1,'A reconnect must not replay a normal review');
  block=false;await tap('#send');
  await p.waitForSelector('.drink-info,.tile');
  assert.equal(saves,2);
  assert.deepEqual(errors,[]);
  console.log('PASS profile, focus, submission failure, reconnect burst, retained text and manual retry')
 }finally{await browser?.close();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
