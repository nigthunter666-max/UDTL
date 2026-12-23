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
async function check(url,engine,width,theme){
 const browser=await engine.launch({executablePath:engine===chromium?process.env.CHROMIUM_PATH:undefined});
 try{
  const p=await browser.newPage({viewport:{width,height:width===393?852:760},hasTouch:true,isMobile:true,
   colorScheme:theme,serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[],operations=[];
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
   if(req.resourceType()==='document'&&u.pathname==='/'){
    const response=await r.fetch(),html=await response.text();
    return r.fulfill({response,body:html.replace('onAuthStateChange(){}','onAuthStateChange(fn){window.testAuth=fn}')})
   }
   if(u.pathname==='/_stage/fn'||u.pathname==='/_stage/rpc'){
    const {name,args}=req.postDataJSON();
    if(['save','suggest_review','verify','delete_review','delete','hide','submit_cover','replace_cover','contribute'].includes(args?.op)||['publish-rating','udtl_delete_review'].includes(name)){errors.push(name);return r.abort()}
    if(name==='drink-barcode'&&args.code==='4006381333931'&&['lookup','product'].includes(args.op)){
     operations.push(args.op);
     return r.fulfill({json:{data:{drink:{name:'Тест Лайм',cat:'Энергетики',udtl:'04006381333931'}}}})
    }
    if(name==='drink-barcode'&&args.op==='lookup'){
     operations.push(args.code);return r.fulfill({json:{data:{error:'no_photo'}}})
    }
   }
   return r.continue()
  });
  await p.goto(url);await p.locator('#launch').waitFor({state:'detached'});
  assert.equal(await p.locator('html').getAttribute('data-theme'),theme);
  await p.click('nav [data-tab="2"]');await p.click('.scan-start button');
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
  for(const sample of ['ean13','qr-gs1-prefix','matrix-gs1-marking']){
   await p.reload();await p.locator('#launch').waitFor({state:'detached'});
   await p.click('nav [data-tab="2"]');await p.click('.scan-start button');
   await p.setInputFiles('#scan-photo',image(sample));
   await p.click('#suggest-product');
   await panel.getByText(/Неподтверждённая подсказка/).waitFor();
   assert.equal(await field.inputValue(),'Тест Лайм');
   assert.equal(await panel.locator('select').inputValue(),'Энергетики');
   await capture('server-hint-'+sample,field);
  }
  assert.deepEqual(operations,['4600494223013','lookup','product','lookup','product','lookup','product']);assert.deepEqual(errors,[]);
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
