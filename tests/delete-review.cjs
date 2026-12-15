const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {openPage,xpTea,other}=require('./ratings.cjs');
const mine={...xpTea,body:'Первый отзыв',xpMeta:{added:true,own:true,first:xpTea.at}};
const rows=[mine,{...other,at:mine.at+100},{...other,author:'third',image:'c'.repeat(36),at:mine.at+200,grade:'C',body:'Обычный чай'}];
async function card(browser,width,entries=rows){
 const ctx=await openPage(browser,width,entries);
 await ctx.page.click('[data-cat]');await ctx.page.click('.tile');
 await ctx.page.waitForSelector('#delete-review');
 return ctx
}
const writes=page=>page.evaluate(()=>window.writes);
async function run(browser){
 const {page,errors}=await card(browser,320);
 assert.equal(await page.textContent('.line b'),'73,3 из 100');
 let question;
 page.once('dialog',d=>{question=d.message();return d.dismiss()});
 await page.click('#delete-review');
 assert.match(question,/отзыв и оценку A/);assert.match(question,/комментарии и реакции/);
 assert.doesNotMatch(question,/исчезнет/);assert.equal(await writes(page),0);
 for(const [mode,expected] of [
  ['unsupported','пока недоступно'],['stale','не подтвердил'],['conflict','изменился'],['error','не подтвердил']
 ]){
  await page.evaluate(m=>window.mode=m,mode);
  page.once('dialog',d=>d.accept());await page.click('#delete-review');
  await page.waitForFunction(t=>document.getElementById('error')?.textContent.includes(t),expected);
  assert.equal(await page.locator('.review').count(),3);
  assert.equal(await page.textContent('.line b'),'73,3 из 100')
 }
 assert.equal(await writes(page),4);
 await page.evaluate(()=>window.mode='lost');
 page.once('dialog',d=>d.accept());await page.click('#delete-review');
 await page.locator('#delete-review').waitFor({state:'detached'});
 assert.equal(await writes(page),5,'no automatic retry after lost acknowledgment');
 assert.equal(await page.textContent('.line b'),'70 из 100');
 assert.match(await page.textContent('.drink-info'),/2 оценки/);
 assert.equal(await page.textContent('#edit'),'Оценить напиток');
 assert.equal(await page.locator('.review').count(),2);
 assert.equal(await page.locator('[data-review="'+mine.image+'"],[data-photo="'+mine.image+'"]').count(),0);
 assert.match(await page.innerText('main'),/Лёгкий вкус/);assert.match(await page.innerText('main'),/Обычный чай/);
 await page.click('nav [data-tab="3"]');await page.click('[data-library=history]');
 assert.equal(await page.locator('.mine-row').count(),0);
 assert.deepEqual(errors,[]);await page.close();
 console.log('PASS cancellation, unavailable server, stale response, conflict, interrupted request, new cover, score, history and remaining reviews');

 for(const mode of ['edit','grade','changed']){
  const {page,errors}=await card(browser,390,mode==='grade'?[xpTea,other]:rows);
  let button='#delete-review';
  if(mode==='edit'){
   await require('./scan.cjs').edit(page);
   await page.fill('#body','  ');
   button='#send';assert.equal(await page.textContent(button),'Удалить отзыв и оценку')
  }
  if(mode==='grade')assert.equal(await page.getAttribute(button,'aria-label'),'Удалить оценку');
  if(mode==='changed')await page.evaluate(()=>window.mode='changed');
  page.once('dialog',d=>d.accept());await page.click(button);
  if(mode==='changed'){
   await page.getByText('Отзыв изменён в другой вкладке').waitFor();
   assert.equal(await writes(page),0)
  }else{
   await page.getByText('Оценить напиток',{exact:true}).waitFor();
   assert.equal(await page.textContent('.line b'),mode==='grade'?'100 из 100':'70 из 100');
   assert.equal(await writes(page),1)
  }
  assert.deepEqual(errors,[]);await page.close()
 }
 console.log('PASS explicit deletion from editor, rating without text and newer review in another tab')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await run(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
