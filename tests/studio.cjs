// The actual U²-Net model runs against original test images. Supabase is mocked.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea}=require('./ratings.cjs');
const {fixture,heldCan}=require('./drink-fixture.cjs');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const studio=path.join(__dirname,'..','studio','v1');
const model=fs.readFileSync(path.join(studio,'u2netp.onnx'));
assert.equal(crypto.createHash('sha256').update(model).digest('hex'),'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8');

async function settled(p){
 await p.waitForFunction(()=>!document.querySelector('.upload').hasAttribute('aria-busy'),null,{timeout:45000});
 return await p.textContent('#photo-status')
}
async function verifyFrame(p){
 await p.waitForFunction(()=>document.querySelector('#preview .picture img')?.naturalWidth===900);
 const sample=await p.locator('#preview .picture img').evaluate(image=>{
  const c=document.createElement('canvas'),ctx=c.getContext('2d');
  c.width=c.height=900;ctx.drawImage(image,0,0);
  const rgba=ctx.getImageData(0,0,900,900).data;
  let left=0,right=0,x0=900,x1=0,y0=900,y1=0,margin=255;
  for(let y=0;y<900;y++)for(let x=0;x<900;x++){
   const j=4*(y*900+x),r=rgba[j],g=rgba[j+1],b=rgba[j+2];
   if(x<55||x>845||y<55||y>845)margin=Math.min(margin,r,g,b);
   if(x<450&&g-r>90&&b-r>90)left++;
   if(x>450&&b-r>100&&b-g>100)right++;
   if(r-b>75){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  }
  return {left,right,margin,x0,x1,y0,y1}
 });
 assert.ok(sample.left>900&&sample.right>900,JSON.stringify(sample));
 assert.ok(sample.margin>175,JSON.stringify(sample));
 assert.ok(Math.abs((sample.x0+sample.x1)/2-450)<20,JSON.stringify(sample));
 assert.ok(Math.abs((sample.x1-sample.x0)/(sample.y1-sample.y0)-278/610)<.045,JSON.stringify(sample));
 return p.getAttribute('#preview .picture img','src')
}
async function processCan(browser){
 const {page:p,tab,errors}=await openPage(browser,390,[tea]);
 await tab(2);
 const requests=[];
 const workerRequest=p.waitForRequest(r=>new URL(r.url()).pathname.endsWith('/processor.js'));
 p.on('request',req=>{if(/^https?:/.test(req.url()))requests.push([req.method(),new URL(req.url()).pathname])});
 const file=await fixture(p,{height:1250,width:900,offset:.60});
 await p.setInputFiles('#camera',file);
 await p.waitForSelector('.studio-scan');
 assert.equal(await p.isDisabled('#send'),true);
 assert.equal(await p.locator('nav').evaluate(el=>el.inert),true);
 assert.equal(await p.locator('.studio-scan').evaluate(el=>getComputedStyle(el,'::after').animationName),'studio-sweep');
 assert.match(await settled(p),/готово/);
 const src=await verifyFrame(p);
 assert.ok(new URL((await workerRequest).url()).searchParams.get('v'));
 assert.ok(!src.endsWith(file.buffer.toString('base64')));
 assert.equal(requests.filter(([,url])=>url.endsWith('onnx')).length,1);
 assert.ok(requests.every(([method,url])=>method==='GET'&&url.startsWith('/studio/v1/')));
 await p.selectOption('#cat','Вода');await p.fill('#name','Sun');
 await p.click('[data-grade=B]');await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.evaluate(()=>window.lastPhoto),src.split(',')[1]);
 assert.equal(await p.locator('.tile img').first().evaluate(el=>getComputedStyle(el).objectFit),'contain');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS camera, worker animation, attached photo, side markers, proportions, margins and local processing')
}
async function hand(browser){
 const {page:p,tab,errors}=await openPage(browser,390,[tea]);
 await tab(2);
 async function process(options){
  const input=await p.evaluate(heldCan,options);
  await p.setInputFiles('#file',{name:'can.png',buffer:Buffer.from(input.split(',')[1],'base64'),mimeType:'image/png'});
  return settled(p)
 }
 for(const mirror of [false,true]){
  assert.match(await process({mirror}),/готово/);
  const check=await p.locator('#preview .picture img').evaluate(async(image,mirror)=>{
   await image.decode();
   const c=document.createElement('canvas'),ctx=c.getContext('2d');
   c.width=c.height=900;ctx.drawImage(image,0,0);
   const rgba=ctx.getImageData(0,0,900,900).data;
   const tilt=Math.tan(.166)*(mirror?-1:1);
   const rails=[0,0];
   let hand=0;
   for(let y=245;y<647;y++){
    const cx=450+tilt*(y-450),seen=[0,0];
    for(let x=0;x<900;x++){
     const j=4*(y*900+x),r=rgba[j],g=rgba[j+1],b=rgba[j+2],dx=x-cx;
     // At this scale the outer edge is about 117 px from the centre.
     if(Math.abs(dx)>121&&r-b>30&&r-g>15)hand++;
     if(Math.abs(dx)>98&&Math.abs(dx)<118&&r-b>76&&g-b>45)seen[dx<0?0:1]=1
    }
    rails[0]+=seen[0];rails[1]+=seen[1]
   }
   return {rails,hand}
  },mirror);
  assert.ok(check.rails.every(rows=>rows>380),JSON.stringify(check));
  assert.ok(check.hand<10,JSON.stringify(check))
 }
 assert.match(await process({cover:true}),/Часть напитка закрыта/);
 assert.equal(await p.isDisabled('#send'),true);
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS tilted cans, both label edges, removal of attached fingers and occluded photo guard')
}
async function guard(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[tea]);
 await tab(2);
 const file=await fixture(p);
 await p.setInputFiles('#file',file);await p.waitForSelector('.studio-scan');
 assert.equal(await p.locator('.studio-scan').evaluate(el=>getComputedStyle(el,'::after').animationName),'none');
 await p.click('#photo-status button');
 assert.match(await settled(p),/отменена/);
 assert.equal(await p.locator('#preview img').count(),0);
 assert.equal(await p.isDisabled('#send'),true);
 await p.route('**/u2netp.onnx',r=>r.abort(),{times:1});
 await p.setInputFiles('#file',file);
 assert.match(await settled(p),/Не удалось запустить ИИ/);
 assert.equal(await p.isDisabled('#send'),true);
 assert.equal(await p.locator('#preview img').count(),0);
 await p.getByText('Повторить обработку').click();
 assert.match(await settled(p),/готово/);
 const last=await verifyFrame(p);
 for(const opts of [{clipped:true},{blank:true}]){
  await p.setInputFiles('#file',await fixture(p,opts));
  assert.match(await settled(p),/определить края|выделить напиток/);
  assert.equal(await p.getAttribute('#preview .picture img','src'),last);
  assert.equal(await p.isDisabled('#send'),true);
  await p.getByText('Оставить предыдущее фото').click();
  assert.equal(await p.isEnabled('#send'),true)
 }
 assert.equal(await p.evaluate(()=>window.writes),0);
 await p.setInputFiles('#file',file);await p.waitForSelector('.studio-scan');
 await p.evaluate(()=>window.authEvent('SIGNED_OUT'));
 await p.waitForSelector('#shell',{state:'detached'});
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS cancel, reduced motion, model failure and retry, clipped/empty photos, restore and logout')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await processCan(browser);await hand(browser);await guard(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err.message.slice(0,600),err.stack?.split('\n').slice(-4));process.exitCode=1});
