// Intercept UDTL and the camera. The shipped ZXing reader processes actual pixels.
const {chromium,webkit}=require('playwright');
const {openPage,tea,other}=require('./ratings.cjs');
const {fixture}=require('./drink-fixture.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const png=name=>path.join(__dirname,'fixtures',name+'.png');
const code='4006381333931',cat='Энергетики',name='Адреналин';
const rush={...other,cat,name};
let resolveCode;
const links=new Map(),calls=[];
const store={
 read:async p=>links.get(p)??null,
 async insert(p,o){if(!links.has(p))links.set(p,o);return links.get(p)}
};
const manual=async(p,value)=>{
 await p.fill('#scan-number',value);await p.click('#scanner [type=submit]')
};
const pageFor=async(browser,width,rows)=>{
 const context=await openPage(browser,width,rows);
 const p=context.page;
 await p.exposeFunction('barcodeMock',async(fn,body)=>{
  assert.equal(fn,'drink-barcode');
  calls.push(body);
  if(body.code==='12345670')return {error:true};
  if(body.code==='5012345678900'&&body.op==='link')return {error:true};
  const data=await resolveCode(body,store,async()=>[...rows,{...rush,image:'c'.repeat(36),author:'self'}]);
  return {data}
 });
 await p.evaluate(()=>Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
  getUserMedia:()=>Promise.reject(Error('denied'))}}));
 return context
};
async function assertWidth(p){
 assert.ok(await p.evaluate(()=>[...document.querySelectorAll('main,#scanner,.scan-content,.scan-heading,.attached-code')].every(el=>el.scrollWidth<=el.clientWidth+1)))
}
async function owner(browser){
 const {page:p,tab,errors}=await pageFor(browser,320,[rush]);
 await tab(1);await assertWidth(p);
 await p.click('.scan-button');
 await p.getByText(/Нет доступа к камере/).waitFor();
 await manual(p,'4006381333932');assert.equal(calls.length,0);
 assert.match(await p.textContent('#scan-status'),/контрольной/);
 await manual(p,'12345670');
 await p.getByText(/Не удалось проверить/).waitFor();
 assert.equal(await p.isVisible('#scan-action'),false);
 await p.setInputFiles('#scan-photo',png('ean13'));
 await p.waitForSelector('#scan-action');
 assert.equal(await p.inputValue('#scan-number'),code);
 await assertWidth(p);
 await p.click('#scan-action');await p.waitForSelector('.attached-code');await assertWidth(p);
 await p.fill('#name','Adrenaline Rush');await p.selectOption('#cat',cat);await p.click('[data-grade=A]');
 await tab(1);await tab(2);
 assert.equal(await p.textContent('.attached-code b'),code);
 await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.evaluate(()=>window.writes),1);
 assert.deepEqual(calls.at(-1),{op:'link',code,photo:'c'.repeat(36)});
 await p.click('.tile');assert.equal(await p.textContent('.drink-info .line b'),'90 из 100');
 await p.click('#link-code button');await p.setInputFiles('#scan-photo',png('ean8'));
 await p.waitForSelector('#scan-action');
 assert.equal(await p.inputValue('#scan-number'),'96385074');
 await p.click('#scan-action');await p.waitForSelector('#scanner',{state:'detached'});
 assert.equal(await p.evaluate(()=>window.writes),1);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS denied camera, checksum, offline lookup, two real images, save, draft, second package')
}
async function otherUser(browser){
 const {page:p,tab,errors}=await pageFor(browser,390,[tea]);
 await p.evaluate(row=>window.publishRating(row),{...rush,name:'Adrenaline Rush'});
 await tab(2);await p.fill('#body','Черновик');await p.click('#form-code button');
 await manual(p,'4 006381 333931');await p.waitForSelector('.drink-info');
 assert.equal(await p.textContent('main h1'),'Adrenaline Rush');
 await p.click('#to-editor');assert.equal(await p.inputValue('#body'),'Черновик');
 await p.click('#form-code button');await p.setInputFiles('#scan-photo',png('upca'));
 await p.waitForSelector('#scan-action');
 assert.equal(await p.inputValue('#scan-number'),'036000291452');
 await p.click('#scan-action');await p.waitForSelector('.attached-code');
 await p.click('.attached-code button');assert.equal(await p.locator('.attached-code').count(),0);
 await tab(1);await p.click('.scan-button');await manual(p,'96385074');
 await p.waitForSelector('.drink-info');assert.equal(await p.textContent('main h1'),'Adrenaline Rush');
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS second browser, late catalogue entry, alias lookup, manual entry, UPC-A, retained draft')
}
async function failedLink(browser){
 const {page:p,tab,errors}=await pageFor(browser,320,[rush]);
 await tab(2);await p.click('#form-code button');await manual(p,'5012345678900');
 await p.click('#scan-action');await p.fill('#name',name);await p.selectOption('#cat',cat);
 await p.click('[data-grade=A]');await p.click('#send');await p.waitForSelector('.drink-info');
 assert.match(await p.textContent('#error'),/Оценка сохранена.*Не удалось привязать/);
 assert.equal(await p.evaluate(()=>window.writes),1);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS failed registration never replays the rating')
}
async function newDrink(browser){
 const {page:p,tab,errors}=await pageFor(browser,390,[tea]);
 await tab(1);await p.click('.scan-button');await manual(p,'5901234123457');
 await p.click('#scan-action');await p.fill('#name',name);await p.selectOption('#cat',cat);
 await p.click('[data-grade=B]');await p.setInputFiles('#file',await fixture(p));
 await p.waitForSelector('#photo-status.complete',{timeout:60000});
 // Another person registered a different drink before this form was saved.
 links.set('codes/05901234123457.json',{cat:tea.cat,name:tea.name});
 await p.click('#send');await p.getByText(/Код уже связан/).waitFor();
 assert.equal(await p.evaluate(()=>window.writes),0);
 await p.click('.attached-code button');await p.click('#form-code button');
 await manual(p,'036000291452');await p.click('#scan-action');
 await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.evaluate(()=>window.writes),1);
 await tab(1);await p.click('.scan-button');await manual(p,'0036000291452');
 await p.waitForSelector('.drink-info');assert.equal(await p.textContent('main h1'),name);
 assert.equal(await p.textContent('.drink-info .line b'),'60 из 100');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS concurrent registration warning, new drink with photo, equivalent UPC and EAN')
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
 await tab(1);await p.click('.scan-button');await p.waitForSelector('.drink-info');
 await p.evaluate(()=>clearInterval(window.paint));
 assert.equal(await p.evaluate(()=>window.track.readyState),'ended');
 await p.click('#to-results');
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
 ({resolveCode}=await import('../supabase/functions/drink-barcode/registry.mjs'));
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  await owner(browser);await otherUser(browser);await failedLink(browser);await newDrink(browser);
  if(!process.env.WEBKIT_PATH)await camera(browser)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
