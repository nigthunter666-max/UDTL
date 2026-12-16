// Exercise the real review editor with local data and a simulated iOS visual viewport.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {openPage,tea,other}=require('./ratings.cjs');

async function review(browser,width,standalone){
 const {page,errors}=await openPage(browser,width,[tea,other]);
 const field=page.locator('#body');
 const frame=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
 async function keyboard(height,offsetTop,event='resize'){
  await page.evaluate(({height,offsetTop,event})=>{
   for(const [key,value] of Object.entries({height,offsetTop})){
    Object.defineProperty(visualViewport,key,{configurable:true,value})
   }
   visualViewport.dispatchEvent(new Event(event))
  },{height,offsetTop,event});
  await frame()
 }
 async function visible(step){
  const box=await field.evaluate(input=>{
   const shell=document.getElementById('shell'),main=document.querySelector('main');
   const {top,bottom}=input.getBoundingClientRect();
   const v=visualViewport,m=main.getBoundingClientRect();
   return {above:top-Math.max(v.offsetTop,m.top),below:Math.min(v.offsetTop+v.height,m.bottom)-bottom,
    origin:shell.getBoundingClientRect().top,shade:getComputedStyle(shell,'::before').display,
    focused:document.activeElement===input}
  });
  assert(box.focused,step);
  assert(box.above>=10&&box.below>=10,step+' '+JSON.stringify(box));
  assert.equal(box.origin,0,step+' must not drag the app down with the keyboard');
  assert.equal(box.shade,'none',step+' must not fade the last lines under the dock')
 }
 await page.click('[data-cat]');await page.click('.tile');await page.click('#edit');
 await field.waitFor();
 await page.evaluate(home=>{
  if(home){
   Object.defineProperty(navigator,'standalone',{value:true});
   document.documentElement.classList.add('ios-standalone');
   document.documentElement.style.setProperty('--safe-top','59px')
  }
 },standalone);
 await field.tap();
 await keyboard(390,0);
 await visible('keyboard opens');
 await keyboard(355,118,'scroll');
 await visible('viewport pans');
 await keyboard(310,118);
 await visible('suggestion bar');
 // WebKit can pan the scroll container after its last viewport resize.
 await page.evaluate(()=>document.querySelector('main').scrollTop-=200);
 await page.keyboard.insertText('Вкус манго\n'.repeat(12));
 await frame();
 await visible('multiline review after delayed scroll');
 const hiddenBelow=()=>field.evaluate(input=>input.scrollHeight-input.scrollTop-input.clientHeight);
 assert(await hiddenBelow()<3,'last line of a pasted review must be visible');
 const pos=()=>page.evaluate(()=>document.querySelector('main').scrollTop);
 const previous=await pos();
 await page.keyboard.insertText('Кислинка');
 await frame();await visible('continued typing');
 assert(Math.abs(previous-await pos())<2,'typing must not keep moving the editor');
 if(standalone){
  await page.setViewportSize({width:852,height:393});
  await page.evaluate(()=>document.documentElement.style.setProperty('--safe-top','0px'));
  await keyboard(138,85);
  await visible('landscape');
  await page.setViewportSize({width,height:760});
  await page.evaluate(()=>document.documentElement.style.setProperty('--safe-top','59px'));
  await keyboard(338,0);
  await visible('portrait')
 }
 // If the author edits an earlier line, do not jump to the end.
 await field.evaluate(input=>{input.setSelectionRange(5,5);input.scrollTop=0});
 await page.keyboard.insertText('спелого ');
 await frame();
 assert.equal(await field.evaluate(input=>input.selectionStart),13);
 assert(await field.evaluate(input=>input.scrollTop<3),'keep the first line in view');
 await field.evaluate(input=>input.blur());
 await keyboard(760,0);
 assert(await page.locator('nav').isVisible());
 assert.equal(await field.inputValue(),'Вкус спелого манго\n'+'Вкус манго\n'.repeat(11)+'Кислинка');
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS',width,standalone?'home screen':'browser','review stays visible through keyboard changes')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  await review(browser,393,true);
  await review(browser,320,false)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
