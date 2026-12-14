// Mocked browser regression; no production writes. Run: node tests/text-reviews.cjs
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,other}=require('./ratings.cjs');
const initial={...other,grade:'A',body:'Первый отзыв'};
const reviewId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

async function openDrink(page){
 await page.click('[data-cat]');
 await page.click('main [data-item]');
}
async function check(browser,width){
 const {page:p,errors,tab}=await openPage(browser,width,[initial],{textOnlyReviews:true});
 await openDrink(p);
 assert.equal(await p.textContent('.drink-info .line b'),'80 из 100');
 await p.click('#edit');
 assert.equal(await p.locator('.upload,#file,#camera').count(),0);
 assert.equal(await p.locator('.editor-fields').isVisible(),false);
 await p.locator('#body').fill('Новый отзыв без фото');
 await p.click('[data-grade=S]');
 await p.click('#send');
 await p.waitForSelector('.drink-info .line b');
 assert.equal(await p.textContent('.drink-info .line b'),'90 из 100');
 assert.match(await p.textContent('.drink-info'),/2 оценки/);
 assert.equal(await p.locator('.review').count(),2);
 assert.equal(await p.getAttribute('.drink-main img','data-photo'),initial.image);
 const own=p.locator('.review').filter({hasText:'Новый отзыв без фото'});
 assert.equal(await own.locator('.picture').count(),0);
 assert.equal(await own.locator('.votes').getAttribute('data-review'),reviewId);
 assert.equal(await p.locator('.review').filter({hasText:'Первый отзыв'}).locator('.votes').getAttribute('data-review'),initial.image);
 assert.equal(await p.evaluate(()=>window.lastPhoto),null);
 assert.equal(await p.evaluate(()=>window.lastArgs.textOnly),true);
 await own.locator('.more').waitFor();
 await own.locator('.more').click();
 await own.locator('.palette button').first().click();
 await own.locator('.actions [aria-pressed=true]').waitFor();
 await p.click('#edit');
 assert.equal(await p.locator('.upload').count(),0);
 await p.click('[data-grade=B]');
 await p.locator('#body').fill('Изменил оценку');
 await p.click('#send');
 await p.waitForSelector('.drink-info .line b');
 assert.equal(await p.textContent('.drink-info .line b'),'70 из 100');
 assert.match(await p.textContent('.drink-info'),/2 оценки/);
 assert.equal(await p.locator('.review').count(),2);
 assert.equal(await p.locator('.review').filter({hasText:'Изменил оценку'}).locator('.votes').getAttribute('data-review'),reviewId);
 assert.equal(await p.getAttribute('.drink-main img','data-photo'),initial.image);
 assert.equal(await p.evaluate(id=>window.photoCalls.includes(id),reviewId),false);
 p.once('dialog',d=>d.accept());
 await p.click('#delete-review');
 await p.waitForFunction(()=>document.querySelectorAll('.review').length===1);
 assert.equal(await p.textContent('.drink-info .line b'),'70 из 100');
 assert.match(await p.textContent('.drink-info'),/2 оценки/);
 await tab(2);
 assert.equal(await p.locator('.upload').count(),1,'New catalogue entry still requires a photo');
 assert.deepEqual(errors,[]);
 await p.close();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  for(const width of [320,390,900])await check(browser,width);
  const {page:p}=await openPage(browser,390,[initial]);
  await openDrink(p);
  await p.click('#edit');
  assert.equal(await p.locator('.upload').count(),1);
  await p.close();
  console.log('PASS text-only reviews, scores, review identity, existing cover, compatibility');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
