// The rating editor takes its entire photo from the confirmed catalogue entry.
// No studio worker, label pixels, personal uploads or preview variants.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea}=require('./ratings.cjs');
const {scan}=require('./scan.cjs');
const code='4006381333931';
async function verify(browser){
 const {page:p,tab,errors}=await openPage(browser,390,[tea]);
 const requests=[];
 p.on('request',req=>{if(req.url().includes('/studio/v1/'))requests.push(req.url())});
 await p.evaluate(code=>{
  const product={name:'Мандарин · Лайм',cat:'Лимонады',flavour:'Лайм',off:code};
  const source=document.createElement('canvas');
  source.width=200;source.height=400;
  const jpeg=source.toDataURL('image/jpeg').split(',')[1];
  window.barcodeMock=(_,body)=>{
   if(body.code!==code)throw Error('wrong product');
   if(window.blocked)return {data:{error:window.blocked}};
   if(body.op==='product')window.imported=true;
   return {data:{drink:window.imported?product:null,image:body.op==='product'?jpeg:undefined}}
  };
  window.photoUpload=async form=>{
   const args=JSON.parse(form.get('entry'));
   const raw=String.fromCharCode(...new Uint8Array(await form.get('photo').arrayBuffer()));
   if(args.code!==code||btoa(raw)!==jpeg||form.has('preview'))throw Error('unverified upload');
   const mark='UDTL59:'+'e'.repeat(64)+':OFF:'+code;
   const tagged=raw.slice(0,2)+String.fromCharCode(255,254,0,mark.length+2)+mark+raw.slice(2);
   const client=window.supabase.createClient();
   window.confirmed=true;
   return {data:await client.rpc('udtl_xp57',{op:'save',args:{...args,image:btoa(tagged)},catalog_photo:true})}
  }
 },code);
 await tab(2);
 for(const [blocked,pattern] of [['category',/определить категорию/],['incomplete',/нет полного названия/],['no_photo',/получить фото/]]){
  await p.evaluate(value=>window.blocked=value,blocked);
  await p.click('.scan-start button');
  await p.setInputFiles('#scan-photo',require('node:path').join(__dirname,'fixtures/ean13.png'));
  await p.getByText(pattern).waitFor();
  assert.equal(await p.locator('#file,#send,.upload,.product-card').count(),0);
  await p.click('#suggest-product');
  await p.setInputFiles('#package-request input[capture]',require('node:path').join(__dirname,'fixtures/catalogue/4600494223013.jpg'));
  await p.waitForSelector('#package-request img:not([hidden])');
  assert(await p.locator('#package-request button').isDisabled());
  assert.equal(await p.isVisible('#package-request .photo-light'),blocked==='no_photo');
  await p.click('#scanner .dismiss');await p.waitForSelector('#scanner',{state:'detached'})
 }
 await p.evaluate(()=>window.blocked=null);
 await p.click('.scan-start button');await scan(p);
 assert.equal(await p.locator('.photo-light,.cover-invite').count(),0);
 assert.equal(await p.getAttribute('.product-card a','href'),'https://world.openfoodfacts.org/product/'+code);
 await p.waitForFunction(()=>document.querySelector('.product-card img')?.naturalWidth===200);
 await require('./scan.cjs').taste(p);
 await p.click('[data-grade=B]');await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.evaluate(()=>window.confirmed),true);
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 await p.close();
 console.log('PASS camera correction only for a missing photo, original catalogue JPEG, attribution, no model download')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await verify(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
