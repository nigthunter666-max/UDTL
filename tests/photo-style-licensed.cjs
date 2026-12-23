// Optional visual evidence with the repository's licensed Open Food Facts
// fixtures only, as documented in tools/catalogue/README.md. No user photos.
// Local isolated scanner + rating flow. No production service or remote source.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {once}=require('node:events');
const {createHash}=require('node:crypto');
const {createStage}=require('../tools/staging.cjs');
const capture=process.env.CAPTURE,engine=process.env.WEBKIT?'webkit':'chromium';
const reviewed=require('../tools/catalogue/reviewed.json');
const samples=['4600494223013','4602441021116','4601751025876'];
function sha(bytes){return createHash('sha256').update(bytes).digest('hex')}
async function sample(browser,host,code,width,theme){
 const row=reviewed.find(r=>r[0]===code);assert(row,'Exact reviewed OFF package required');
 const orig=fs.readFileSync('tests/fixtures/catalogue/'+code+'.jpg');
 const p=await browser.newPage({viewport:{width,height:844},hasTouch:true,colorScheme:theme,reducedMotion:'reduce'});
 p.setDefaultTimeout(20000);
 const errors=[],remote=[],model=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route(/^https?:/,r=>{
  const u=new URL(r.request().url());if(u.origin!==host){remote.push(u.origin);return r.abort()}
  if(u.pathname.startsWith('/studio/v1/')){model.push(u.pathname);return r.abort()}
  return r.continue()
 });
 await p.goto(host);await p.locator('#launch').waitFor({state:'detached'});
 await p.click('nav [data-tab="2"]');await p.click('.scan-start button');
 await p.setInputFiles('#scan-photo','tests/fixtures/'+code+'.png');
 const editor=p.locator('.product-card'),photo=editor.locator('.cover img');await editor.waitFor();
 await p.waitForFunction(()=>document.querySelector('.product-card .cover.photo-style-ready img')?.naturalWidth>0);
 const title=await editor.locator('h2').textContent();assert.equal(title,row[2]);
 assert.equal(await editor.locator('.product-cat').textContent(),row[1]);
 assert.match(await editor.locator('a').first().getAttribute('href'),new RegExp(code+'$'));
 assert.match(await editor.locator('a').first().textContent(),/Open Food Facts/);
 const source=await photo.getAttribute('src');assert.equal(sha(Buffer.from(source.split(',')[1],'base64')),sha(orig),'Verified original fixture JPEG unchanged');
 const base=capture&&capture+'/'+engine+'-'+theme+'-'+code+'-'+width;
 if(base){
  await p.screenshot({path:base+'-editor-after.png',animations:'disabled'});
  await editor.locator('.picture').evaluate(e=>e.classList.remove('photo-style-ready'));
  await p.screenshot({path:base+'-editor-before.png',animations:'disabled'});
  await editor.locator('.picture').evaluate(e=>e.classList.add('photo-style-ready'))
 }
 await editor.locator('.zoom').click();assert.equal(await p.locator('dialog.viewer img').getAttribute('src'),source);
 await p.locator('dialog.viewer button').click();await p.locator('dialog.viewer').waitFor({state:'detached'});
 // The entire saved mock card has the app's original title, category and
 // actual source credit. This writes only to createStage's ephemeral store.
 await p.click('[data-grade=A]');await p.click('#send');
 await p.waitForSelector('.tile');await p.locator('.tile').filter({hasText:title}).first().click();
 const detail=p.locator('.drink-main');await detail.waitFor();
 await p.waitForFunction(()=>!!document.querySelector('.drink-main .cover.photo-style-ready img')?.naturalWidth);
 const detailCredit=detail.locator('.catalog-credit:not([hidden])');
 // The local stage's raw catalogue save does not add the production JPEG
 // OFF comment to these non-illustrated samples. Verify when visible, and
 // do not manufacture an attribution on the raw saved detail. Editor credit
 // above is the genuine source; seeded detail below checks marked preview.
 if(await detailCredit.count()){
  assert.match(await detailCredit.getAttribute('href'),new RegExp(code+'$'));
  assert.match(await detailCredit.textContent(),/Open Food Facts.*CC BY-SA/)
 }
 const full=detail.locator('.cover img');const current=await full.getAttribute('src');
 // The server adds a UDTL59 JPEG comment to some preview bytes. Check
 // unchanged current src after display toggle/zoom, not that extra metadata.
 const geom=await full.evaluate(e=>{const style=getComputedStyle(e),b=e.getBoundingClientRect();return {w:e.naturalWidth,h:e.naturalHeight,pad:parseFloat(style.paddingLeft),box:[b.width,b.height],fit:style.objectFit,mask:style.maskImage||style.webkitMaskImage,wide:e.closest('.drink-main').classList.contains('photo-style-wide'),tall:e.closest('.drink-main').classList.contains('photo-style-tall')}});
 assert.equal(geom.fit,'contain');assert.equal(geom.mask,'none');assert(geom.pad>=3&&geom.pad<=5);
 if(geom.tall){
  const spare=await full.evaluate(e=>{
   const row=e.closest('.drink-main'),cover=e.closest('.cover');
   return row.offsetHeight-Math.max(cover.offsetHeight+row.querySelector('.catalog-credit').offsetHeight,row.querySelector('.drink-info').offsetHeight)
  });
  assert(spare<=9,'Unexpected empty space below the bottle: '+spare)
 }
 if(base){
  await p.locator('main').evaluate(el=>el.scrollTop=0);await p.screenshot({path:base+'-card-after.png',animations:'disabled'});
  await detail.locator('.cover').evaluate(e=>{e.classList.remove('photo-style-ready');e.closest('.drink-main').classList.remove('photo-style-wide','photo-style-tall')});
  await p.screenshot({path:base+'-card-before.png',animations:'disabled'});
  await detail.locator('.cover').evaluate((e,{wide,tall})=>{e.classList.add('photo-style-ready');e.closest('.drink-main').classList.toggle('photo-style-wide',wide);e.closest('.drink-main').classList.toggle('photo-style-tall',tall)},geom)
 }
 assert.equal(await full.getAttribute('src'),current);
 await detail.locator('.zoom').click();assert.equal(await p.locator('dialog.viewer img').getAttribute('src'),current);
 await p.locator('dialog.viewer button').click();await p.locator('dialog.viewer').waitFor({state:'detached'});
 assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);assert.deepEqual(model,[]);
 console.log('PASS',engine,width,theme,code,title,row[1],row[3],sha(orig),JSON.stringify(geom));await p.close()
}
async function seededDetail(browser,host,theme){
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,colorScheme:theme,reducedMotion:'reduce'});
 p.setDefaultTimeout(20000);const errors=[],requests=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route(/^https?:/,r=>{const u=new URL(r.request().url());if(u.origin!==host||u.pathname.startsWith('/studio/v1/')){requests.push(r.request().url());return r.abort()}return r.continue()});
 await p.goto(host+'/?demo=rating&sky=night#card');await p.locator('#launch').waitFor({state:'detached'});
 const detail=p.locator('.drink-main');await detail.waitFor();
 const photo=detail.locator('.cover img');await p.waitForFunction(()=>document.querySelector('.drink-main .cover.photo-style-ready img')?.naturalWidth>0);
 const credit=detail.locator('.catalog-credit:not([hidden])');await credit.waitFor();
 const href=await credit.getAttribute('href');const code=href.match(/^https:\/\/world\.openfoodfacts\.org\/product\/(\d{8,14})$/)?.[1];
 assert(code&&require('../tools/catalogue/fronts130.json')[code],'Exact licensed local catalogue origin');assert.match(await credit.textContent(),/Open Food Facts.*CC BY-SA/);
 const source=await photo.getAttribute('src');const bytes=Buffer.from(source.split(',')[1],'base64');
 const len=bytes.readUInt16BE(4);assert(bytes.subarray(6,6+len-2).toString().includes(':OFF:'+code));
 assert.equal(sha(Buffer.concat([bytes.subarray(0,2),bytes.subarray(4+len)])),sha(fs.readFileSync('art/catalogue/'+code+'.jpg')));
 if(capture){
  const base=capture+'/'+engine+'-'+theme+'-seeded-detail';
  await p.screenshot({path:base+'-after.png',animations:'disabled'});
  const classes=await detail.evaluate(e=>{const wide=e.classList.contains('photo-style-wide'),tall=e.classList.contains('photo-style-tall');e.querySelector('.cover').classList.remove('photo-style-ready');e.classList.remove('photo-style-wide','photo-style-tall');return {wide,tall}});
  await p.screenshot({path:base+'-before.png',animations:'disabled'});
  await detail.evaluate((e,{wide,tall})=>{e.querySelector('.cover').classList.add('photo-style-ready');e.classList.toggle('photo-style-wide',wide);e.classList.toggle('photo-style-tall',tall)},classes)
 }
 assert.equal(await photo.getAttribute('src'),source);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('PASS',engine,theme,'seeded exact OFF original and visible credit',code,href);await p.close()
}
(async()=>{const app=await createStage();app.listen(0,'127.0.0.1');await once(app,'listening');const host='http://127.0.0.1:'+app.address().port;
 let browser;
 try{browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  for(const theme of ['light','dark'])await seededDetail(browser,host,theme);
  for(const code of samples)for(const theme of ['light','dark'])await sample(browser,host,code,390,theme)
 }finally{await browser?.close();app.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
