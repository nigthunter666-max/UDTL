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
// Same path as a pre-merge soda review opened from Add → Scan.
// Each change of server capability requires a new deliberate choice.
async function compatibility(browser){
 const row={...mine,cat:'Лимонады',name:'Черноголовка &quot;Мандарин&quot;',grade:'C',body:'Приятный мандариновый вкус'};
 const {page:p,tab,errors}=await openPage(browser,375,[row]);
 await require('./scan.cjs').register(p,{'4006381333931':{cat:'Газированные напитки',name:'Черноголовка «Мандарин»'}});
 await p.addInitScript(()=>{
  window.noTaste=!sessionStorage.upgraded;
  window.calls=[];
  window.onRatingSave=args=>{
   window.calls.push(args);
   return {status:400,error:{code:'P0001',message:'private details'}}
  }
 });
 async function scan(){
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await tab(2);await p.click('.scan-start button');await p.setInputFiles('#scan-photo','tests/fixtures/ean13.png');
  await p.waitForSelector('#to-add');
  assert.match(await p.innerText('.post-body'),/мандариновый вкус/)
 }
 await scan();
 assert.equal(await p.locator('#delete-review,#clear-review-text').count(),0);
 await p.click('#edit');
 assert.equal(await p.locator('#delete-review,#scanner').count(),0);
 assert.match(await p.innerText('.removal-note'),/Можно удалить только текст/);
 assert.equal(await writes(p),0);
 await p.click('#clear-review-text');await p.click('#confirm-removal');
 await p.locator('#remove-dialog').waitFor({state:'detached'});
 const error=await p.innerText('#error');
 assert.match(error,/отклонил удаление текста/);
 assert.match(error,/CLEAR-P0001/);
 assert.doesNotMatch(error,/SAVE|упаковк|анкет|private|штрихкод/i);
 assert.equal(await p.inputValue('#body'),row.body);
 assert.equal(await p.locator('.review-removal,.post-removed').count(),0);
 assert.deepEqual(await p.evaluate(()=>window.calls),[{cat:row.cat,name:row.name,body:'',grade:'C',image:null}]);
 await p.fill('#body','Правка');
 await p.click('#send');await p.getByText(/EDIT-P0001/).waitFor();
 assert.equal(await p.inputValue('#body'),'Правка');
 assert.doesNotMatch(await p.innerText('#error'),/SAVE|упаковк|анкет|private|штрихкод/i);
 await p.click('#clear-review-text');await p.evaluate(()=>window.noTaste=false);
 await p.click('#confirm-removal');
 await p.getByText(/Теперь доступно полное удаление/).waitFor();
 assert.equal(await writes(p),2);
 await p.evaluate(()=>sessionStorage.upgraded='yes');
 await scan();
 await p.click('#delete-review');await p.evaluate(()=>window.noTaste=true);
 await p.click('#confirm-removal');await p.getByText(/Полное удаление пока недоступно/).waitFor();
 assert.equal(await writes(p),0);
 await p.evaluate(()=>{window.noTaste=false;window.mode='rejected'});
 await p.click('#delete-review');await p.click('#confirm-removal');
 await p.getByText(/DELETE-P0001/).waitFor();
 assert.doesNotMatch(await p.innerText('#error'),/SAVE|упаковк|анкет|private|штрихкод/i);
 assert.equal(await writes(p),1);
 assert.equal(await p.locator('.review-removal,.post-removed').count(),0);
 assert.match(await p.innerText('.post-body'),/мандариновый вкус/);
 await p.evaluate(()=>window.mode='live');
 await p.click('#delete-review');await p.click('#confirm-removal');
 await p.waitForSelector('.post-removed');
 await p.waitForSelector('.scan-start');
 assert.equal(await writes(p),2);
 assert.deepEqual(await p.evaluate(()=>window.calls),[]);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS scanned legacy review: text edit, P0001, server changes, exact key, full deletion without save')
}
async function run(browser){
 await compatibility(browser);
 const {page,errors}=await card(browser,320);
 assert.equal(await page.textContent('.line b'),'73,3 из 100');
 await page.evaluate(()=>{
  window.effects=0;
  new MutationObserver(list=>{
   for(const record of list)for(const el of record.addedNodes)if(el.classList?.contains('review-removal'))window.effects++
  }).observe(document.body,{childList:true,subtree:true})
 });
 await page.evaluate(()=>{
  document.querySelector('#delete-review').click();
  document.querySelector('#confirm-removal').click()
 });
 const question=await page.innerText('#remove-dialog');
 assert.equal(await page.textContent('#confirm-removal'),'Удалить');
 assert.match(question,/отзыв и оценку/);assert.match(question,/Комментарии и реакции/);
 assert.match(question,/Опыт сохранится/);assert.doesNotMatch(question,/исчезнет/);
 assert(await page.locator('#remove-dialog .dismiss').evaluate(b=>b===document.activeElement));
 assert(await page.locator('#remove-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth));
 assert.equal(await writes(page),0);
 await page.keyboard.press('Escape');
 await page.locator('#remove-dialog').waitFor({state:'detached'});
 await page.click('#delete-review');await page.click('#remove-dialog .dismiss');
 await page.locator('#remove-dialog').waitFor({state:'detached'});
 assert.equal(await writes(page),0);
 for(const [mode,expected] of [
  ['unsupported','пока недоступно'],['stale','не подтвердил'],['conflict','изменился'],['error','не подтвердил']
 ]){
  await page.evaluate(m=>window.mode=m,mode);
  await page.click('#delete-review');await page.click('#confirm-removal');
  await page.waitForFunction(t=>document.getElementById('error')?.textContent.includes(t),expected);
  assert.equal(await page.locator('.review').count(),3);
  assert.equal(await page.textContent('.line b'),'73,3 из 100')
 }
 assert.equal(await writes(page),4);
 assert.equal(await page.locator('.post-removed').count(),0);
 assert.equal(await page.evaluate(()=>window.effects),0);
 await page.evaluate(()=>window.mode='lost');
 await page.click('#delete-review');await page.click('#confirm-removal');
 await page.waitForSelector('#remove-dialog .post-removed');
 assert.equal(await page.textContent('.post-removed'),'Пост удален');
 assert.equal(await page.locator('.review-removal').count(),0);
 await page.locator('#remove-dialog').waitFor({state:'detached'});
 assert.equal(await page.evaluate(()=>window.effects),0,'skip motion when motion is reduced');
 assert.equal(await writes(page),5,'no automatic retry after lost acknowledgment');
 assert(await page.isHidden('#toast'),'no second message after returning to the drink');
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

 for(const mode of ['live','edit','explicit','grade','changed']){
  const {page,errors}=await card(browser,390,mode==='grade'?[xpTea,other]:rows);
  let button='#delete-review';
  if(mode==='edit'){
   await require('./scan.cjs').edit(page);
   await page.fill('#body','  ');
   button='#send';assert.equal(await page.textContent(button),'Удалить отзыв и оценку')
  }
  if(mode==='explicit'){
   await page.click('#edit');
   assert.equal(await page.textContent(button),'Удалить отзыв и оценку');
   assert.equal(await page.locator('#scanner').count(),0)
  }
  if(mode==='grade')assert.equal(await page.getAttribute(button,'aria-label'),'Удалить оценку');
  if(mode==='changed')await page.evaluate(()=>window.mode='changed');
  if(mode==='live')await page.evaluate(()=>{
   window.holdRemoval=new Promise(resolve=>window.releaseRemoval=resolve);
   window.originalPost=document.getElementById('delete-review').closest('.review');
   window.originalPhoto=window.originalPost.querySelector('img[data-photo]')
  });
  await page.click(button);await page.click('#confirm-removal');
  if(mode==='live'){
   await page.waitForFunction(()=>window.writes===1);
   await page.keyboard.press('Escape');
   assert(await page.isVisible('#remove-dialog[open][aria-busy=true]'));
   assert(await page.isDisabled('#confirm-removal'));
   assert.equal(await page.locator('.review-removal,.post-removed').count(),0);
   assert(await page.evaluate(()=>document.querySelector('main').contains(window.originalPost)));
   await page.evaluate(()=>{
    const dialog=document.querySelector('#remove-dialog');
    window.handoff={};
    let shown;
    const observer=new MutationObserver(()=>{
     const post=dialog.querySelector('.toss-post .review');
     const badge=dialog.querySelector('.post-removed');
     if(badge&&!shown){
      shown=performance.now();
      window.handoff.afterToss=!post&&!!dialog.querySelector('.review-removal')&&document.querySelector('main').inert
     }
     if(post){
      window.handoff.sameNode=post===window.originalPost;
      window.handoff.samePhoto=!!window.originalPhoto&&post.contains(window.originalPhoto)
     }
     if(dialog.classList.contains('closing')){
      window.handoff.readable=!!badge&&performance.now()-shown>=1000;
      window.handoff.replaced=!!document.querySelector('main #edit')&&!document.querySelector('main #delete-review');
      window.handoff.covered=dialog.open&&!!dialog.querySelector('.review-removal');
      observer.disconnect()
     }
    });
    observer.observe(dialog,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
    window.releaseRemoval()
   })
  }
  if(mode==='changed'){
   await page.getByText('Отзыв изменён в другой вкладке').waitFor();
   assert.equal(await writes(page),0)
  }else{
   await page.waitForSelector('.review-removal canvas');
   assert.equal(await page.evaluate(()=>document.querySelector('main').inert),true);
   if(mode!=='grade'){
    const badge=page.locator('#remove-dialog .post-removed');
    await page.waitForFunction(()=>{
     const result=document.querySelector('#remove-dialog .removal-result');
     if(!result||getComputedStyle(result).opacity!=='1')return false;
     const r=result.querySelector('.post-removed').getBoundingClientRect();
     return Math.abs(r.x+r.width/2-innerWidth/2)<2&&Math.abs(r.y+r.height/2-innerHeight/2)<2
    });
    assert.equal(await badge.textContent(),'Пост удален');
    assert(await page.isHidden('#toast'))
   }
   await page.getByText('Оценить напиток',{exact:true}).waitFor();
   await page.locator('.review-removal').waitFor({state:'detached'});
   if(mode==='live')assert.deepEqual(await page.evaluate(()=>window.handoff),
    {sameNode:true,samePhoto:true,afterToss:true,readable:true,replaced:true,covered:true});
   if(mode==='grade')assert.equal(await page.textContent('#toast'),'Оценка удалена');
   else assert(await page.isHidden('#toast'));
   assert.equal(await page.locator('.post-flight,#remove-dialog').count(),0);
   assert.equal(await page.textContent('.line b'),mode==='grade'?'100 из 100':'70 из 100');
   assert.equal(await writes(page),1)
  }
  assert.deepEqual(errors,[]);await page.close()
 }
 console.log('PASS continuous modal, actual post and image, centered one-second confirmation before return, editor, rating without text and concurrent edit')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await run(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
