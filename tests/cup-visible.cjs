// A DOM canvas and native resolution do not prove it was composited.
// Run with node tests/cup-visible.cjs and the repository Playwright WebKit.
const {webkit}=require('playwright'), assert=require('node:assert/strict');
const {createStage}=require('../tools/staging.cjs');
async function check(browser,host,colorScheme){
 const viewport={width:390,height:844};
 const p=await browser.newPage({viewport,screen:viewport,colorScheme,isMobile:true,hasTouch:true,
  deviceScaleFactor:3,reducedMotion:'reduce',locale:'ru-RU',serviceWorkers:'block'});
 const errors=[];
 try{
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/,r=>new URL(r.request().url()).origin===host?r.continue():(errors.push('external'),r.abort()));
  await p.goto(host+'/?demo=passport&as=participant#profile');
  await p.locator('#launch').waitFor({state:'detached'});
  await p.tap('.p19-card button.cup-badge');
  const canvas=p.locator('.cup-art[data-level="13"][data-playback=still] canvas');
  await canvas.waitFor({timeout:65000});
  await canvas.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
  assert.equal(await canvas.evaluate(c=>c.width),978);
  const clip=await canvas.boundingBox();
  const capture=async()=>(await p.screenshot({clip})).toString('base64');
  const visible=await capture();
  await canvas.evaluate(c=>c.style.visibility='hidden');
  const hidden=await capture();
  await canvas.evaluate(c=>c.style.visibility='');
  const result=await p.evaluate(async pair=>{
   const images=await Promise.all(pair.map(async s=>{
    const img=new Image();img.src='data:image/png;base64,'+s;await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
    return ctx.getImageData(0,0,c.width,c.height)
   }));
   const [{data:a,width:w,height:h},{data:b}]=images;
   let count=0,diff=0,edges=0,rows=0;
   for(let y=Math.ceil(.2*h);y<.85*h;y++){
    let edge=false;rows++;
    for(let x=Math.ceil(.25*w);x<.75*w;x++){
     const i=4*(y*w+x);count++;
     if([0,1,2].some(k=>Math.abs(a[i+k]-b[i+k])>10))diff++;
     if([0,1,2].some(k=>Math.abs(a[i+k]-a[i+k-16])>35))edge=true
    }
    if(edge)edges++
   }
   return {visible:diff/count,contour:edges/rows}
  },[visible,hidden]);
  console.log(colorScheme,result);
  assert(result.visible>.2&&result.contour>.32,'missing central cup or edges');
  assert.deepEqual(errors,[])
 }finally{await p.close()}
}
(async()=>{
 const s=await createStage();await new Promise(r=>s.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await webkit.launch();
  for(const theme of ['light','dark'])await check(browser,'http://127.0.0.1:'+s.address().port,theme)
 }finally{await browser?.close();s.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
