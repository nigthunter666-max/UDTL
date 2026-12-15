const {chromium}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const {once}=require('node:events');
async function run(){
 const app=await createStage();
 app.listen(0,'127.0.0.1');await once(app,'listening');
 const url='http://127.0.0.1:'+app.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',locale:'ru-RU'});
  const errors=[],calls=[];
  p.setDefaultTimeout(15000);
  p.on('pageerror',err=>errors.push(err.message));
  p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,200))});
  await p.route(/^https?:/,r=>{
   const req=r.request();
   if(new URL(req.url()).origin!==url){errors.push(req.url());return r.abort()}
   if(req.url().endsWith('_stage/fn'))calls.push(req.postDataJSON());
   return r.continue()
  });
  const shot=async label=>{if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+label+'.png'})};
  const scan=async code=>{
   await p.click('nav [data-tab="2"]');await p.click('.scan-start button');
   await p.setInputFiles('#scan-photo','tests/fixtures/'+code+'.png');
  };
  await p.goto(url);await p.locator('#launch').waitFor({state:'detached'});
  await scan('4600494223013');
  await p.waitForSelector('.product-card img');
  assert.equal(await p.textContent('.product-card h2'),'Adrenaline Rush');
  assert.equal(await p.textContent('.product-cat'),'Энергетики');
  assert.match(await p.getAttribute('.product-card a','href'),/4600494223013$/);
  await shot('adrenaline');
  await p.click('[data-grade=A]');await p.click('#send');
  await p.waitForSelector('.tile');
  await scan('4690363226269');
  await p.waitForSelector('#suggest-product');
  assert.equal(await p.innerText('#scan-read strong'),'4690363226269');
  await shot('unknown');
  await p.click('#suggest-product');
  assert(await p.locator('#package-request button').isDisabled());
  const sample=await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=600;c.height=460;
   const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
   ctx.font='bold 54px Arial';ctx.fillStyle='black';ctx.fillText('TEST DRINK',80,185);
   ctx.fillText('ЛИМОНАД',90,276);
   return c.toDataURL('image/png').split(',')[1]
  });
  await p.setInputFiles('#package-request input',{name:'sample.png',mimeType:'image/png',buffer:Buffer.from(sample,'base64')});
  await p.waitForSelector('#package-request button:enabled');
  assert.equal(calls.filter(r=>r.args?.op==='suggest').length,0);
  await p.click('#package-request button');await p.getByText('Заявка отправлена.',{exact:false}).waitFor();
  const suggestions=calls.filter(r=>r.args?.op==='suggest');
  assert.equal(suggestions.length,1);
  assert.equal(suggestions[0].args.code,'4690363226269');
  assert(suggestions[0].args.image.startsWith('/9j/'));
  assert.equal(suggestions[0].args.consent,true);
  await p.click('#scanner .dismiss');await p.click('nav [data-tab="3"]');await p.click('#catalogue-queue');
  await p.waitForSelector('.drink-review img');
  await p.click('[data-read]');
  await p.waitForSelector('[data-read]:enabled',{timeout:35000});
  const read=await p.inputValue('.drink-review input');
  assert.match(read,/TEST|ЛИМОНАД/i,JSON.stringify({errors,read,notice:await p.innerText('.drink-review [role=status]')}));
  await p.fill('.drink-review input','Тестовый лимонад');await p.selectOption('.drink-review select',{label:'Газированные напитки'});
  await p.click('.drink-review .primary');await p.getByText('Все заявки рассмотрены.').waitFor();
  await scan('4690363226269');await p.waitForSelector('.product-card');
  assert.equal(await p.textContent('.product-card h2'),'Тестовый лимонад');
  assert.equal(await p.locator('.product-card a').count(),0);
  assert.match(await p.innerText('.product-card'),/Каталог UDTL/);
  await p.click('[data-grade=B]');await p.click('#send');await p.waitForSelector('.tile');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan('4690363226269');await p.waitForSelector('.product-card');
  assert.equal(await p.textContent('.product-card h2'),'Тестовый лимонад');
  assert.deepEqual(errors,[]);
  console.log('PASS isolated mobile scan, OFF sample, missing GTIN, consent, local OCR, moderator approval, rescan, save and reload')
 }catch(e){for(const p of browser.contexts().flatMap(c=>c.pages()))console.error((await p.locator('body').innerText()).slice(-540));console.error(e);throw e}finally{await browser.close();app.close()}
}
run().catch(()=>process.exitCode=1)
