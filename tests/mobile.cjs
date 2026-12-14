// Run with Node and Playwright installed: node tests/mobile.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {openPage,tea,other}=require('./ratings.cjs');
const photo=path.join(__dirname,'..','icon-512.png');
const damaged={name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')};
async function drafts(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[tea,other]);
 await tab(2);
 await p.selectOption('#cat','Кофе');
 await p.fill('#name','Латте');
 await p.fill('#body','Черновик 1');
 await p.click('[data-grade=B]');
 await p.setInputFiles('#file',photo);
 await p.waitForSelector('#photo-status.complete',{timeout:40000});
 await p.waitForFunction(()=>document.querySelector('#preview .picture img')?.naturalWidth===512);
 const src=await p.getAttribute('#preview img','src');
 assert.match(src,/^data:image\/jpeg;base64,/);
 await p.setInputFiles('#file',damaged);
 await p.waitForSelector('#photo-status button');
 assert.equal(await p.isDisabled('#send'),true);
 await p.click('#photo-status button');
 assert.equal(await p.isEnabled('#send'),true);
 await tab(1);await p.click('#open-categories');
 await p.fill('#category-picker input','кофе');await p.click('[data-add="Кофе"]');
 assert.equal(await p.inputValue('#name'),'Латте');
 await tab(1);
 await p.click('#open-categories');
 await p.fill('#category-picker input','соки');await p.click('[data-add="Соки"]');
 assert.equal(await p.inputValue('#body'),'');
 await p.fill('#name','Яблочный сок');
 await p.fill('#body','Черновик 2');
 await p.click('.drafts summary');
 await p.getByText('Латте · Кофе').click();
 await p.click('.drafts summary');
 assert.equal(await p.evaluate(()=>document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth),true);
 if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/udtl262-form.png'});
 await p.click('.drafts summary');
 assert.equal(await p.inputValue('#body'),'Черновик 1');
 assert.equal(await p.inputValue('#cat'),'Кофе');
 assert.equal(await p.getAttribute('#preview img','src'),src);
 assert.equal(await p.getAttribute('[data-grade=B]','aria-pressed'),'true');
 await tab(0);await tab(2);
 assert.equal(await p.inputValue('#name'),'Латте');
 await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.textContent('.tile small'),'60');
 await tab(2);
 assert.equal(await p.inputValue('#body'),'Черновик 2');
 p.once('dialog',d=>d.accept());await p.click('#clear-form');
 assert.equal(await p.inputValue('#name'),'');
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
 await p.waitForFunction(()=>document.querySelectorAll('.tile img[src]').length===36);
 const peak=await p.evaluate(()=>window.peak);
 assert(peak>1&&peak<=4);
 await p.evaluate(()=>window.failPhoto=true);
 await p.locator('.tile').first().click();
 await p.waitForSelector('.photo-retry');
 await p.evaluate(()=>window.failPhoto=false);
 await p.click('.photo-retry');
 await p.waitForFunction(()=>document.querySelector('img.big')?.naturalWidth>0);
 assert.equal(await p.locator('.photo-retry').count(),0);
 await tab(3);await p.click('[data-library=history]');await p.waitForSelector('[data-item]');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS bounded photo requests, cache eviction and manual retry');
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
