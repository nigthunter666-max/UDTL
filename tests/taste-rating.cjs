// Test the real scanner, editor and drafts on isolated browser fixtures.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,other}=require('./ratings.cjs');
const {taste,register}=require('./scan.cjs');
const sample={sweetness:2,acidity:1,intensity:3,finish:4};
const code='4006381333931',file='tests/fixtures/ean13.png';
async function rollout(browser,legacyXP){
 const {page:p,tab,errors}=await openPage(browser,375,[other]);
 await p.addInitScript(flag=>{
  window.noTaste=true;window.legacyXP=flag;window.submissions=[];
  window.onRatingSave=(args,rpc)=>{window.submissions.push({args,rpc})}
 },legacyXP);
 await register(p,{[code]:{cat:other.cat,name:other.name},'96385074':{cat:'Чай',name:'Матча',off:'96385074'}});
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await tab(0);await p.click('[data-cat]');await p.click('.tile');await p.click('#edit');
 await p.setInputFiles('#scan-photo','tests/fixtures/ean8.png');
 await p.getByText(/Для отзыва о/).waitFor();
 await p.setInputFiles('#scan-photo',file);await p.waitForSelector('.product-card');
 assert.equal(await p.locator('.taste-panel').count(),0);
 await p.click('[data-grade=B]');await p.fill('#body','Очень лёгкий вкус.');
 await p.click('#send');await p.click('.tile');
 assert.equal(await p.locator('#delete-review,#clear-review-text').count(),0);
 await p.click('#edit');await p.waitForSelector('.product-card');
 assert.equal(await p.locator('.taste-panel,#scanner').count(),0);
 await p.fill('#body','');
 assert.equal(await p.textContent('#send'),'Удалить текст отзыва');
 await p.click('#send');
 const prompt=await p.innerText('#remove-dialog');
 await p.click('#remove-dialog .dismiss');
 await p.locator('#remove-dialog').waitFor({state:'detached'});
 assert.match(prompt,/Оценка B и фото останутся/);
 assert.equal(await p.evaluate(()=>window.writes),1);
 await p.fill('#body','После обеда');await p.click('#send');await p.waitForSelector('.tile');
 const direct=await p.evaluate(()=>window.submissions);
 assert.equal(direct.length,2);
 for(const {args,rpc} of direct){
  assert.equal(rpc,legacyXP?'udtl_tiers21':'udtl_xp57');
  assert.deepEqual(Object.keys(args).sort(),['body','cat','grade','image','name'])
 }
 await p.click('.tile');await p.click('#edit');
 assert.equal(await p.locator('#change-category').count(),0);
 assert.equal(await p.locator('#delete-review').count(),0);
 await p.click('#clear-review-text');
 assert.equal(await p.textContent('#confirm-removal'),'Удалить текст');
 await p.click('#confirm-removal');
 await p.waitForSelector('.my-score');
 assert.equal(await p.textContent('.my-score .rank'),'B');
 assert.equal(await p.locator('.review').count(),1);
 assert.equal(await p.evaluate(()=>window.submissions[2].args.body),'');
 assert.equal(await p.evaluate(()=>window.submissions[2].args.image),null);
 await tab(2);await p.click('.scan-start button');await p.setInputFiles('#scan-photo','tests/fixtures/ean8.png');
 await p.waitForSelector('.product-card');await p.click('[data-grade=A]');
 await p.click('#send');await p.waitForSelector('.tile[title="Матча"]');
 assert.equal(await p.evaluate(()=>window.writes),4);
 assert.equal(await p.evaluate(()=>window.submissions[3].args.taste),undefined);
 await p.click('.tile[title="Матча"]');await p.click('#edit');await p.fill('#body','Зелёный');
 await p.evaluate(()=>window.noTaste=false);await p.click('#send');
 await p.getByText(/Теперь нужно оценить вкус/).first().waitFor();
 assert.equal(await p.evaluate(()=>window.writes),4);
 assert.equal(await p.inputValue('#body'),'Зелёный');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS legacy server',legacyXP?'without XP':'with XP','scan, mismatch, save, edit, upload and safe switchover')
}
async function simple(browser,complete){
 const {page:p,tab,errors}=await openPage(browser,320,[{...other,taste:sample}]);
 p.setDefaultTimeout(11000);
 await register(p,{[code]:{cat:other.cat,name:other.name},'96385074':{cat:'Молоко',name:'Молоко 2,5%',off:'96385074'}});
 await p.addInitScript(()=>{
  window.optionalTaste=true;
  window.sent=[];
  window.onRatingSave=args=>{window.sent.push(args)}
 });
 // A draft started while taste was mandatory must survive the upgrade.
 await tab(2);await p.click('.scan-start button');await p.setInputFiles('#scan-photo',file);
 await p.click('#edit');await p.click('[data-grade=B]');await p.fill('#body','Чай с мятой');
 if(complete)await taste(p,Object.values(sample));
 else await p.check('.taste-fields input[name=sweetness][value="4"]');
 await p.waitForFunction(()=>document.querySelector('#draft-status').textContent.includes('сохранён'));
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await tab(2);await require('./scan.cjs').resume(p);
 assert.equal(await p.locator('.taste-panel').count(),0);
 assert.equal(await p.inputValue('#body'),'Чай с мятой');
 assert.equal(await p.getAttribute('[data-grade=B]','aria-pressed'),'true');
 await p.click('#send');await p.click('.tile');
 const saved=await p.evaluate(()=>window.sent[0]);
 assert.equal(saved.code,code);
 assert.deepEqual(saved.taste,complete?sample:undefined);
 await p.click('#edit');await p.waitForSelector('.product-card');
 assert.equal(await p.locator('.taste-panel').count(),0);
 await p.click('#send');await p.waitForSelector('.drink');
 assert.equal(await p.evaluate(()=>window.writes),1);
 await p.click('#edit');await p.click('[data-grade=S]');await p.click('#send');
 await p.waitForSelector('.tile');
 assert.deepEqual(await p.evaluate(()=>window.sent[1].taste),complete?sample:undefined);
 await tab(2);await p.click('.scan-start button');await p.setInputFiles('#scan-photo','tests/fixtures/ean8.png');
 await p.waitForSelector('.product-card');assert.equal(await p.locator('.taste-panel').count(),0);
 await p.click('[data-grade=A]');await p.click('#send');await p.waitForSelector('.tile[title="Молоко 2,5%"]');
 const milk=await p.evaluate(()=>window.sent[2]);
 assert.equal(milk.tasteOptional,true);assert.equal(milk.code,'96385074');
 assert.equal(milk.taste,undefined);assert.equal(milk.body,'');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS grade-only milk upload, old draft, edit and no-op, previous scores complete:',complete)
}
async function run(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,[{...other,taste:sample}]);
 p.setDefaultTimeout(11000);
 await register(p,{[code]:{cat:other.cat,name:other.name}});
 await tab(2);await p.click('.scan-start button');await p.setInputFiles('#scan-photo',file);
 await p.waitForSelector('#to-add');
 assert.equal(await p.textContent('h1'),other.name);
 assert.equal(await p.locator('.product-card,#scanner[open]').count(),0);
 await p.click('#edit');await p.waitForSelector('.taste-fields');
 assert.equal(await p.locator('#scanner[open]').count(),0);
 assert.match(await p.innerText('.product-code'),new RegExp(code));
 const values=()=>p.locator('.taste-fields input:checked').evaluateAll(nodes=>nodes.map(el=>Number(el.value)));
 const check=(key,n)=>p.locator('.taste-fields input[name="'+key+'"][value="'+n+'"]').check();
 const fit=()=>p.evaluate(()=>[...document.querySelectorAll('main,.taste-fields,.taste-panel,.taste-stat')].every(el=>el.scrollWidth<=el.clientWidth+1));
 assert.deepEqual(await values(),[]);
 await p.click('[data-grade=B]');await p.click('#send');
 assert.match(await p.textContent('#error'),/Сладость/);
 assert.equal(await p.evaluate(()=>document.activeElement.name),'sweetness');
 await check('sweetness',5);await check('acidity',2);await check('intensity',4);
 await p.click('#send');
 assert.match(await p.textContent('#error'),/Послевкусие/);
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.equal(await p.textContent('#taste-count'),'3 из 4');
 assert(await fit());
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await tab(2);await require('./scan.cjs').resume(p);
 assert.deepEqual(await values(),[5,2,4]);
 await check('finish',1);
 await p.locator('.taste-panel').evaluate(el=>el.scrollIntoView({block:'center'}));
 if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/taste-'+width+'.png'});
 await p.evaluate(()=>window.noTaste=true);await p.click('#send');
 await p.getByText(/Сервер пока не поддерживает/).first().waitFor();
 assert.equal(await p.evaluate(()=>window.writes),0);
 await p.evaluate(()=>window.noTaste=false);await p.click('#send');await p.click('.tile');
 const summary=p.locator('.drink>.taste-summary');
 await summary.locator('summary').click();
 assert.deepEqual(await summary.locator('b').allTextContents(),['3,5/5','1,5/5','3,5/5','2,5/5']);
 assert.equal(await p.textContent('.line b'),'80 из 100');
 assert(await fit());
 await p.click('#edit');assert.deepEqual(await values(),[5,2,4,1]);
 assert.equal(await p.locator('#scanner').count(),0);
 await check('finish',5);await p.click('#send');await p.click('.tile');
 assert.equal(await p.evaluate(()=>window.writes),2,'taste-only edits are saved');
 assert.equal(await summary.locator('b').last().textContent(),'4,5/5');
 assert.equal(await p.textContent('.line b'),'80 из 100');
 await p.click('#edit');await p.click('#send');await p.waitForSelector('.drink');
 assert.equal(await p.evaluate(()=>window.writes),2,'unchanged edit is a no-op');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'scan to existing card, no repeat scan, mandatory taste without review, draft, server capability, averages and edits')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  for(const complete of [false,true])await simple(browser,complete);
  for(const old of [true,false])await rollout(browser,old);
  for(const width of [320,390,900])await run(browser,width)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
