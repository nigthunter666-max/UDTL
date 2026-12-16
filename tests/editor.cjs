// Local editor and tier-board checks with intercepted RPCs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {scan,resume,edit}=require('./scan.cjs');
const {openPage,tea,other}=require('./ratings.cjs');


async function editor(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,[tea,other]);
 const fit=async()=>assert.ok(await p.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await tab(2);await fit();
 assert.equal(await p.locator('#send,#name,#file,#cat,#body,.upload').count(),0);
 await p.click('.scan-start button');
 const [dialog]=await Promise.all([p.waitForEvent('filechooser'),p.click('.scan-tools label')]);
 assert.equal(await dialog.element().getAttribute('id'),'scan-photo');
 await dialog.setFiles({name:'invalid.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')});
 await p.getByText(/Не удалось прочитать код/).waitFor();
 await scan(p,other);await fit();
 await p.waitForFunction(()=>document.querySelector('.product-card img')?.naturalWidth>0);
 const src=await p.getAttribute('.product-card img','src');
 await p.click('.product-card .zoom');await p.waitForSelector('dialog[open]');
 await p.keyboard.press('Escape');await p.locator('dialog.viewer').waitFor({state:'detached'});
 await p.fill('#body','Очень яркий вкус');await p.click('[data-grade=B]');
 await tab(1);await tab(2);await resume(p);
 assert.equal(await p.getAttribute('.product-card img','src'),src);
 await p.waitForFunction(()=>document.querySelector('main #remaining')?.textContent==='16 / 1200');
 assert.equal(await p.inputValue('#body'),'Очень яркий вкус');
 await fit();
 await tab(3);await p.click('[data-library=history]');await p.click('.mine-row');await edit(p);
 assert.equal(await p.inputValue('#body'),'Очень яркий вкус');
 assert.equal(await p.locator('#undo-photo,#file,#camera,#cat,#name').count(),0);
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);
 await p.close();
 console.log('PASS',width,'mandatory scan, invalid labels, catalogue cover, zoom, layout and draft')
}
async function boards(browser,width){
 const rows=Array.from({length:11},(_,i)=>({...tea,name:'Лимонад '+i+' '+ 'Лайм'.repeat(12),image:String(i+1).padStart(36,'0'),grade:i<8?'S':'D'}));
 const {page:p,tab,errors}=await openPage(browser,width,rows);
 await tab(1);
 assert.equal(await p.locator('.collection .mini').count(),3);
 await p.click('.collection');
 assert.equal(await p.locator('.tier-row:visible').count(),6);
 assert.equal(await p.locator('.tile').count(),11);
 const settle=()=>p.waitForFunction(()=>!document.querySelector('.board').getAnimations({subtree:true}).length);
 await p.click('#hide-empty');
 assert.equal(await p.locator('.tier-gap[aria-hidden=true]').count(),4);
 await settle();
 assert.deepEqual(await p.locator('.tier-row:visible .letter').allTextContents(),['S','D']);
 assert.ok(await p.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 const target=p.locator('.tile').last();
 await target.scrollIntoViewIfNeeded();
 const top=await p.locator('main').evaluate(el=>el.scrollTop);
 await target.click();await p.click('#to-board');
 assert.equal(await p.locator('main').evaluate(el=>el.scrollTop),top);
 assert.equal(await p.getAttribute('#hide-empty','aria-pressed'),'true');
 await p.click('#hide-empty');
 assert.equal(await p.locator('.tier-gap[aria-hidden=false]').count(),4);
 await settle();
 assert.equal(await p.locator('.tier-row:visible').count(),6);
 // Reverse the transition twice before it can finish. All six rows must
 // return to natural height with no stale transforms or empty gaps.
 const layout=()=>p.locator('.board').evaluate(el=>({
  height:el.offsetHeight,visible:[...el.querySelectorAll('.tier-row')].filter(row=>
   getComputedStyle(row).visibility==='visible'&&row.offsetHeight).length
 }));
 const open=await layout();
 for(let i=0;i<4;i++)await p.locator('#hide-empty').press('Enter');
 await settle();assert.deepEqual(await layout(),open);
 assert.equal(await p.getAttribute('#hide-empty','aria-pressed'),'false');
 await p.click('#to-lists');await p.click('.collection');
 await p.click('.board-actions [data-add]');
 assert.equal(await p.textContent('#scanner strong'),'Чай');
 assert.deepEqual(errors,[]);
 await p.close();
 console.log('PASS',width,'tier counts, empty rows, return position and add in category')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  for(const width of [320,390,900]){
   await editor(browser,width);
   await boards(browser,width)
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
