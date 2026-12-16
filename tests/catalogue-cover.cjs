// Headless checks use a disposable HTTP listener, no real accounts and no third-party requests.
const {chromium}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const {once}=require('node:events');
async function run(){
 const app=await createStage();
 app.listen(0,'127.0.0.1');await once(app,'listening');
 const url='http://127.0.0.1:'+app.address().port;
 let browser;
 try{
  const unexpected=[],errors=[];
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  async function visit(width){
   const p=await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce'});
   p.setDefaultTimeout(12000);
   await p.route(/^https?:/,r=>{
    const to=new URL(r.request().url());
    if(to.origin!==url){unexpected.push(to.origin);return r.abort()}
    return r.continue()
   });
   p.on('response',resp=>{if(resp.status()>=400)errors.push([resp.url(),resp.status()])});
   p.on('pageerror',err=>errors.push(err.message));
   p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,200))});
   await p.goto(url);await p.locator('#launch').waitFor({state:'detached'});
   await p.waitForSelector('[data-overview]');
   assert.equal(await p.innerText('#stage-mark'),'ТЕСТ');
   assert(await p.locator('#stage-mark').isVisible());
   return p
  }
  const first=await visit(360);
  try{
   await first.click('nav [data-tab="2"]');await first.click('.scan-start button');
   await first.setInputFiles('#scan-photo','tests/fixtures/4680232932629.png');
   await first.waitForSelector('.product-card .cover-invite');
   assert.match(await first.innerText('.product-card h2'),/Лайм-юдзу/i);
   await first.fill('#body','Черновик');await first.click('.cover-invite button');
   await first.click('#cover-dialog .dismiss');
   assert.equal(await first.inputValue('#body'),'Черновик');
   await first.click('[data-grade=S]');assert.equal(await first.locator('.taste-panel').count(),0);
   await first.click('#send');
   await first.waitForSelector('.tile');
   const tile=first.locator('.tile').filter({hasText:'Лайм-юдзу'});
   await tile.click();await first.waitForSelector('.drink-main .cover-invite');
   const before=await first.getAttribute('.drink-main img','src');
   assert.equal(Buffer.from(before.split(',')[1],'base64').subarray(6,13).toString(),'UDTL59:');
   if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/ask.png'});
   await first.click('.cover-invite button');
   await first.setInputFiles('#cover-dialog input',{name:'bad.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')});
   await first.getByText(/Не удалось открыть снимок/).waitFor();
   await first.setInputFiles('#cover-dialog input','tests/fixtures/catalogue/4600494223013.jpg');
   await first.click('.publish-cover');await first.waitForSelector('.cover-thanks');
   assert.match(await first.innerText('.cover-thanks'),/50 XP/);
   assert.match(await first.innerText('.cover-thanks'),/Спасибо за фото/);
   assert.match(await first.innerText('.cover-thanks'),/за первое фото/);
   assert.equal(await first.locator('.cover-invite').count(),0);
   if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/thanks.png'});
   const src=await first.getAttribute('.drink-main img','src');
   await first.reload();await first.locator('#launch').waitFor({state:'detached'});
   await first.click('nav [data-tab="3"]');await first.click('#xp-profile');await first.click('#xp-ledger summary');
   assert.match(await first.innerText('#xp-ledger'),/Фото для каталога/);
   await first.click('nav [data-tab="0"]');await first.locator('[data-cat]').filter({hasText:'Энергетики'}).first().click();
   await first.waitForFunction(src=>[...document.querySelectorAll('.tile img')].some(img=>img.src===src),src);
   await tile.click();
   await first.getByText('Фото участника UDTL').waitFor();
   assert.equal(await first.locator('.cover-invite').count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
   console.log('PASS scanner, existing card, camera preview, thanks, XP and persistent cover')
  }catch(e){console.error(errors,await first.locator('main').innerText().then(x=>x.slice(0,320)));throw e}
 }finally{if(browser)await browser.close();app.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
