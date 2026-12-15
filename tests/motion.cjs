// Local Chromium tests. openPage intercepts every network request.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other}=require('./ratings.cjs');

async function gestures(browser,width){
 const {page,errors,tab}=await openPage(browser,width,[tea,other]);
 await page.emulateMedia({reducedMotion:'no-preference'});
 const session=await page.context().newCDPSession(page);
 const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{
  type:'touch'+type,touchPoints:x===undefined?[]:[{x,y,id:0}]
 });
 const tabIndex=()=>page.getAttribute('nav [aria-current=page]','data-tab');
 const center=async selector=>{
  const r=await page.locator(selector).boundingBox();
  return {x:r.x+r.width/2,y:r.y+r.height/2}
 };
 const settle=()=>page.waitForFunction(()=>!document.querySelector('main').getAnimations().length&&
  !+getComputedStyle(document.querySelector('#indicator')).opacity);
 const aligned=async (a,b)=>{
  const left=await center(a),right=await center(b);
  assert.ok(Math.abs(left.x-right.x)<1&&Math.abs(left.y-right.y)<1,a+' is off centre from '+b);
 };
 const follow=async (lens,button,minOpacity)=>{
  await page.waitForFunction(([selector,item,min])=>{
   const el=document.querySelector(selector);
   const mid=e=>{const r=e.getBoundingClientRect();return r.x+r.width/2};
   return +el.style.opacity>min&&Math.abs(mid(el)-mid(document.querySelector(item)))<1
  },[lens,button,minOpacity]);
  await aligned(lens,button)
 };
 const capture=async (name,selector)=>{
  if(!process.env.CAPTURE)return;
  const r=await page.locator(selector).boundingBox();
  const top=Math.max(0,Math.floor(r.y-12));
  await page.screenshot({path:process.env.CAPTURE+'/udtl271-'+name+'-'+width+'.png',
   clip:{x:0,y:top,width,height:Math.min(Math.ceil(r.height+24),760-top)}});
 };
 await settle();
 const first=await center('nav [data-tab="0"]'),last=await center('nav [data-tab="3"]');
 await touch('Start',first.x,first.y);
 for(let i=0;i<4;i++){
  const button='nav [data-tab="'+i+'"]',p=await center(button);
  await touch('Move',p.x,p.y);
  await follow('#indicator',button,.98);
  if(i===1)await capture('dock-lens','nav')
 }
 await touch('End');
 await settle();
 assert.equal(await tabIndex(),'3');
 await aligned('nav>i','nav [data-tab="3"]');
 await capture('dock','nav');
 await touch('Start',last.x,last.y);
 await touch('Move',first.x,first.y);
 await touch('Cancel');await settle();
 assert.equal(await tabIndex(),'3');
 await aligned('nav>i','nav [data-tab="3"]');

 // At the last page, pulling past the boundary has limited travel.
 const left=width*.09,right=width*.91;
 await touch('Start',right,290);await touch('Move',left,289);
 const offset=await page.locator('main').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41);
 assert.ok(offset<0&&Math.abs(offset)<=Math.min(35,width*.09));
 await touch('End');await settle();assert.equal(await tabIndex(),'3');
 // A long swipe only previews one neighbouring tab.
 await touch('Start',left,283);await touch('Move',right,283);
 await page.waitForFunction(()=>+document.querySelector('#indicator').style.opacity>.95);
 await aligned('#indicator','nav [data-tab="2"]');
 await touch('End');await settle();
 assert.equal(await tabIndex(),'2');
 await aligned('nav>i','nav [data-tab="2"]');
 await page.click('.scan-start button');await require('./scan.cjs').scan(page,tea);await settle();
 await page.locator('#scale').scrollIntoViewIfNeeded();
 const start=await center('[data-grade=F]');
 await touch('Start',start.x,start.y);
 for(const grade of 'FDCBAS'){
  const button='[data-grade='+grade+']',p=await center(button);
  await touch('Move',p.x,p.y);
  await follow('#gradeGlass',button,.8);
  if(grade==='B')await capture('grade-lens','#scale')
 }
 await touch('End');
 await page.waitForFunction(()=>!+document.querySelector('#gradeGlass').style.opacity);
 await aligned('#scale>i','[data-grade=S]');
 assert.equal(await page.getAttribute('[data-grade=S]','aria-pressed'),'true');
 await capture('grade','#scale');

 // Switching motion preference mid-drag must restore the prior selection.
 const gradeS=await center('[data-grade=S]');
 await touch('Start',gradeS.x,gradeS.y);
 await touch('Move',start.x,start.y);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForFunction(()=>document.querySelector('[data-grade=S]').getAttribute('aria-pressed')==='true');
 await touch('End');
 await aligned('#scale>i','[data-grade=S]');
 await tab(0);
 await tab(1);
 assert.equal(await page.locator('main').evaluate(el=>el.getAnimations().length),0);
 await aligned('nav>i','nav [data-tab="1"]');
 await page.emulateMedia({reducedMotion:'no-preference'});
 // A short, slow drag back to the start must not open another tab.
 await touch('Start',right,355);await touch('Move',right-32,354);
 await page.waitForTimeout(170);await touch('End');await settle();
 assert.equal(await tabIndex(),'1');
 await page.click('[data-cat]');
 await page.click('.tile');await settle();
 await page.click('main .back');await settle();
 assert.equal(await page.locator('.tile').count(),1);
 assert.equal(await page.locator('main').evaluate(el=>getComputedStyle(el).transform),'none');
 if(width===900){
  await page.mouse.move(first.x,first.y);await page.mouse.down();
  await page.mouse.move(last.x,last.y,{steps:5});await page.mouse.up();
  assert.equal(await tabIndex(),'3');
  await tab(0);
  assert.equal(await tabIndex(),'0','A new click after dragging must not be suppressed');
  await page.mouse.move(first.x,first.y);await page.mouse.down();
  await page.mouse.move(last.x,last.y,{steps:4});
  await page.mouse.move(last.x,last.y-130);await page.mouse.up();
  assert.equal(await tabIndex(),'0');
  await page.locator('nav [data-tab="2"]').press('Enter');
  await page.locator('nav [data-tab="1"]').press('Enter');
  await page.locator('nav [data-tab="3"]').press('Space');
  await settle();
  assert.equal(await tabIndex(),'3');
  await aligned('nav>i','nav [data-tab="3"]');
  assert.equal(await page.locator('main').evaluate(el=>getComputedStyle(el).transform),'none');
  console.log('PASS mouse drag, release outside dock and rapid keyboard navigation')
 }
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS',width,'lens alignment, swipe bounds, cancellation, reduced motion and return');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{for(const width of [320,390,900])await gestures(browser,width)}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
