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
  const member=url+'/?as=participant';
  async function visit(width,entry=url){
   const p=await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce'});
   p.setDefaultTimeout(12000);
   await p.route(/^https?:/,r=>{
    const to=new URL(r.request().url());
    if(to.pathname.startsWith('/studio/'))unexpected.push(to.pathname);
    if(to.origin!==url){unexpected.push(to.origin);return r.abort()}
    return r.continue()
   });
   p.on('response',resp=>{if(resp.status()>=400)errors.push([resp.url(),resp.status()])});
   p.on('pageerror',err=>errors.push(err.message));
   p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,200))});
   await p.goto(entry);await p.locator('#launch').waitFor({state:'detached'});
   await p.waitForSelector('[data-overview]');
   assert.equal(await p.innerText('#stage-mark'),'ТЕСТ');
   assert(await p.locator('#stage-mark').isVisible());
   return p
  }
  const live=await visit(390);
  await live.emulateMedia({reducedMotion:'no-preference'});
  await live.click('nav [data-tab="2"]');
  const beam=live.locator('.scan-beam');
  assert.equal(await beam.evaluate(e=>e.getAnimations()[0]?.effect.getTiming().iterations===Infinity),true);
  await live.click('.scan-toggle');
  assert.equal(await beam.evaluate(e=>e.getAnimations()[0]?.playState),'paused');
  await live.click('.scan-toggle');
  assert.equal(await beam.evaluate(e=>e.getAnimations()[0]?.playState),'running');
  await live.evaluate(()=>{
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
   canvas.width=640;canvas.height=360;
   navigator.mediaDevices.getUserMedia=async()=>{
    const stream=canvas.captureStream(12);
    window.testTrack=stream.getVideoTracks()[0];
    ctx.fillStyle='#515769';ctx.fillRect(0,0,640,360);
    return stream
   }
  });
  await live.click('.scan-start .scan-button');
  await live.waitForSelector('#scan-view.live');
  const laser=live.locator('.scan-laser');
  assert.equal(await laser.evaluate(e=>e.getAnimations()[0]?.playState),'running');
  assert.equal(await beam.evaluate(e=>e.getAnimations()[0]?.playState),'paused');
  await live.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await laser.evaluate(e=>e.getAnimations().length),0);
  assert.equal(await beam.evaluate(e=>e.getAnimations().length),0);
  await live.emulateMedia({reducedMotion:'no-preference'});
  await live.setInputFiles('#scan-photo','tests/fixtures/upca.png');
  await live.waitForSelector('#scan-read');
  assert.equal(await laser.evaluate(e=>e.getAnimations().length),0);
  assert.equal(await live.evaluate(()=>window.testTrack.readyState),'ended');
  await live.click('#scanner .dismiss');await live.waitForSelector('#scanner',{state:'detached'});
  assert.equal(await beam.evaluate(e=>e.getAnimations()[0]?.playState),'running');
  await live.close();
  console.log('PASS scanner animation, pause, reduced motion and track shutdown on recognition');
  const shot='tests/fixtures/catalogue/4600494223013.jpg';
  const owner=await visit(320);
  await owner.click('nav [data-tab="2"]');await owner.click('.scan-start .scan-button');
  await owner.setInputFiles('#scan-photo','tests/fixtures/4680232932629.png');
  await owner.click('.product-card .cover-invite button');
  await owner.setInputFiles('#cover-gallery',shot);
  await owner.waitForSelector('.publish-cover');
  assert.equal(await owner.innerText('.publish-cover'),'Опубликовать фото');
  assert.match(await owner.innerText('#cover-dialog small'),/сразу увидят/);
  assert(await owner.locator('#cover-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  const photo=await owner.getAttribute('#cover-dialog img','src');
  if(process.env.CAPTURE)await owner.screenshot({path:process.env.CAPTURE+'/owner-preview.png'});
  const submissions=[];
  owner.on('request',req=>{
   if(req.url()===url+'/_stage/fn'&&req.postDataJSON().args.op==='submit_cover')submissions.push(req.postDataJSON().args)
  });
  await owner.locator('.publish-cover').evaluate(b=>{b.click();b.click()});
  await owner.getByText('Фото участника UDTL').waitFor();
  assert.equal(await owner.getAttribute('.product-card img','src'),photo);
  assert.equal(await owner.locator('.cover-invite').count(),0);
  assert.match(await owner.innerText('#toast'),/Фото опубликовано · \+50 XP/);
  assert(await owner.locator('#toast').evaluate(n=>n.getBoundingClientRect().bottom<=document.querySelector('#send').getBoundingClientRect().top));
  assert.equal(submissions.length,1);
  assert.deepEqual(Object.keys(submissions[0]).sort(),['code','op','photo']);
  if(process.env.CAPTURE)await owner.screenshot({path:process.env.CAPTURE+'/owner-published.png'});
  await owner.click('nav [data-tab="3"]');await owner.click('[data-pane=awards]');await owner.click('#xp-profile');await owner.click('#xp-ledger summary');
  assert.match(await owner.innerText('#xp-ledger'),/Фото для каталога/);
  await owner.click('nav [data-tab="3"]');await owner.click('[data-pane=overview]');await owner.click('#cover-queue');
  await owner.getByText(/Нет фото на проверке/).waitFor();
  await owner.close();
  console.log('PASS immediate owner photo, one request, updated XP and empty moderation queue');
  const first=await visit(360,member);
  try{
   const sends=[],images=[];
   first.on('request',req=>{
    if(req.url()===url+'/_stage/fn'&&req.postDataJSON().args.op==='submit_cover'){
     const {code,photo}=req.postDataJSON().args;sends.push(code);images.push('data:image/jpeg;base64,'+photo)
    }
   });
   first.on('dialog',d=>d.accept());
   await first.click('nav [data-tab="2"]');await first.click('.scan-start button');
   await first.setInputFiles('#scan-photo','tests/fixtures/4680232932629.png');
   await first.waitForSelector('.product-card .cover-invite');
   assert.match(await first.innerText('.product-card h2'),/Лайм-юдзу/i);
   await first.fill('#body','Черновик');await first.click('.cover-invite button');
   assert.equal(await first.getAttribute('#cover-camera','capture'),'environment');
   assert.equal(await first.getAttribute('#cover-gallery','capture'),null);
   const control=first.getByRole('switch',{name:'Коррекция света'}),preview=first.locator('#cover-dialog img');
   assert(await control.isHidden());
   const camera=async()=>{
    await first.setInputFiles('#cover-camera',shot);
    await control.waitFor();
    assert(await control.isChecked());
    assert(await first.locator('#cover-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    return preview.getAttribute('src')
   };
   const corrected=await camera();
   if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/light.png'});
   await first.click('#cover-dialog .photo-light');
   assert(!await control.isChecked());
   const original=await preview.getAttribute('src');
   assert.notEqual(corrected,original);
   await first.click('#cover-dialog .photo-light');
   assert.equal(await preview.getAttribute('src'),corrected);
   // A gallery selection after a camera shot must reset the toggle and payload.
   await first.setInputFiles('#cover-gallery',shot);
   await preview.waitFor();
   assert(await control.isHidden());
   assert.equal(await preview.getAttribute('src'),original);
   await first.click('#cover-dialog .dismiss');
   assert.equal(sends.length,0);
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
   await first.setInputFiles('#cover-gallery',{name:'bad.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')});
   await first.getByText(/Не удалось открыть снимок/).waitFor();
   const pick=async()=>{
    const [chooser]=await Promise.all([first.waitForEvent('filechooser'),first.getByRole('button',{name:'Галерея',exact:true}).click()]);
    assert.equal(await chooser.element().getAttribute('id'),'cover-gallery');
    await chooser.setFiles(shot);
    await first.waitForSelector('#cover-dialog img');
    assert.equal(await first.textContent('.publish-cover'),'Отправить на модерацию');
   };
   await pick();
   assert(await control.isHidden());
   assert.equal(await preview.getAttribute('src'),original);
   assert.equal(sends.length,0);
   if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/preview.png'});
   await first.locator('.publish-cover').evaluate(b=>{b.click();b.click()});
   await first.waitForSelector('.cover-invite.pending');
   assert.deepEqual(sends,['04680232932629']);
   assert.deepEqual(images,[original]);
   assert.equal(await first.getAttribute('.drink-main img','src'),before);
   const reopen=async()=>{
    await first.goto(member);await first.locator('#launch').waitFor({state:'detached'});
    await first.locator('[data-cat]').filter({hasText:'Энергетики'}).first().click();await tile.click()
   };
   await reopen();await first.waitForSelector('.cover-invite.pending');
   assert.equal(await first.locator('.cover-invite button').count(),0);
   if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/pending.png'});
   await first.click('nav [data-tab="3"]');
   assert.equal(await first.locator('#cover-queue').count(),0);
   await first.click('[data-pane=awards]');await first.click('#xp-profile');await first.click('#xp-ledger summary');
   assert.doesNotMatch(await first.innerText('#xp-ledger'),/Фото для каталога/);
   const review=async action=>{
    await first.goto(url);await first.locator('#launch').waitFor({state:'detached'});
    await first.click('nav [data-tab="3"]');
    await first.getByText('На проверке · 1').waitFor();
    assert.equal(await first.innerText('[data-count=photos]'),'1');
    await first.click('#cover-queue');
    await first.waitForSelector('#cover-list img');
    assert.match(await first.innerText('#cover-list'),/Лайм-юдзу/i);
    if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/queue.png'});
    await first.click('#cover-list [data-'+action+']');
    if(action==='reject'){
     assert(await first.isDisabled('#reject-confirm'));
     await first.click('#reject-cover .dismiss');
     await first.waitForSelector('#reject-cover',{state:'detached'});
     await first.click('#cover-list [data-reject]');
     await first.click('[data-reason="wrong"]');
     await first.click('#reject-confirm')
    }
    await first.getByText(/Нет фото на проверке/).waitFor()
   };
   await review('reject');
   await first.goto(member);await first.locator('#launch').waitFor({state:'detached'});
   await first.click('nav [data-tab="3"]');
   await first.waitForSelector('#photo-notices b:visible');
   await first.click('#photo-notices');
   await first.getByText(/Другой напиток или вкус/).waitFor();
   await reopen();await first.click('.cover-invite button');
   assert.equal(await camera(),corrected);await first.click('.publish-cover');
   await first.waitForSelector('.cover-invite.pending');
   await review('approve');
   await reopen();await first.getByText('Фото участника UDTL').waitFor();
   const src=await first.getAttribute('.drink-main img','src');
   assert.notEqual(src,before);
   assert.deepEqual(images,[original,corrected]);
   assert.equal(src,corrected);
   assert.equal(await first.locator('.drink-main img').evaluate(img=>getComputedStyle(img).maskImage),'none');
   await first.reload();await first.locator('#launch').waitFor({state:'detached'});
   await first.click('nav [data-tab="3"]');
   await first.waitForSelector('#photo-notices b:visible');
   assert.equal(await first.innerText('#photo-notices b'),'1');
   await first.click('#photo-notices');
   await first.getByText('Фото одобрено · +50 XP').waitFor();
   assert(await first.locator('.photo-event').first().evaluate(n=>n.querySelector('h2').clientWidth>200));
   await first.click('#notices-back');await first.click('[data-pane=awards]');await first.click('#xp-profile');await first.click('#xp-ledger summary');
   assert.match(await first.innerText('#xp-ledger'),/Фото для каталога/);
   await first.click('nav [data-tab="0"]');await first.locator('[data-cat]').filter({hasText:'Энергетики'}).first().click();
   await first.waitForFunction(src=>[...document.querySelectorAll('.tile img')].some(img=>img.src===src),src);
   await tile.click();
   await first.getByText('Фото участника UDTL').waitFor();
   assert.equal(await first.getAttribute('.drink-main img','src'),corrected);
   assert.equal(await first.locator('.cover-invite,.photo-light').count(),0);
   assert.equal(await first.locator('.replace-cover').count(),0);
   await first.goto(url);await first.locator('#launch').waitFor({state:'detached'});
   await first.click('nav [data-tab="3"]');await first.getByText('Все заявки рассмотрены').waitFor();
   await first.click('#published-covers');await first.click('.published-shot .replace-cover');
   await first.setInputFiles('#cover-gallery',shot);
   const replacements=[];
   first.on('request',req=>{
    if(req.url()===url+'/_stage/fn'&&req.postDataJSON().args.op==='replace_cover')replacements.push(req.postDataJSON().args)
   });
   await first.locator('.publish-cover:visible').evaluate(b=>{b.click();b.click()});
   await first.waitForSelector('#cover-dialog',{state:'detached'});
   assert.equal(replacements.length,1);
   assert.equal(await first.getAttribute('.published-shot img','src'),original);
   await reopen();await first.getByText('Фото участника UDTL').waitFor();
   assert.equal(await first.getAttribute('.drink-main img','src'),original);
   await first.goto(url+'/?demo=moderation#profile');
   await first.getByText('На проверке · 5').waitFor();
   assert.deepEqual(await first.locator('#mod-center [data-count]').allTextContents(),['1','1','1','1','1']);
   await first.click('#telegram-test');
   await first.waitForSelector('#telegram-preview .telegram-sample');
   assert.equal(await first.locator('.telegram-sample').count(),5);
   await first.click('#telegram-preview .dismiss');
   await first.goto(member+'&demo=moderation#profile');
   await first.waitForSelector('#photo-notices');
   assert.equal(await first.locator('#mod-center,#telegram-test').count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
   console.log('PASS camera-only light correction, cancel, unmodified gallery preview, pending privacy, rejection, approval, XP and persistent cover')
  }catch(e){console.error(errors,await first.locator('main').innerText().then(x=>x.slice(0,320)));throw e}
 }finally{if(browser)await browser.close();app.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
