const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,xpTea,other}=require('./ratings.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const {page,tab,errors}=await openPage(browser,360,[xpTea,other]);
  async function balance(amount){
   await tab(3);await page.click('#xp-profile');
   assert.equal(await page.textContent('.xp-balance b'),amount+' XP');
   assert.equal(await page.locator('.xp-sum').filter({hasText:'Бонус'}).count(),amount===160?1:0)
  }
  await balance(60);
  await page.addInitScript(()=>window.mockXPBonus=100);
  for(let i=0;i<2;i++){
   await page.reload();await page.waitForSelector('[data-cat]');
   await page.locator('#launch').waitFor({state:'detached'});
   await balance(160)
  }
  assert.deepEqual(errors,[]);
  console.log('PASS 60 + 100 XP after two reloads')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
