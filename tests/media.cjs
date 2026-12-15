// Startup should remain interactive even if every image transfer stalls.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea}=require('./ratings.cjs');
async function photos(browser){
 const row={...tea,image:'1'.repeat(36)};
 const {page:p,errors}=await openPage(browser,390,[row]);
 await p.addInitScript(()=>{
  window.mockAccount='slow';
  window.released=new Promise(resolve=>window.releasePhotos=resolve);
  window.accesses=0;
  // Override after the page fixtures have installed their client.
  const source=document.createElement('canvas');
  const paint=w=>{
   source.width=w;source.height=240;
   const ctx=source.getContext('2d');ctx.fillStyle='#ffae47';ctx.fillRect(0,0,w,240);
   return atob(source.toDataURL('image/jpeg').split(',')[1])
  };
  const full=Uint8Array.from(paint(960),c=>c.charCodeAt(0));
  const thumb=paint(320);
  const preview=btoa(thumb.slice(0,2)+String.fromCharCode(255,254,0,73)+'UDTL59:'+'1'.repeat(64)+thumb.slice(2));
  window.photoUpload=async body=>{
   window.originalId=body.id;
   return {data:new Blob([full],{type:'application/octet-stream'})}
  };
  function wrap(sdk){
   const initial=sdk.createClient;
   sdk.createClient=()=>{
    const app=initial(),rpc=app.rpc;
    app.rpc=async(name,args)=>{
     if(args.op==='photo'){
      window.accesses++;
      window.startedWhileLoading=!!document.querySelector('#launch');
      await window.released;
      return {data:preview}
     }
     return rpc(name,args)
    };
    return app
   };
   return sdk
  }
  let sdk=window.supabase&&wrap(window.supabase);
  Object.defineProperty(window,'supabase',{get:()=>sdk,set:value=>sdk=wrap(value),configurable:true})
 });
 await p.reload();
 await p.waitForSelector('.score');
 await p.locator('#launch').waitFor({state:'detached'});
 assert.equal(await p.evaluate(()=>window.startedWhileLoading),true);
 await p.click('[data-cat]');await p.click('.tile');
 await p.evaluate(()=>window.releasePhotos());
 await p.waitForFunction(()=>document.querySelector('.picture img')?.naturalWidth===320);
 assert.equal(await p.evaluate(()=>window.accesses),1);
 await p.locator('.picture .zoom').first().click();
 await p.waitForFunction(()=>document.querySelector('dialog img')?.naturalWidth===960);
 assert.equal(await p.evaluate(()=>window.originalId),row.image);
 await p.keyboard.press('Escape');
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await p.click('[data-cat]');await p.waitForFunction(()=>document.querySelector('.tile img')?.naturalWidth===320);
 assert.equal(await p.evaluate(()=>window.accesses),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS warm during splash, bounded wait, no double fetch, JPEG preview, full image on demand, cache after reload')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await photos(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
