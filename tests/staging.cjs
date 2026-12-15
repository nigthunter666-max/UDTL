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
  const barcode=await fetch(url+'/_stage/mango.png');
  assert.equal(barcode.headers.get('content-type'),'image/png');
  assert.deepEqual(Buffer.from(await barcode.arrayBuffer()),fs.readFileSync('tests/fixtures/ean13.png'));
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
  const first=await visit(375);
  const lookups=[];
  first.on('request',req=>{
   if(req.url()===url+'/_stage/fn'&&req.postDataJSON().name==='drink-barcode')lookups.push(req.postDataJSON().args.op)
  });
  await first.click('nav [data-tab="2"]');await first.click('.scan-start button');
  await first.setInputFiles('#scan-photo','tests/fixtures/upca.png');
  await first.getByText(/Товара пока нет в каталоге/).waitFor();
  assert.equal(await first.innerText('#scan-read strong'),'036000291452');
  assert.ok(lookups.includes('lookup'));
  lookups.length=0;
  assert(await first.locator('#scan-action').isHidden());
  await first.click('#scanner .dismiss');await first.click('nav [data-tab="0"]');
  assert.deepEqual(await first.locator('[data-rank-view]').allTextContents(),['Категории','Напитки','Лента']);
  await first.click('[data-rank-view=friends]');
  await first.waitForSelector('.feed-card .feed-rating');
  await first.waitForFunction(()=>document.querySelector('.feed-rating img')?.naturalWidth>0);
  if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/stage.png'});
  const card=first.locator('.feed-card').filter({hasText:'С лёгкой горчинкой.'});
  const review=await card.locator('.votes').getAttribute('data-review');
  const thread=first.locator('.votes[data-review="'+review+'"]');
  const heart=thread.locator('.actions button[aria-label^="Нравится"]');
  const comment='А я добавляю веточку мяты.';
  const posted=thread.locator('.comment p').filter({hasText:comment});
  await heart.click();
  await thread.locator('.actions [aria-pressed=true]').waitFor();
  await thread.locator('.chat').click();
  await thread.locator('.comment').nth(1).waitFor();
  await thread.locator('textarea').fill(comment);
  await first.click('#feed-refresh');
  await first.waitForSelector('#feed-refresh:enabled');
  assert.equal(await thread.locator('textarea:visible').inputValue(),comment);
  await thread.locator('form button').click();
  assert.equal(await first.locator('#scanner').count(),0);
  await posted.waitFor();
  await card.evaluate(el=>el.scrollIntoView({block:'center'}));
  if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/discussion.png'});
  await card.locator('.feed-rating').click();
  await first.waitForSelector('#to-activity');
  assert.equal(await heart.getAttribute('aria-pressed'),'true');
  await thread.locator('.chat').click();
  await posted.waitFor();
  await first.click('#to-activity');
  await card.waitFor();
  await posted.waitFor();
  await first.reload();await first.locator('#launch').waitFor({state:'detached'});
  await first.click('[data-rank-view=friends]');
  await first.click('[data-feed-scope=friends]');
  await card.waitFor();
  assert.equal(await heart.getAttribute('aria-pressed'),'true');
  await thread.locator('.chat').click();
  await posted.waitFor();
  console.log('PASS one persistent discussion in both feeds and the drink page, including a draft during refresh');
  const profile=async p=>{await p.click('nav [data-tab="3"]');await p.waitForSelector('#activity-open');return p.textContent('.identity strong')};
  assert.equal(await profile(first),'Саша');
  await first.click('#settings');await first.fill('#name','Тестовый профиль');await first.click('#send');
  await first.waitForSelector('#settings');await first.reload();await first.locator('#launch').waitFor({state:'detached'});
  assert.equal(await profile(first),'Тестовый профиль');
  // The account comes with an old review. Use the real staging save,
  // then remove the browser's grade history to verify server-side persistence.
  const balance=()=>first.textContent('#achievements .level-line span');
  assert.equal(await balance(),'0 XP');
  const medals=await first.textContent('#achievements .level-link span');
  await first.click('[data-library=history]');
  await first.locator('.mine-row').filter({hasText:'Манго и лайм'}).click();
  await require('./scan.cjs').edit(first);
  await first.waitForFunction(()=>document.querySelector('.product-card img')?.naturalWidth>0);
  if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/edit.png'});
  assert.equal(await first.locator('#tier-reward span,#review-reward:visible').count(),0);
  let saves=0;
  first.on('request',req=>{
   if(req.url()===url+'/_stage/rpc'&&req.postDataJSON().args?.op==='save')saves++
  });
  await first.click('#send');await first.waitForSelector('#edit');
  assert.equal(await first.textContent('#toast'),'Изменений нет');
  assert.equal(saves,0);
  await require('./scan.cjs').edit(first);await first.click('[data-grade=B]');
  await first.fill('#body','Попробовал ещё раз. Стало меньше сахара.');
  await first.click('#send');await first.waitForSelector('#edit');
  assert.equal(saves,1);
  assert.equal(await first.locator('#xp-notice').count(),0);
  await profile(first);assert.equal(await balance(),'0 XP');
  await first.evaluate(()=>localStorage.removeItem('udtl-library-v1:staging-user'));
  await first.reload();await first.locator('#launch').waitFor({state:'detached'});
  await profile(first);assert.equal(await balance(),'0 XP');
  assert.equal(await first.textContent('#achievements .level-link span'),medals);
  await first.click('[data-library=history]');
  await first.locator('.mine-row').filter({hasText:'Манго и лайм'}).first().click();
  await require('./scan.cjs').edit(first);
  assert.equal(await first.inputValue('#body'),'Попробовал ещё раз. Стало меньше сахара.');
  assert.equal(await first.getAttribute('[data-grade=B]','aria-pressed'),'true');
  assert.deepEqual(lookups,[],'comments and edits must not contact the barcode service');
  console.log('PASS comments and edits without scanning, unchanged repost skipped, actual edit retained, no XP after reload without local history');
  await first.click('#to-drink');
  const old=await first.getAttribute('.review .votes','data-review');
  await first.click('.review .actions button[aria-label^="Нравится"]');
  await first.waitForSelector('.review .actions [aria-pressed=true]');
  await first.click('.review .chat');
  await first.fill('.review .votes textarea','Проверка удаления обсуждения');
  await first.click('.review .votes form button');
  await first.waitForSelector('.review .comment');
  const rpc=(name,args)=>first.evaluate(async({name,args})=>
    (await window.supabase.createClient().rpc(name,args)).data,{name,args});
  const comments=id=>rpc('udtl_discuss26',{op:'list',ids:[id]});
  assert.equal((await comments(old)).total,1);
  first.once('dialog',d=>d.accept());await first.click('#delete-review');
  await first.locator('#delete-review').waitFor({state:'detached'});
  await first.reload();await first.locator('#launch').waitFor({state:'detached'});
  const snap=await rpc('udtl_xp57',{op:'get',args:{}});
  assert(!snap.entries20.some(r=>r.image===old||r.name==='Манго и лайм'));
  assert.equal((await comments(old)).total,0);
  assert.deepEqual(await rpc('udtl_discuss26',{op:'stats',ids:[old]}),{});
  assert((await comments(review)).items.some(r=>r.body===comment));
  assert((await rpc('udtl_discuss26',{op:'stats',ids:[review]}))[review].mine);
  await first.click('nav [data-tab="2"]');await first.click('.scan-start button');
  await require('./scan.cjs').scan(first);
  assert.equal(await first.textContent('.product-card h2'),'Манго и лайм');
  assert.equal(await first.inputValue('#body'),'');
  await first.click('[data-grade=S]');await first.fill('#body','Совсем новый отзыв');
  await first.click('#send');await first.click('.tile[title="Манго и лайм"]');
  assert.notEqual(await first.getAttribute('.review .votes','data-review'),old);
  assert.equal(await first.textContent('.chat'),'0');
  assert.equal(await first.locator('.actions [aria-pressed=true]').count(),0);
  assert.equal(await first.textContent('.line b'),'100 из 100');
  console.log('PASS deleted final rating and thread across reload, kept unrelated discussion, rescanned GTIN, clean re-rating');
  await profile(first);await first.click('[data-library=history]');
  await first.locator('.mine-row').filter({hasText:'Колд-брю'}).click();
  assert.equal(await first.textContent('.line b'),'64 из 100');
  const creator=await first.getAttribute('.post-body .votes','data-review');
  assert.equal((await comments(creator)).total,1);
  first.once('dialog',d=>d.accept());await first.click('#delete-review');
  await first.locator('#delete-review').waitFor({state:'detached'});
  assert.equal(await first.textContent('.line b'),'60 из 100');
  assert.match(await first.textContent('.drink-info'),/4 оценки/);
  assert.equal((await comments(creator)).total,0);
  assert.equal(await first.locator('.review').count(),1);
  assert.match(await first.textContent('.review'),/с молоком/);
  console.log('PASS shared drink retained, original author and discussion gone, score now based on four remaining votes');
  const second=await visit(320);assert.equal(await profile(second),'Саша');
  await second.click('#requests-shortcut');await second.waitForSelector('[data-social=accept]');
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  console.log('PASS isolated server, no external traffic, photos, feed, two independent sessions and retained test data')
 }finally{await browser?.close();app.closeAllConnections();app.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
