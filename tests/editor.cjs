// Local editor and tier-board checks with intercepted RPCs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {fixture,drawCan}=require('./drink-fixture.cjs');
const {openPage,tea,other}=require('./ratings.cjs');


async function drop(page,count){
 const source=await page.evaluate(drawCan,{width:1800,height:1200});
 await page.locator('.upload').evaluate(async (panel,{n,source})=>{
  const data=new DataTransfer();
  const blob=await (await fetch(source)).blob();
  for(let i=0;i<n;i++)data.items.add(new File([blob],'drink.png',{type:'image/png'}));
  for(const name of ['dragover','drop']){
   panel.dispatchEvent(new DragEvent(name,{dataTransfer:data,bubbles:true,cancelable:true}))
  }
 },{n:count,source})
}

async function editor(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,[tea,other]);
 const fit=async()=>assert.ok(await p.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 const photo=await fixture(p);
 await tab(2);await fit();
 await p.click('#send');
 assert.equal(await p.textContent('#error'),'Добавь фото.');
 assert.equal(await p.getAttribute('.upload','aria-invalid'),'true');
 for(const id of ['camera','file']){
  const input=p.locator('#'+id);
  assert.ok(await input.evaluate(el=>{
   const a=el.getBoundingClientRect(),b=el.parentNode.getBoundingClientRect();
   return getComputedStyle(el).opacity==='0'&&Math.abs(a.width-b.width)<=2&&b.height>=44
  }));
  const [dialog]=await Promise.all([p.waitForEvent('filechooser'),p.click('.sources label:has(#'+id+')')]);
  assert.equal(await dialog.element().getAttribute('id'),id);
  await dialog.setFiles(id==='file'?photo:[])
 }
 await p.waitForSelector('#photo-status.complete',{timeout:40000});
 await p.waitForFunction(()=>document.querySelector('#preview .picture img')?.naturalWidth===1200);
 await p.click('#preview .zoom');await p.waitForSelector('dialog[open]');
 await p.keyboard.press('Escape');
 await p.click('#undo-photo');
 assert.equal(await p.locator('#preview img').count(),0);
 const prevented=await p.locator('#name').evaluate(el=>{
  const data=new DataTransfer();
  data.items.add(new File(['x'],'other.png',{type:'image/png'}));
  const e=new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true});
  el.dispatchEvent(e);return e.defaultPrevented
 });
 assert.ok(prevented,'Do not navigate away if the user misses the target');
 assert.equal(await p.locator('#preview img').count(),0);
 await drop(p,1);
 await p.waitForSelector('#photo-status.complete',{timeout:40000});
 await p.waitForFunction(()=>document.querySelector('#preview .picture img')?.naturalWidth===1440);
 assert.equal(await p.locator('#preview img').evaluate(el=>el.naturalHeight),960);
 const src=await p.getAttribute('#preview img','src');
 await drop(p,2);
 await p.waitForSelector('#photo-status button');
 assert.equal(await p.isDisabled('#send'),true);
 assert.equal(await p.getAttribute('#preview img','src'),src);
 await p.click('#photo-status button');
 await p.click('#send');assert.equal(await p.textContent('#error'),'Выбери категорию.');
 await p.selectOption('#cat','Соки');
 await p.click('#send');assert.equal(await p.textContent('#error'),'Укажи название.');
 await p.fill('#name','Облепиха');
 await p.fill('#body','Очень яркий вкус');
 await p.click('[data-grade=B]');
 await tab(1);await tab(2);
 assert.equal(await p.getAttribute('#preview img','src'),src);
 assert.equal(await p.textContent('#remaining'),'16 / 1200');
 await p.click('#undo-photo');
 await tab(0);await tab(2);
 assert.equal(await p.locator('#preview img').count(),0);
 assert.equal(await p.inputValue('#body'),'Очень яркий вкус');
 await fit();
 await tab(3);await p.click('[data-library=history]');await p.click('.mine-row');await p.click('#edit');
 await p.waitForFunction(()=>document.querySelector('#preview img')?.naturalWidth>0);
 const old=await p.getAttribute('#preview img','src');
 await p.setInputFiles('#file',photo);
 await p.waitForSelector('#undo-photo',{timeout:40000});
 await p.click('#to-drink');await p.click('#edit');
 await p.click('#undo-photo');
 await p.waitForFunction(()=>document.querySelector('#preview img')?.naturalWidth>0);
 assert.equal(await p.getAttribute('#preview img','src'),old);
 assert.equal(await p.isVisible('#undo-photo'),false);
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);
 await p.close();
 console.log('PASS',width,'camera, gallery, drop, resize, preview, validation, undo and draft')
}
async function boards(browser,width){
 const rows=Array.from({length:11},(_,i)=>({...tea,name:'Лимонад '+i+' '+ 'Лайм'.repeat(12),image:String(i+1).padStart(36,'0'),grade:i<8?'S':'D'}));
 const {page:p,tab,errors}=await openPage(browser,width,rows);
 await tab(1);
 assert.equal(await p.locator('.collection .mini').count(),3);
 await p.click('.collection');
 assert.equal(await p.locator('.tier-row:visible').count(),6);
 assert.equal(await p.locator('.tile').count(),11);
 await p.click('#hide-empty');
 assert.deepEqual(await p.locator('.tier-row:visible .letter').allTextContents(),['S','D']);
 assert.ok(await p.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 const target=p.locator('.tile').last();
 await target.scrollIntoViewIfNeeded();
 const top=await p.locator('main').evaluate(el=>el.scrollTop);
 await target.click();await p.click('#to-board');
 assert.equal(await p.locator('main').evaluate(el=>el.scrollTop),top);
 assert.equal(await p.getAttribute('#hide-empty','aria-pressed'),'true');
 await p.click('#hide-empty');
 assert.equal(await p.locator('.tier-row:visible').count(),6);
 await p.click('#to-lists');await p.click('.collection');
 await p.click('.board-actions [data-add]');
 assert.equal(await p.inputValue('#cat'),'Чай');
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
