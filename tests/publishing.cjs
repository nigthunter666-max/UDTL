// Local, intercepted RPCs. Exercise the real scanner and IndexedDB.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea}=require('./ratings.cjs');
const {scan,resume,edit}=require('./scan.cjs');

async function reload(p){
 await p.reload();
 await p.waitForSelector('[data-overview]');
 await p.locator('#launch').waitFor({state:'detached'})
}
async function prepare(browser,cat,name,body,legacy=true){
 const context=await openPage(browser,390,[tea]);
 const {page:p,tab}=context;
 p.setDefaultTimeout(10000);
 await p.addInitScript(({legacy,cat,name})=>{
  window.barcodeMock=(_,body)=>{
   if(body.code!=='4006381333931')throw Error('wrong GTIN');
   if(body.op==='product')sessionStorage.cached='true';
   if(!sessionStorage.cached)return {data:{drink:null}};
   const image=document.createElement('canvas').toDataURL('image/jpeg').split(',')[1];
   return {data:{drink:{cat,name,off:body.code},image:body.op==='product'?image:undefined}}
  };
  window.legacyXP=legacy;
  window.calls=[];
  window.photoUpload=async form=>{
   const args=JSON.parse(form.get('entry')),file=form.get('photo');
   if(file.type!=='image/jpeg')throw Error('wrong content type');
   args.image=await new Promise(resolve=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(file)
   });
   if(file.size>115000||args.code!=='4006381333931'||args.account!=='account-1')throw Error('invalid product');
   window.lastUploadId=args.request;
   window.uploadedBytes=file.size;
   if(window.dropUpload)return {error:Error('network')};
   return {data:await window.supabase.createClient().rpc(args.xp?'udtl_xp57':'udtl_tiers21',{op:'save',args,catalog_photo:true})}
  };
  window.onRatingSave=(args,rpc,state)=>{
   if(window.mockRows)state.entries20=window.mockRows;
   const {cat,name,image,body,grade}=args;
   calls.push({cat,name,body,grade,rpc,jpeg:image?.startsWith('/9j/')??false});
   if(window.reject&&cat===reject.cat)return reject.response;
   if(window.lost){
    if(window.lost==='after')state.entries20.unshift({...args,author:'self',image:'d'.repeat(36),at:Date.now()});
    return {status:0,error:{message:'TypeError: Failed to fetch',code:''}}
   }
   // ratings.cjs dates edits at this epoch plus the write count. The
   // reloaded original must predate them regardless of the runner's clock.
   sessionStorage.setItem('saved',JSON.stringify({...args,image:'c'.repeat(36),author:'self',at:Date.UTC(2026,11,16)}))
  };
  if(sessionStorage.saved)window.mockRows=[JSON.parse(sessionStorage.saved),{cat:'Лимонады',name:'Милкис',image:'b'.repeat(36),grade:'F',author:'other',at:10}]
 },{legacy,cat,name});
 await reload(p);
 await tab(2);
 await p.click('.scan-start button');await scan(p);
 await require('./scan.cjs').taste(p);
 await p.fill('#body',body);await p.click('[data-grade=C]');
 return context
}
async function reject(p,cat,message,code='P0001',status=400){
 await p.evaluate(({cat,message,code,status})=>window.reject={cat,response:{status,error:{message,code}}},{cat,message,code,status})
}
async function showError(p,pattern){
 await p.click('#send');
 await p.waitForFunction(()=>!document.querySelector('main').inert);
 assert.match(await p.textContent('#error'),pattern);
 assert.equal(await p.locator('#xp-notice').count(),0);
 assert.equal(await p.getAttribute('[data-grade=C]','aria-pressed'),'true');
 assert.equal(await p.locator('.product-card img').count(),1)
}
async function compatibility(browser,cat,name,body,base,prefix){
 const {page:p,errors}=await prepare(browser,cat,name,body);
 if(body){
  await reject(p,cat,'bad_entry')
 }else{
  await reject(p,cat,'new row violates check constraint "ratings_cat_check"','23514')
 }
 await p.click('#send');await p.waitForSelector('.tile');
 const calls=await p.evaluate(()=>window.calls);
 assert.deepEqual(calls.map(r=>[r.cat,r.name]),[[base,prefix+name]]);
 assert(await p.evaluate(()=>window.uploadedBytes>0));
 assert(calls.every(r=>r.body===body&&r.grade==='C'&&r.jpeg&&r.rpc==='udtl_tiers21'));
 assert.equal(await p.locator('.tile').count(),1);
 assert.equal((await p.textContent('main')).includes('UDTL1:'),false);
 await reload(p);
 await p.locator('[data-cat]').filter({hasText:cat}).click();
 await p.click('.tile');await edit(p);
 assert.equal(await p.textContent('.product-cat'),cat);
 assert.equal(await p.textContent('.product-card h2'),name);
 assert.equal(await p.inputValue('#body'),body);
 await p.fill('#body','Правка');await p.click('[data-grade=A]');await p.click('#send');
 await p.waitForSelector('.tile');
 assert.deepEqual(await p.evaluate(()=>window.calls.map(r=>[r.cat,r.name,r.jpeg])),[[base,prefix+name,false]]);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',name,cat,'scanned photo, isolated storage key, refresh, original category, edit')
}
async function failure(browser){
 const cat='Газированные напитки',body='Мандариновый вкус';
 const {page:p,tab,errors}=await prepare(browser,cat,'Мандарин',body);
 await p.evaluate(()=>window.failReads=2);
 await showError(p,/ещё не отправлена/);
 await p.evaluate(()=>window.dropUpload=true);
 await showError(p,/загрузку фото/);
 await p.evaluate(()=>window.dropUpload=false);
 assert.equal(await p.evaluate(()=>window.calls.length),0);
 for(const [msg,code,status,pattern] of [
  ['bad_photo','P0001',400,/фото/],['bad_category','42501',403,/аккаунт/],
  ['not public','23514',400,/23514/],['bad_category','P0001',429,/много попыток/]
 ]){
  await reject(p,'Лимонады',msg,code,status);await showError(p,pattern)
 }
 await p.evaluate(()=>{window.reject=null;window.lost='before'});
 await showError(p,/не подтвердил/);
 assert.equal(await p.evaluate(()=>window.calls.length),5);
 await reload(p);await tab(2);await resume(p);
 assert.equal(await p.textContent('.product-cat'),cat);
 assert.equal(await p.textContent('.product-card h2'),'Мандарин');
 assert.equal(await p.inputValue('#body'),body);
 await p.waitForSelector('.product-card img');
 await p.evaluate(()=>window.failReads=1);
 await p.click('#send');await p.waitForSelector('.tile');
 assert.deepEqual(await p.evaluate(()=>window.calls.map(r=>[r.cat,r.name,r.jpeg])),[['Лимонады','[UDTL1:G] Мандарин',true]]);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS no second write on permission, rate limit, unrelated validation or lost request, restore draft with photo')
}
async function outbox(browser){
 const {page:p,tab,errors}=await prepare(browser,'Лимонады','Мандарин','Вкус');
 await p.evaluate(()=>{window.dropUpload=true});
 await showError(p,/загрузку фото/);
 await p.waitForSelector('#upload-queue');
 assert.match(await p.innerText('.error-code'),/SAVE-NET-[0-9A-F]{6}/);
 await p.click('#upload-queue button');
 assert.equal(await p.locator('#upload-queue').count(),0);
 assert(await p.locator('#transfer-status').isHidden());
 await showError(p,/загрузку фото/);
 await p.fill('#body','Новое мнение');
 assert.equal(await p.locator('#upload-queue').count(),0);
 await p.evaluate(()=>{window.dropUpload=false;window.dispatchEvent(new Event('online'))});
 await p.waitForTimeout(600);
 assert.equal(await p.evaluate(()=>window.calls.length),0);
 await p.evaluate(()=>{window.dropUpload=true});
 await showError(p,/загрузку фото/);
 const request=await p.evaluate(()=>window.lastUploadId);
 assert.match(request,/^[a-f0-9]{32}$/);
 await p.waitForFunction(()=>document.querySelector('#draft-status').textContent.includes('сохранён'));
 await reload(p);
 assert.match(await p.innerText('#transfer-status'),/В очереди · 1/);
 await p.evaluate(()=>dispatchEvent(new Event('online')));
 await p.waitForFunction(()=>window.calls.length===1);
 assert.equal(await p.evaluate(()=>window.lastUploadId),request);
 assert.equal(await p.evaluate(()=>window.calls[0].body),'Новое мнение');
 await p.waitForSelector('[data-cat="Газированные напитки"]');
 await p.locator('#transfer-status').waitFor({state:'hidden'});
 await tab(2);
 await p.waitForSelector('.scan-start');assert.equal(await p.locator('.drafts').count(),0);
 await p.evaluate(()=>dispatchEvent(new Event('online')));
 await p.waitForTimeout(600);
 assert.equal(await p.evaluate(()=>window.calls.length),1);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS offline queue, cancel, edit, restore on reconnect, stable receipt and no duplicate')
}
async function transfers(browser){
 const {page:p,tab,errors}=await prepare(browser,'Лимонады','Мандарин','Вкус');
 const panel=p.locator('#transfer-panel'),status=p.locator('#transfer-status');
 await p.context().setOffline(true);
 await showError(p,/ещё не отправлена/);
 await tab(0);
 assert.match(await status.innerText(),/Без сети · 1/);
 await status.click();
 assert.match(await panel.innerText(),/Мандарин/);
 assert.equal(await panel.locator('.primary').count(),0);
 await panel.locator('.ghost').click();
 assert.match(await panel.innerText(),/Отправка отменена.*в черновиках/);
 await panel.locator('.dismiss').click();
 await panel.waitFor({state:'detached'});
 await p.context().setOffline(false);
 await status.waitFor({state:'hidden'});
 await tab(2);await resume(p);
 assert.equal(await p.textContent('.product-card h2'),'Мандарин');
 assert.equal(await p.inputValue('#body'),'Вкус');
 assert.equal(await p.locator('.product-card img').count(),1);
 await p.evaluate(()=>window.dropUpload=true);
 await showError(p,/загрузку фото/);
 const request=await p.evaluate(()=>window.lastUploadId);
 await tab(3);
 await status.click();
 await panel.locator('.transfer-drink').click();
 await p.waitForSelector('#upload-queue');
 assert.equal(await p.inputValue('#body'),'Вкус');
 await tab(1);
 await status.click();
 await p.evaluate(()=>window.dropUpload=false);
 await panel.locator('.primary').click();
 await p.waitForFunction(()=>document.querySelector('#transfer-panel p')?.textContent.includes('Опубликовано'));
 assert.equal(await p.evaluate(()=>window.calls.length),1);
 assert.equal(await p.evaluate(()=>window.lastUploadId),request);
 assert(await status.isHidden());
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS cross-tab transfer panel, offline cancellation keeps photo, explicit retry keeps receipt')
}
async function lostReply(browser){
 const {page:p,errors}=await prepare(browser,'Соджу','Соджа','Слива',false);
 await p.evaluate(()=>window.lost='after');await p.click('#send');await p.waitForSelector('.tile');
 assert.deepEqual(await p.evaluate(()=>window.calls.map(r=>[r.rpc,r.cat,r.name])),[['udtl_xp57','Соджу','Соджа']]);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS missing save response resolved with read only')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  await transfers(browser);
  await outbox(browser);
  await failure(browser);
  await compatibility(browser,'Газированные напитки','Милкис','Молочная газировка','Лимонады','[UDTL1:G] ');
  await compatibility(browser,'Соджу','Соджа','','Саке','[UDTL1:S] ');
  await lostReply(browser)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
