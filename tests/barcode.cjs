// Intercept UDTL and the camera. The shipped ZXing reader processes actual pixels.
const {chromium,webkit}=require('playwright');
const {openPage,tea,other}=require('./ratings.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const png=name=>path.join(__dirname,'fixtures',name+'.png');
const code='4006381333931',cat='Энергетики',name='Адреналин';
const rush={...other,cat,name};
async function pageFor(browser,width,rows){
 const context=await openPage(browser,width,rows),p=context.page;
 await p.evaluate(({cat,name,code})=>{
  window.seen=[];window.requestLists=[];
  window.photoUpload=async form=>{
   const args=JSON.parse(form.get('entry'));
   if(!args.xp||args.code!==code||form.get('photo').size!==atob(window.jpeg).length)throw Error('wrong product');
   return {data:await window.supabase.createClient().rpc('udtl_xp57',{op:'save',args:{...args,image:window.jpeg},catalog_photo:true})}
  };
  window.barcodeMock=(fn,body)=>{
   if(fn!=='drink-barcode')throw Error('wrong service');
   // The Add tab also reads the participant's request list. Its payload
   // must never carry a scanned number, pixels or other user input.
   if(body.op==='my_products'){requestLists.push(body);return {data:{items:[]}}}
   seen.push(body);
   if(body.code.padStart(14,'0')!==code.padStart(14,'0'))return {data:{error:'not_found'}};
   if(window.failScan)return {error:true};
   if(window.otherProduct)return {data:{drink:{cat:'Чай',name:'Зелёный чай'}}};
   const drink={cat,name};
   if(window.fromOff){
    const c=document.createElement('canvas');c.width=150;c.height=200;
    c.getContext('2d').fillRect(0,0,150,200);
    window.jpeg=c.toDataURL('image/jpeg').split(',')[1];
    if(body.op==='product')window.cached=true;
    if(!window.cached)return {data:{drink:null}};
    return {data:{drink:{cat:'Лимонады',name:'Манго · Лайм',flavour:'Лайм',off:code},
     image:body.op==='product'?jpeg:undefined}}
   }
   return {data:{drink}}
  };
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:()=>Promise.reject(Error('denied'))}})
 },{cat,name,code});
 return context
}
async function scan(p,fixture='ean13'){
 await p.setInputFiles('#scan-photo',png(fixture));
 await p.waitForSelector('#scanner',{state:'detached'});
 if(await p.locator('.drink #edit').count())await p.click('#edit');
 await p.waitForSelector('.product-card')
}
async function snap(p,name){
 if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+name+'.png'})
}
async function formats(browser,width){
 const {page:p,tab,errors}=await pageFor(browser,width,[rush,tea]);
 const outbound=[];p.on('request',r=>outbound.push(r.url()+' '+(r.postData()||'')));
 await tab(2);
 await snap(p,'scan-'+width);
 assert.equal(await p.locator('#name,#cat,#file,#scale,#body,#send').count(),0);
 await p.click('.scan-start button');await p.getByText(/Нет доступа к камере/).waitFor();
 assert.equal(await p.locator('#scan-number').count(),0);
 await p.setInputFiles('#scan-photo',png('qrurl'));await p.getByText(/Товарный код не найден/).waitFor();
 assert.equal(await p.evaluate(()=>seen.length),0);
 assert(await p.locator('#scan-read').isHidden());
 for(const fixture of ['qr-gs1-conflict','matrix-gs1-conflict','qr-gs1-invalid','upce']){
  await p.setInputFiles('#scan-photo',png(fixture));
  await p.getByText(/Товарный код не найден/).waitFor();
  assert.equal(await p.evaluate(()=>seen.length),0);
  assert.equal(await p.evaluate(()=>writes),0);
  assert(await p.locator('#scan-read').isHidden())
 }
 await p.setInputFiles('#scan-photo',png('ean8'));await p.getByText(/Сканер не нашёл эту упаковку/).waitFor();
 assert.equal(await p.evaluate(()=>seen.at(-1).code),'96385074');
 assert.equal(await p.innerText('#scan-read strong'),'96385074');
 assert(await p.locator('#scan-action').isHidden());
 await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async code=>window.copied=code}}));
 await p.click('#scan-copy');await p.getByText('Код скопирован').waitFor();
 assert.equal(await p.evaluate(()=>window.copied),'96385074');
 await p.setInputFiles('#scan-photo',png('qrurl'));await p.getByText(/Товарный код не найден/).waitFor();
 assert(await p.locator('#scan-read').isHidden());
 assert.equal(await p.textContent('#scan-read strong'),'');
 await p.setInputFiles('#scan-photo',png('upca'));await p.waitForFunction(()=>seen.at(-1)?.code==='036000291452');
 await p.evaluate(()=>window.failScan=true);
 await p.setInputFiles('#scan-photo',png('ean13'));await p.getByText(/Каталог временно/).waitFor();
 assert.equal(await p.innerText('#scan-read strong'),code);
 assert.equal(await p.innerText('#scan-read span'),'Код распознан');
 await p.evaluate(()=>window.failScan=false);await p.click('#scan-action');await p.waitForSelector('.drink');await p.click('#edit');
 for(const fixture of ['qr','gs1qr','matrix','qr-gs1-prefix','matrix-gs1-marking']){
  await p.click('#rescan');await scan(p,fixture);
  assert.equal(await p.innerText('.product-card h2'),name)
 }
 const lists=await p.evaluate(()=>requestLists);
 assert(lists.length>0);
 for(const request of lists)assert.deepEqual(request,{op:'my_products'});
 const calls=await p.evaluate(()=>seen);
 assert(calls.every(b=>Object.keys(b).length===2&&/^\d+$/.test(b.code)&&['lookup','product'].includes(b.op)));
 assert.equal(await p.evaluate(()=>writes),0);
 assert(!outbound.some(r=>/example\.test|id\.gs1\.org|SYNTHETIC|PRIVATE|NOT-REAL-CRYPTO/.test(r)));
 assert(!await p.evaluate(()=>/SYNTHETIC|PRIVATE|NOT-REAL-CRYPTO/.test(JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]))));
 assert.equal(await p.locator('#name,#cat,#file,#camera,#attach-own,#form-code').count(),0);
 await require('./scan.cjs').taste(p);
 await p.fill('#body','Очень бодрит');await p.click('[data-grade=B]');
 await snap(p,'product-'+width);
 await tab(0);await p.click('[data-cat="Энергетики"]');await p.click('.tile');await p.click('#edit');
 await p.evaluate(()=>window.otherProduct=true);
 await p.setInputFiles('#scan-photo',png('ean13'));
 await p.getByText(/Для отзыва о/).waitFor();
 assert.equal(await p.locator('#send').count(),0);
 await p.evaluate(()=>window.otherProduct=false);await scan(p);
 assert.equal(await p.inputValue('#body'),'Очень бодрит');
 await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.evaluate(()=>writes),1);
 assert.equal(await p.evaluate(()=>lastName),name);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'mandatory scan, EAN/UPC, QR, GS1, Data Matrix, privacy, mismatch, retry, catalogue cover and drafts')
}
async function external(browser){
 const {page:p,tab,errors}=await pageFor(browser,390,[tea]);
 await p.evaluate(()=>window.fromOff=true);
 await tab(1);await p.click('.scan-button');await scan(p);
 assert.equal(await p.innerText('.product-card h2'),'Манго · Лайм');
 assert.equal(await p.innerText('.product-cat'),'Газированные напитки');
 assert(await p.locator('.product-card img').evaluate(img=>img.src.endsWith(window.jpeg)));
 await require('./scan.cjs').taste(p);
 await p.fill('#body','Освежает');await p.click('[data-grade=S]');
 await p.evaluate(()=>window.otherProduct=true);await p.click('#send');await p.getByText(/Код больше не соответствует/).waitFor();
 assert.equal(await p.evaluate(()=>writes),0);
 await p.evaluate(()=>window.otherProduct=false);await p.click('#send');
 await p.waitForSelector('.tile');
 assert.equal(await p.evaluate(()=>writes),1);assert(await p.evaluate(()=>lastPhoto===jpeg));
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS product imported with flavour and photo, recheck before saving')
}
async function camera(browser){
 const {page:p,tab,errors}=await pageFor(browser,390,[rush]);
 await p.evaluate(async url=>{
  const img=new Image();img.src=url;await img.decode();
  const canvas=document.createElement('canvas');
  canvas.width=1080;canvas.height=720;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,1080,720);
  navigator.mediaDevices.getUserMedia=async()=>{
   const stream=canvas.captureStream(12);window.track=stream.getVideoTracks()[0];
   window.paint=setInterval(()=>ctx.drawImage(img,268,198),70);
   return stream
  }
 },'data:image/png;base64,'+fs.readFileSync(png('ean13')).toString('base64'));
 await tab(1);await p.click('.scan-button');await p.waitForSelector('.drink');
 await p.evaluate(()=>clearInterval(window.paint));
 assert.equal(await p.evaluate(()=>window.track.readyState),'ended');
 await tab(1);
 await p.evaluate(()=>navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>window.grant=()=>{
  const stream=document.createElement('canvas').captureStream(5);
  window.late=stream.getVideoTracks()[0];resolve(stream)
 }));
 await p.click('.scan-button');await p.click('#scanner .dismiss');
 await p.waitForSelector('#scanner',{state:'detached'});await p.evaluate(()=>window.grant());
 await p.waitForFunction(()=>window.late.readyState==='ended');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS live video frame decoding and track shutdown including late permission')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  for(const width of [320,390])await formats(browser,width);
  await external(browser);
  if(!process.env.WEBKIT_PATH)await camera(browser)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
