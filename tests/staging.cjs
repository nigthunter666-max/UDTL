// Headless checks use a disposable HTTP listener, no real accounts and no third-party requests.
const {chromium}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {once}=require('node:events');
async function run(){
 const app=await createStage();
 app.listen(0,'127.0.0.1');await once(app,'listening');
 const url='http://127.0.0.1:'+app.address().port;
 let browser;
 try{
  const page=fs.readFileSync('index.html','utf8');
  const version=page.match(/name="udtl-version" content="([\d.]+)"/)[1];
  assert.equal(JSON.parse(fs.readFileSync('manifest.webmanifest','utf8')).start_url,'./index.html?v='+version);
  const response=await fetch(url),html=await response.text();
  assert.ok(html.includes('ТЕСТ · '+version));assert.ok(!page.includes('X-UDTL-Test'));
  assert.doesNotMatch(html,/supabase\.co|sb_publishable_|telegram\.org|github\.io/);
  assert.match(response.headers.get('content-security-policy'),/connect-src 'self' blob: data:;/);
  for(const name of ['/tools/build-demo.cjs','/.git/config','/supabase/config.toml','/test.html','/beta.html','/promo.html'])
   assert.equal((await fetch(url+name)).status,404);
  assert.equal((await fetch(url+'/_stage/rpc',{method:'POST'})).status,403);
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
   assert.match(await p.textContent('#buildTag'),/ТЕСТ/);
   return p
  }
  const first=await visit(375);
  await first.click('[data-rank-view=friends]');
  await first.waitForSelector('.feed-card .feed-rating');
  await first.waitForFunction(()=>document.querySelector('.feed-rating img')?.naturalWidth>0);
  if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/stage.png'});
  const profile=async p=>{await p.click('nav [data-tab="3"]');await p.waitForSelector('#activity-open');return p.textContent('.identity strong')};
  assert.equal(await profile(first),'Саша');
  await first.click('#settings');await first.fill('#name','Тестовый профиль');await first.click('#send');
  await first.waitForSelector('#settings');await first.reload();await first.locator('#launch').waitFor({state:'detached'});
  assert.equal(await profile(first),'Тестовый профиль');
  const second=await visit(320);assert.equal(await profile(second),'Саша');
  await second.click('#requests-shortcut');await second.waitForSelector('[data-social=accept]');
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  console.log('PASS isolated server, no external traffic, photos, feed, two independent sessions and retained test data')
 }finally{await browser?.close();app.closeAllConnections();app.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
