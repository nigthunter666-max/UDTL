// Run with Node and Playwright installed: node tests/mobile.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {openPage,tea,other}=require('./ratings.cjs');
const photo=path.join(__dirname,'..','icon-512.png');
const damaged={name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')};
async function drafts(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[tea,other]);
 const {register,scan,resume}=require('./scan.cjs');
 await register(p,{'4006381333931':{cat:'Кофе',name:'Латте',off:'4006381333931'},
  '96385074':{cat:'Соки',name:'Яблочный сок',off:'96385074'}});
 await tab(2);await p.click('.scan-start button');await scan(p);
 await p.fill('#body','Черновик 1');await p.click('[data-grade=B]');
 await require('./scan.cjs').taste(p);
 const src=await p.getAttribute('.product-card img','src');
 await p.click('#rescan');await p.setInputFiles('#scan-photo',damaged);
 await p.getByText(/Не удалось прочитать код/).waitFor();
 await p.setInputFiles('#scan-photo',path.join(__dirname,'fixtures/ean8.png'));
 await p.getByText('Яблочный сок',{exact:true}).waitFor();
 assert.equal(await p.inputValue('#body'),'');
 await p.fill('#body','Черновик 2');
 await tab(1);await tab(2);await p.click('.drafts summary');
 await p.getByText('Латте · Кофе').click();await p.waitForSelector('.product-card');
 assert.equal(await p.evaluate(()=>document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth),true);
 assert.equal(await p.inputValue('#body'),'Черновик 1');
 assert.equal(await p.textContent('.product-cat'),'Кофе');
 assert.equal(await p.getAttribute('.product-card img','src'),src);
 assert.equal(await p.getAttribute('[data-grade=B]','aria-pressed'),'true');
 await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.textContent('.tile small'),'60');
 await tab(2);await resume(p);
 assert.equal(await p.inputValue('#body'),'Черновик 2');
 assert.equal(await p.locator('.taste-fields input:checked').count(),0);
 p.once('dialog',d=>d.accept());await p.click('.draft-tools summary');await p.click('#clear-form');
 assert.equal(await p.locator('.drafts').count(),0);
 await tab(3);await p.click('#settings');
 await p.fill('#name','Варя');await p.setInputFiles('#camera',photo);
 await p.waitForFunction(()=>document.querySelector('#preview img')?.naturalWidth===320);
 await tab(1);await tab(3);await p.click('#settings');
 assert.equal(await p.inputValue('#name'),'Варя');
 assert.equal(await p.locator('#preview img').count(),1);
 await p.click('#send');await p.waitForSelector('#settings');await p.click('#settings');
 assert.equal(await p.locator('.drafts').count(),0);
 await tab(0);await p.click('[data-cat="Чай"]');await p.click('.tile');
 const chat=async()=>{await p.click('.chat');await p.waitForSelector('.comment')};
 await chat();await p.fill('.thread textarea','Тест черновика');
 await tab(0);await p.click('[data-cat="Чай"]');await p.click('.tile');await chat();
 assert.equal(await p.inputValue('.thread textarea'),'Тест черновика');
 await p.click('.thread form button');
 await p.waitForFunction(()=>document.querySelector('.thread textarea').value==='');
 await tab(0);await p.click('[data-cat="Чай"]');await p.click('.tile');await chat();
 assert.equal(await p.inputValue('.thread textarea'),'');
 await p.fill('.thread textarea','Не хранить после выхода');
 await p.evaluate(()=>window.authEvent('SIGNED_OUT'));
 assert.equal(await p.locator('#shell').count(),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS review, comment and profile drafts, picture replacement, discard and save');
}
async function photos(browser){
 const rows=Array.from({length:36},(_,i)=>({...tea,name:'Напиток '+(100+i),image:String(i+1).padStart(36,'0')}));
 const {page:p,tab,errors}=await openPage(browser,1200,rows);
 await p.setViewportSize({width:1200,height:1800});
 await p.click('[data-cat]');
 // Preloading fills the cache before offscreen tiles enter the observation range.
 await p.waitForFunction(()=>window.photoCalls.length===36&&window.inFlight===0);
 await p.locator('.tile').last().scrollIntoViewIfNeeded();
 await p.waitForFunction(()=>document.querySelectorAll('.tile img[src]').length===36);
 assert.equal(await p.evaluate(()=>new Set(window.photoCalls).size),36);
 const peak=await p.evaluate(()=>window.peak);
 assert(peak>1&&peak<=4);
 await p.evaluate(()=>window.failPhoto=true);
 await p.locator('.tile').first().click();
 await p.waitForFunction(()=>document.querySelector('img.big')?.naturalWidth>0);
 assert.equal(await p.evaluate(()=>window.photoCalls.length),36);
 await p.reload();await p.waitForSelector('[data-overview]');await p.locator('#launch').waitFor({state:'detached'});
 assert.deepEqual(await p.evaluate(()=>window.photoCalls),[]);
 await p.addInitScript(()=>{window.mockAccount='other-account';window.failPhoto=true});
 await p.reload();await p.waitForSelector('[data-overview]');await p.locator('#launch').waitFor({state:'detached'});
 await p.click('[data-cat]');await p.locator('.tile').first().click();
 await p.waitForSelector('.photo-retry');
 await p.evaluate(()=>window.failPhoto=false);
 await p.click('.photo-retry');
 await p.waitForFunction(()=>document.querySelector('img.big')?.naturalWidth>0);
 assert.equal(await p.locator('.photo-retry').count(),0);
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await p.click('[data-cat]');await p.locator('.tile').nth(1).click();
 await p.waitForSelector('.photo-retry');
 await p.evaluate(()=>{window.failPhoto=false;dispatchEvent(new Event('online'))});
 await p.waitForFunction(()=>document.querySelector('img.big')?.naturalWidth>0);
 assert.equal(await p.locator('.photo-retry').count(),0);
 await tab(3);await p.click('[data-library=history]');await p.waitForSelector('[data-item]');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS bounded preload, cross-launch cache, account isolation, manual and automatic recovery');
}
async function gestures(browser,width){
 const {page:p,errors}=await openPage(browser,width,[tea,other]);
 const session=await p.context().newCDPSession(p);
 const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:x===undefined?[]:[{x,y,id:0}]});
 const active=()=>p.getAttribute('nav [aria-current=page]','data-tab');
 async function swipe(x,y,x1,y1,cancel=false){
  await touch('Start',x,y);
  for(let i=1;i<=5;i++)await touch('Move',x+(x1-x)*i/5,y+(y1-y)*i/5);
  await touch(cancel?'Cancel':'End');
  await p.waitForFunction(()=>!document.querySelector('main').style.transform);
 }
 await swipe(250,300,65,295,true);assert.equal(await active(),'0');
 await swipe(110,355,190,210);assert.equal(await active(),'0');
 await swipe(250,310,55,305);assert.equal(await active(),'1');
 const bar=await p.locator('nav').boundingBox();
 const y=bar.y+bar.height/2;
 await swipe(bar.x+bar.width*.6,y,bar.x+bar.width*.6,y+22);
 assert.equal(await active(),'1');
 await swipe(bar.x+bar.width*.35,y,bar.x+bar.width*.62,y);
 assert.equal(await active(),'2');
 await p.click('.scan-start button');await require('./scan.cjs').scan(p,tea);
 await p.locator('#scale').scrollIntoViewIfNeeded();
 await p.evaluate(()=>Promise.all(document.querySelector('main').getAnimations().map(a=>a.finished.catch(()=>{}))));
 const r=await p.locator('#scale').boundingBox();
 await swipe(r.x+15,r.y+28,r.x+r.width-15,r.y+28);
 assert.equal(await active(),'2');
 assert.equal(await p.getAttribute('[data-grade=S]','aria-pressed'),'true');
 await swipe(r.x+r.width-15,r.y+28,r.x+15,r.y+28,true);
 assert.equal(await p.getAttribute('[data-grade=S]','aria-pressed'),'true');
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.setViewportSize({width:760,height:width});
 await p.waitForFunction(()=>{
  const mid=s=>{const r=document.querySelector(s).getBoundingClientRect();return r.x+r.width/2};
  return Math.abs(mid('#scale>i')-mid('[data-grade=S]'))<1&&Math.abs(mid('nav>i')-mid('nav [data-tab="2"]'))<1;
 });
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'touch, cancellation, scroll, dock, grade and rotation');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  await drafts(browser);await photos(browser);
  await gestures(browser,320);await gestures(browser,390);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
