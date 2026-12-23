// Local staging fixture. No camera, production requests, real posts or ratings.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const shots=process.env.UDTL_REVIEW_QA_ARTIFACTS;
if(shots)fs.mkdirSync(shots,{recursive:true});
const image=n=>path.join(__dirname,'fixtures',n+'.png');
// The same synthetic GTIN arrives as an EAN-13 or as the full GTIN-14
// from a GS1 QR / Data Matrix. Never match an arbitrary prefix or suffix.
const limeCodes=new Set(['4006381333931','04006381333931']);
const limeCode=code=>typeof code==='string'&&limeCodes.has(code);
assert(limeCode('4006381333931')&&limeCode('04006381333931'));
for(const bad of ['4006381333932','04006381333932','004006381333931','40063813339310','014006381333931','https://example.test/01/04006381333931','4600494223013',null,4006381333931])assert(!limeCode(bad));
async function check(url,engine,width,theme){
 const browser=await engine.launch({executablePath:engine===chromium?process.env.CHROMIUM_PATH:undefined});
 try{
  const p=await browser.newPage({viewport:{width,height:width===393?852:760},hasTouch:true,isMobile:true,
   colorScheme:theme,serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[],operations=[],expected=[];
  // Opening tab 2 from the default home calls addPage -> accountProposals ->
  // my_products (no code). Wait for that exact read response before scanning;
  // no sorting/filtering of the observed complete operation stream.
  async function visitScanTab(){
   expected.push({op:'my_products',code:null});
   const read=p.waitForResponse(res=>{
    const req=res.request();
    if(new URL(req.url()).pathname!=='/_stage/fn'||req.method()!=='POST')return false;
    const {name,args}=req.postDataJSON();
    return name==='drink-barcode'&&args?.op==='my_products'&&args?.code==null;
   });
   await p.click('nav [data-tab="2"]');
   await read;
   assert.deepEqual(operations,expected);
   await p.click('.scan-start button');
  }
  let readerGate=null;
  // Hash captures rather than embedding them in workflow logs.
  // Local test only; no external hosts, service workers or publication.
  async function capture(label,field){
   if(field){
    await field.scrollIntoViewIfNeeded();
    const box=await field.boundingBox();
    assert(box&&box.width>50&&box.x>=-1&&box.x+box.width<=width+1,
     'field clipped horizontally '+JSON.stringify(box));
   }
   if(!shots)return;
   const name=engine.name()+'-'+width+'-'+theme+'-'+label+'.png';
   const image=await p.screenshot({path:path.join(shots,name),animations:'disabled'});
   assert(image.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')));
   console.log('CAPTURE',name,image.length,createHash('sha256').update(image).digest('hex'));
  }
  p.setDefaultTimeout(15000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.context().route(/^https?:/,async r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin!==url||/\.onnx$|\/ocr\//.test(u.pathname)){errors.push(u.pathname);return r.abort()}
   if(readerGate&&u.pathname==='/scanner/v2/reader.mjs'){
    const gate=readerGate;gate.entered.resolve();await gate.release.promise;
   }
   if(req.resourceType()==='document'&&u.pathname==='/'){
    const response=await r.fetch(),html=await response.text();
    const hook='function openScanner({proposal,expected,selection,origin,draftId,lookupCode,category,catalogue,onLabel,resume}={}){';
    assert.equal(html.split(hook).length,2);
    const body=html.replace('onAuthStateChange(){}','onAuthStateChange(fn){window.testAuth=fn}')
     .replace(hook,'window.testOpenColdScan=code=>openScanner({lookupCode:code});\nwindow.testDecoderFlight=()=>decoder;\n'+hook);
    return r.fulfill({response,body})
   }
   if(u.pathname==='/_stage/fn'||u.pathname==='/_stage/rpc'){
    const {name,args}=req.postDataJSON();
    if(['save','suggest_review','verify','delete_review','delete','hide','submit_cover','replace_cover','contribute'].includes(args?.op)||['publish-rating','udtl_delete_review'].includes(name)){errors.push(name);return r.abort()}
    if(name==='drink-barcode'){
     operations.push({op:args?.op,code:args?.code??null});
     if(!['lookup','product','my_products'].includes(args?.op)){errors.push(name+':'+args?.op);return r.abort()}
    }
    if(name==='drink-barcode'&&limeCode(args.code)&&['lookup','product'].includes(args.op)){
     return r.fulfill({json:{data:{drink:{name:'Тест Лайм',cat:'Энергетики',udtl:'04006381333931'}}}})
    }
    if(name==='drink-barcode'&&args.op==='lookup'){
     return r.fulfill({json:{data:{error:'no_photo'}}})
    }
   }
   return r.continue()
  });
  await p.goto(url);await p.locator('#launch').waitFor({state:'detached'});
  assert.equal(await p.locator('html').getAttribute('data-theme'),theme);
  await visitScanTab();
  await p.setInputFiles('#scan-photo',image('4600494223013'));
  await p.click('#suggest-product');
  const panel=p.locator('#package-request'),field=panel.locator('[name=suggestion]');
  await panel.getByText(/Подсказка по коду из каталога/).waitFor();
  await p.waitForFunction(()=>document.querySelector('#package-request [name=suggestion]')?.value==='Adrenaline Rush');
  assert.equal(await field.inputValue(),'Adrenaline Rush');
  assert.equal(await panel.locator('select').inputValue(),'Энергетики');
  await capture('prefill-ean',field);
  await panel.locator('textarea').fill('Мой черновик');
  const file=panel.locator('input[type=file]:not([capture])');
  await file.setInputFiles(image('4600494223013'));
  await panel.getByText('Считанный код совпадает, упаковку проверит модератор.',{exact:true}).waitFor();
  const before=await panel.locator('img').getAttribute('src');
  await capture('matched-code-photo',panel.locator('img'));
  await field.fill('Моя правка');
  await file.setInputFiles(image('4600494699481'));
  await panel.getByText(/На фото другой код/).waitFor();
  assert.equal(await panel.locator('img').getAttribute('src'),before);
  assert.equal(await field.inputValue(),'Моя правка');
  assert.equal(await panel.locator('textarea').inputValue(),'Мой черновик');
  await capture('replacement-held',field);
  await file.setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('broken')});
  await panel.getByText(/Прежнее фото сохранено/).waitFor();
  assert.equal(await panel.locator('img').getAttribute('src'),before);
  assert.equal(await field.inputValue(),'Моя правка');
  assert.equal(await panel.locator('textarea').inputValue(),'Мой черновик');
  const pair=await p.evaluate(async images=>{
   const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=588;
   const ctx=canvas.getContext('2d');
   for(const [i,data] of images.entries()){
    const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
    ctx.drawImage(img,i*600,0,600,588)
   }
   return canvas.toDataURL().split(',')[1]
  },['4600494223013','4600494699481'].map(n=>require('node:fs').readFileSync(image(n),'base64')));
  await file.setInputFiles({name:'dual.png',mimeType:'image/png',buffer:Buffer.from(pair,'base64')});
  await panel.locator('[role=status]').filter({hasText:/упаковку проверит модератор|Не удалось однозначно прочитать код|На фото другой код/}).waitFor();
  assert.equal(await field.inputValue(),'Моя правка');
  assert.equal(await panel.locator('textarea').inputValue(),'Мой черновик');
  const stored=()=>p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('udtl-proposal-v1:')).map(k=>localStorage.getItem(k)));
  const draft=await stored();assert.equal(draft.length,1);
  assert.equal(JSON.parse(draft[0]).code,'4600494223013');
  await p.evaluate(()=>{
   const field=document.querySelector('#package-request textarea');
   window.testAuth('SIGNED_IN',{user:{id:'synthetic-other'}});
   field.value='Не сохранять';field.dispatchEvent(new Event('input'))
  });
  await p.getByText('Аккаунт изменился. Обнови страницу.',{exact:true}).waitFor();
  assert.deepEqual(await stored(),draft);
  // Record exact raw fixture representations, not just operation counts.
  const positive=[['ean13','4006381333931'],['qr-gs1-prefix','04006381333931'],['matrix-gs1-marking','04006381333931']];
  expected.push({op:'lookup',code:'4600494223013'});
  assert.deepEqual(operations,expected);
  async function openFixture(sample){
   await p.reload();await p.locator('#launch').waitFor({state:'detached'});
   await visitScanTab();
   await p.setInputFiles('#scan-photo',image(sample));
  }
  async function diagnose(sample,error){
   const snapshot=await p.evaluate(()=>{
    const text=sel=>(document.querySelector(sel)?.textContent||'').trim().slice(0,200);
    const raw=text('#scan-read strong');
    return {code:/^\d{8,14}$/.test(raw)?raw:'',
     scannerStatus:text('#scan-status'),proposalSource:text('#package-request .proposal-source'),
     proposalHidden:document.querySelector('#package-request')?.hidden,
     suggestHidden:document.querySelector('#suggest-product')?.hidden};
   }).catch(()=>({unavailable:true}));
   console.error('FIXTURE_FAILURE',JSON.stringify({engine:engine.name(),width,theme,sample,snapshot,operations}));
   throw error;
  }
  for(const [sample,code] of positive){
   try{
    await openFixture(sample);
    await p.click('#suggest-product');
    await panel.getByText(/Неподтверждённая подсказка/).waitFor();
    assert.equal(await field.inputValue(),'Тест Лайм');
    assert.equal(await panel.locator('select').inputValue(),'Энергетики');
    assert.equal(await p.locator('#scan-read strong').textContent(),code);
    expected.push({op:'lookup',code},{op:'product',code});
    assert.deepEqual(operations,expected);
    await capture('server-hint-'+sample,field);
   }catch(error){await diagnose(sample,error)}
  }
  // Opening tab 2 makes one expected account read; conflicting product
  // identifiers must be held before any lookup/product HTTP operation.
  for(const sample of ['qr-gs1-conflict','matrix-gs1-conflict']){
   try{
    await openFixture(sample);
    await p.locator('#scan-status').filter({hasText:/Товарный код не найден/}).waitFor();
    assert.equal(await p.locator('#scan-read').isHidden(),true);
    assert.equal(await p.locator('#suggest-product').isHidden(),true);
    assert.deepEqual(operations,expected);
    console.log('HELD_CONFLICT',engine.name(),width,theme,sample);
   }catch(error){await diagnose(sample,error)}
  }
  assert.deepEqual(operations,expected);assert.deepEqual(errors,[]);
  // Reproduce the actual cold direct-lookup path: no prior camera/file scan,
  // no module init when opening the proposal. Hook exists only on test fixture.
  async function coldProposal(){
   await p.evaluate(()=>{for(const k of Object.keys(localStorage))if(k.startsWith('udtl-proposal-v1:'))localStorage.removeItem(k)});
   await p.reload();await p.locator('#launch').waitFor({state:'detached'});
   // Cold direct lookup starts from the default home, not addPage. No
   // my_products read is expected on this path or during the auth lock.
   assert.deepEqual(operations,expected);
   assert.equal(await p.evaluate(()=>!!window.testDecoderFlight()),false);
   await p.evaluate(()=>window.testOpenColdScan('4600494223013'));
   await p.click('#suggest-product');await panel.getByText(/Подсказка по коду из каталога/).waitFor();
   assert.equal(await field.inputValue(),'Adrenaline Rush');assert.equal(await panel.locator('select').inputValue(),'Энергетики');
   assert.equal(await p.evaluate(()=>!!window.testDecoderFlight()),false);
   expected.push({op:'lookup',code:'4600494223013'});
   assert.deepEqual(operations,expected)
  }
  await coldProposal();
  await panel.locator('textarea').fill('Холодный черновик');
  await file.setInputFiles(image('4600494223013'));
  await panel.getByText('Считанный код совпадает, упаковку проверит модератор.',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>!!window.testDecoderFlight()),true);
  const oldPhoto=await panel.locator('img').getAttribute('src');assert(oldPhoto);
  await field.fill('Холодная правка');await capture('cold-original-matched',field);
  for(const [sample,word] of [['4600494699481',/На фото другой код/],['qr-gs1-conflict',/Прежнее фото сохранено/]]){
   await file.setInputFiles(image(sample));await panel.getByText(word).waitFor();
   assert.equal(await panel.locator('img').getAttribute('src'),oldPhoto);
   assert.equal(await field.inputValue(),'Холодная правка');
   assert.equal(await panel.locator('textarea').inputValue(),'Холодный черновик')
  }
  await file.setInputFiles({name:'cold-broken.png',mimeType:'image/png',buffer:Buffer.from('broken')});
  await panel.getByText(/Прежнее фото сохранено/).waitFor();
  assert.equal(await panel.locator('img').getAttribute('src'),oldPhoto);assert.equal(await field.inputValue(),'Холодная правка');
  assert.equal(await panel.locator('textarea').inputValue(),'Холодный черновик');
  await capture('cold-replacements-held',field);
  console.log('COLD_HELD',engine.name(),width,theme);
  // Actor changes while the single-flight decoder request is held. No draft
  // or photo from the old actor may be committed when import resolves.
  await coldProposal();
  const gate={entered:Promise.withResolvers(),release:Promise.withResolvers()};
  readerGate=gate;
  let timeout;
  try{
   const beforeCold=await stored();
   await file.setInputFiles(image('4600494223013'));
   await Promise.race([gate.entered.promise,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('cold decoder request absent')),15000)})]);
   assert.equal(await p.evaluate(()=>!!window.testDecoderFlight()),true);
   await p.evaluate(()=>{window.testOldDecoderFlight=window.testDecoderFlight;window.testAuth('SIGNED_IN',{user:{id:'synthetic-other'}})});
   gate.release.resolve();
   await p.evaluate(async()=>{try{await window.testOldDecoderFlight()}catch{}});
   await p.getByText('Аккаунт изменился. Обнови страницу.',{exact:true}).waitFor();
   assert.deepEqual(await stored(),beforeCold);
   console.log('COLD_ACTOR',engine.name(),width,theme);
  }finally{clearTimeout(timeout);readerGate=null;gate.release.resolve()}
  assert.equal(expected.filter(x=>x.op==='my_products').length,6);
  assert.deepEqual(operations,expected);assert.deepEqual(errors,[]);
  console.log('PASS',engine.name(),width,theme)
 }finally{await browser.close()}
}
(async()=>{
 const server=await createStage();
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  for(const engine of [chromium,webkit])for(const width of [320,393])for(const theme of ['light','dark'])
   await check('http://127.0.0.1:'+server.address().port,engine,width,theme)
 }finally{server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
