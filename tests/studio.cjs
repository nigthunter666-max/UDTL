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
async function verifyFrame(p,width,height,offset){
 const sample=await p.locator('#preview .picture img').evaluate(async image=>{
  await image.decode();
  const c=document.createElement('canvas'),ctx=c.getContext('2d');
  const w=c.width=image.naturalWidth,h=c.height=image.naturalHeight;
  ctx.drawImage(image,0,0);
  const rgba=ctx.getImageData(0,0,w,h).data;
  let left=0,right=0,x0=w,x1=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const j=4*(y*w+x),r=rgba[j],g=rgba[j+1],b=rgba[j+2];
   if(g-r>90&&b-r>90){left++;x0=Math.min(x0,x)}
   if(b-r>100&&b-g>100){right++;x1=Math.max(x1,x)}
  }
  return {w,h,left,right,x0,x1}
 });
 assert.deepEqual([sample.w,sample.h],[width,height]);
 assert.ok(sample.left>900&&sample.right>900,JSON.stringify(sample));
 assert.ok(Math.abs((sample.x0+sample.x1)/2-width*offset)<5,JSON.stringify(sample));
 assert.ok(Math.abs(sample.x1-sample.x0-266*height/900)<6,JSON.stringify(sample));
 const src=await p.getAttribute('#preview .picture img','src');
 assert.ok(src.startsWith('data:image/jpeg;base64,')&&src.split(',')[1].length<=690000);
 return src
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
 const src=await verifyFrame(p,900,1250,.6);
 assert.ok(new URL((await workerRequest).url()).searchParams.get('v'));
 assert.ok(!src.endsWith(file.buffer.toString('base64')));
 assert.equal(requests.filter(([,url])=>url.endsWith('onnx')).length,1);
 assert.ok(requests.every(([method,url])=>method==='GET'&&url.startsWith('/studio/v1/')));
 await p.selectOption('#cat','Вода');await p.fill('#name','Sun');
 await p.click('[data-grade=B]');await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.evaluate(()=>window.lastPhoto),src.split(',')[1]);
 await p.waitForFunction(()=>document.querySelector('.tile img')?.style.backgroundImage);
 assert.equal(await p.locator('.tile img').first().evaluate(el=>getComputedStyle(el).objectFit),'contain');
 assert.match(await p.locator('.tile img').first().evaluate(el=>el.style.backgroundImage),/data:image\/png/);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS camera, worker animation, attached photo, side markers, original framing, JPEG budget and local processing')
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
   c.width=image.naturalWidth;c.height=image.naturalHeight;
   ctx.drawImage(image,0,0);
   const rgba=ctx.getImageData(0,0,c.width,c.height).data;
   const rails=[0,0],at=(x,y)=>4*(y*c.width+(mirror?959-x:x));
   for(let y=260;y<=765;y++){
    const cx=503+Math.tan(.166)*(y-510),seen=[0,0];
    for(let x=Math.round(cx)-163;x<=cx+163;x++){
     const j=at(x,y),r=rgba[j],g=rgba[j+1],b=rgba[j+2],dx=x-cx;
     if(Math.abs(dx)>146&&Math.abs(dx)<159&&r-b>76&&g-b>45)seen[dx<0?0:1]=1
    }
    rails[0]+=seen[0];rails[1]+=seen[1]
   }
   // The original room and hand are still there. The table-to-wall
   // transition at y=145 should now be much softer than the label.
   const red=y=>rgba[at(84,y)];
   return {rails,width:c.width,height:c.height,contrast:red(250)-red(35),
    jump:Math.abs(red(147)-red(142)),warmth:rgba[at(110,903)]-rgba[at(110,903)+2]}
  },mirror);
  assert.deepEqual([check.width,check.height],[960,1280]);
  assert.ok(check.rails.every(rows=>rows>480),JSON.stringify(check));
  assert.ok(check.contrast>35&&check.jump<18&&check.warmth>32,JSON.stringify(check))
 }
 assert.match(await process({cover:true}),/готово/);
 assert.equal(await p.isDisabled('#send'),false);
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS tilted cans, both label edges, softened room, hands and partial occlusion')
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
 await verifyFrame(p,1200,900,.49);
 for(const opts of [{clipped:true},{blank:true}]){
  await p.setInputFiles('#file',await fixture(p,opts));
  assert.match(await settled(p),/готово/);
  assert.equal(await p.isDisabled('#send'),false);
  await p.waitForFunction(()=>document.querySelector('#preview .picture img')?.naturalWidth===1200)
 }
 const last=await p.getAttribute('#preview .picture img','src');
 await p.setInputFiles('#file',{name:'bad.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')});
 assert.match(await settled(p),/Не удалось открыть/);
 assert.equal(await p.getAttribute('#preview .picture img','src'),last);
 assert.equal(await p.isDisabled('#send'),true);
 await p.getByText('Оставить предыдущее фото').click();
 assert.equal(await p.isEnabled('#send'),true);
 assert.equal(await p.evaluate(()=>window.writes),0);
 await p.setInputFiles('#file',file);await p.waitForSelector('.studio-scan');
 await p.evaluate(()=>window.authEvent('SIGNED_OUT'));
 await p.waitForSelector('#shell',{state:'detached'});
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS cancel, reduced motion, model failure and retry, partial and low-confidence photos, invalid files, restore and logout')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await processCan(browser);await hand(browser);await guard(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err.message.slice(0,600),err.stack?.split('\n').slice(-4));process.exitCode=1});
