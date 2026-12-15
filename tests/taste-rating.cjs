// Test the real scanner, editor and drafts on isolated browser fixtures.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,other}=require('./ratings.cjs');
const {taste,register}=require('./scan.cjs');
const sample={sweetness:2,acidity:1,intensity:3,finish:4};
const code='4006381333931',file='tests/fixtures/ean13.png';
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
 try{for(const width of [320,390,900])await run(browser,width)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
