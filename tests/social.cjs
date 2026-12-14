// Two isolated browser sessions sharing a disposable PostgreSQL database.
// Only the pre-existing login and catalogue APIs are mocked.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {fixture}=require('./social-db.cjs');
const {openPage,tea}=require('./ratings.cjs');
async function exercise({a,b,empty}){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const owner=[{...tea,body:'Вкусно'}],viewer=[{...owner[0],author:'other',nick:'Ира'}];
  await a.set({...empty,entries20:owner,avatar:'f'.repeat(36)});
  await b.set({...empty,entries20:viewer});
  async function connect(account,width,rows){
   const {page,tab,errors}=await openPage(browser,width,rows);
   await page.exposeFunction('socialRPC',account.rpc);
   await page.reload();await tab(3);await page.waitForSelector('#copy-code');
   const code=(await page.textContent('#copy-code')).replace(/\D/g,'');
   const refresh=async()=>{await tab(3);await page.waitForSelector('#copy-code')};
   const requests=async()=>{await refresh();await page.click('[data-requests="1"]')};
   return {page,errors,code,refresh,requests,tab}
  }
  const first=await connect(a,390,owner),second=await connect(b,320,viewer);
  const x=first.page,y=second.page;
  assert.notEqual(first.code,second.code);
  await x.click('#find-friends');await x.fill('#people-query',second.code);
  await x.click('.id-search button');
  await x.click('[data-social=request]');await x.waitForSelector('[data-social=cancel]');
  await x.click('#people-back');await first.requests();
  assert.equal(await x.locator('[data-friend],[data-social=accept]').count(),0);
  await second.requests();await y.click('[data-social=accept]');
  await y.waitForSelector('[data-friend]');
  await first.refresh();await x.waitForSelector('[data-friend]');
  await x.click('[data-friend]');await x.waitForSelector('#unfriend');
  assert.match(await x.textContent('#peer'),/пока нет оценок/);
  // Resolve a friend's review on the very first tap, before any friend-page cache.
  await second.tab(0);await y.click('[data-cat="Чай"]');await y.click('.tile');
  await y.click('.byline .author-link');await y.waitForSelector('#member-profile .view-account');
  assert.equal((await y.textContent('#member-profile .user-code')).replace(/\D/g,''),first.code);
  await y.click('#member-profile .view-account');await y.waitForSelector('#peer .mine-row');
  await y.click('#friends-back');await y.waitForSelector('.review');
  await second.tab(3);await y.click('[data-friend]');await y.waitForSelector('.mine-row');
  assert.deepEqual(await y.locator('#peer .stats b').allTextContents(),['1','1','1']);
  assert.equal(await y.locator('#peer img.avatar').count(),1);
  await y.click('[data-peer-grade=A]');await y.click('.mine-row');await y.click('#to-friend');
  await y.waitForSelector('[data-peer-grade=A][aria-pressed=true]');
  await y.reload();await second.refresh();await y.click('[data-friend]');
  y.once('dialog',d=>d.dismiss());await y.click('#unfriend');
  y.once('dialog',d=>d.accept());await y.click('#unfriend');
  await y.waitForSelector('#friends-start');await first.refresh();await x.waitForSelector('#friends-start');
  assert.deepEqual([...first.errors,...second.errors],[]);
  console.log('PASS Chromium + PostgreSQL: same name, no ratings, pending, accept, both profiles, ratings, return, reload and unfriend')
 }finally{await browser.close()}
}
fixture(exercise).catch(e=>{console.error(e.message.slice(0,480),e.stack?.split('\n').slice(-5));process.exitCode=1});
