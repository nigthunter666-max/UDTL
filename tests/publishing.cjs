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
async function prepare(browser,cat,name,body,legacy=true,{code='4006381333931',history,optionalTaste=false}={}){
 const context=await openPage(browser,390,[tea]);
 const {page:p,tab}=context;
 p.setDefaultTimeout(10000);
 await p.addInitScript(({legacy,cat,name,code,history,optionalTaste})=>{
  window.mockXPHistory=history;
  window.optionalTaste=optionalTaste;
  window.barcodeMock=(_,body)=>{
   if(window.failLookup)return {error:Error('offline')};
   if(body.code!==code)throw Error('wrong GTIN');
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
   if(file.size>115000||args.code!==code||args.account!=='account-1')throw Error('invalid product');
   if(optionalTaste&&(!args.tasteOptional||'taste' in args))throw Error('wrong taste data after retry');
   window.lastUploadId=args.request;
   window.uploadedBytes=file.size;
   if(window.dropUpload)return {error:Error('network')};
   if(window.httpError){
    const {status,error}=window.httpError;
    return {error:{context:Response.json({error},{status})}}
   }
   return {data:await window.supabase.createClient().rpc(args.xp?'udtl_xp57':'udtl_tiers21',{op:'save',args,catalog_photo:true})}
  };
  window.onRatingSave=(args,rpc,state)=>{
   if(window.mockRows)state.entries20=window.mockRows;
   const {cat,name,image,body,grade}=args;
   calls.push({cat,name,body,grade,rpc,taste:args.taste,code:args.code,jpeg:image?.startsWith('/9j/')??false});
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
 },{legacy,cat,name,code,history,optionalTaste});
 await reload(p);
 await tab(2);
 await p.click('.scan-start button');
 if(code==='4006381333931')await scan(p);
 else{
  await p.setInputFiles('#scan-photo','tests/fixtures/'+code+'.png');
  await p.waitForSelector('.product-card')
 }
 if(optionalTaste)assert.equal(await p.locator('.taste-panel').count(),0);
 else await require('./scan.cjs').taste(p);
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
async function publish(p){
 await p.click('#send');
 await p.waitForFunction(()=>document.querySelector('.tile,#error .error-code'));
 assert.equal(await p.evaluate(()=>document.querySelector('#error')?.innerText||''),'');
 await p.waitForSelector('.tile')
}
async function republish(browser){
 const code='4602441021116',cat='Газированные напитки',name='Черноголовка «Мандарин»';
 const original='Черноголовка Газированный напиток &quot;Мандарин&quot;';
 const history=[{cat:'Лимонады',name:original.replace('Мандарин','Вишня'),at:tea.at,reviewed:true},
  {cat:'Лимонады',name:original,at:tea.at,reviewed:true}];
 const body='Сладкий мандариновый вкус. Повторная оценка.';
 const {page:p,tab,errors}=await prepare(browser,cat,name,body,false,{code,history});
 await p.waitForFunction(()=>document.querySelector('#draft-status').textContent.includes('сохранён'));
 await reload(p);await tab(2);await resume(p);
 assert.equal(await p.inputValue('#body'),body);
 assert.equal(await p.getAttribute('[data-grade=C]','aria-pressed'),'true');
 assert.match(await p.innerText('#tier-reward'),/Повторная публикация · 0 XP/);
 await reject(p,cat,'rejected');
 await publish(p);
 assert.deepEqual(await p.evaluate(()=>window.calls),[{
  cat:'Лимонады',name:original,body,grade:'C',rpc:'udtl_xp57',code,jpeg:true,
  taste:{sweetness:4,acidity:2,intensity:5,finish:3}
 }]);
 assert.equal(await p.locator('#xp-notice').count(),0);
 await reload(p);await tab(0);await p.locator('[data-cat]').filter({hasText:cat}).click();
 await p.locator('.tile[title="'+name+'"]').click();await edit(p);
 assert.equal(await p.inputValue('#body'),body);
 assert.equal(await p.textContent('.product-cat'),cat);
 assert.equal(await p.textContent('.product-card h2'),name);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS rescan 4602441021116 after deletion, same XP receipt, one save, exact label and review after reload')
}
async function compatibility(browser,cat,name,body,base,prefix,legacy=true){
 const {page:p,errors}=await prepare(browser,cat,name,body,legacy);
 if(!legacy){
  // The XP and taste RPC still writes through the old catalogue.
  await reject(p,cat,'rejected')
 }else if(body){
  await reject(p,cat,'bad_entry')
 }else{
  await reject(p,cat,'new row violates check constraint "ratings_cat_check"','23514')
 }
 await publish(p);
 const calls=await p.evaluate(()=>window.calls);
 assert.deepEqual(calls.map(r=>[r.cat,r.name]),[[base,prefix+name]]);
 assert(await p.evaluate(()=>window.uploadedBytes>0));
 assert(calls.every(r=>r.body===body&&r.grade==='C'&&r.jpeg&&r.rpc===(legacy?'udtl_tiers21':'udtl_xp57')));
 if(!legacy){
  assert.equal(calls[0].code,'4006381333931');
  assert.deepEqual(calls[0].taste,{sweetness:4,acidity:2,intensity:5,finish:3})
 }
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
 for(const [status,error,pattern] of [[400,'invalid_taste',/четыре характеристики/],[403,'scan_required',/штрихкод/],
  [403,'product_mismatch',/Товар изменился/],[400,'photo',/не принял фото/]]){
  await p.evaluate(value=>window.httpError=value,{status,error});await showError(p,pattern)
 }
 await p.evaluate(()=>window.httpError=null);
 assert.equal(await p.evaluate(()=>window.calls.length),0);
 for(const [msg,code,status,pattern] of [
  ['invalid_taste','P0001',400,/TASTE-P0001/],['invalid_catalogue','P0001',400,/CAT-P0001/],
  ['unconfirmed','P0001',400,/CHECK-P0001/],['scan_required','P0001',400,/SCAN-P0001/],
  ['bad_photo','P0001',400,/фото/],['bad_category','42501',403,/аккаунт/],
  ['not public','23514',400,/23514/],['bad_category','P0001',429,/много попыток/]
 ]){
  await reject(p,'Лимонады',msg,code,status);await showError(p,pattern);
  if(code==='23514'){
   assert.equal((await p.textContent('#error')).split(code).length,2);
   assert.match(await p.innerText('.error-code'),/Для поддержки · Код SAVE-23514/)
  }
 }
 await p.evaluate(()=>{window.reject=null;window.lost='before'});
 await showError(p,/не подтвердил/);
 assert.equal(await p.evaluate(()=>window.calls.length),9);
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
async function outbox(browser,optionalTaste){
 const {page:p,tab,errors}=await prepare(browser,'Лимонады','Мандарин','Вкус',!optionalTaste,{optionalTaste});
 if(optionalTaste)await p.click('#taste100');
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
 console.log('PASS offline queue, cancel, edit, restore on reconnect, stable receipt and no duplicate, optional scores:',optionalTaste)
}
async function transfers(browser){
 const {page:p,tab,errors}=await prepare(browser,'Лимонады','Мандарин','Вкус');
 const panel=p.locator('#transfer-panel'),status=p.locator('#transfer-status');
 await p.context().setOffline(true);
 // These RPCs are local mocks, so make the transport fail as well.
 await p.evaluate(()=>window.failLookup=true);
 await showError(p,/ещё не отправлена/);
 await tab(0);
 assert.match(await status.innerText(),/Без сети · 1/);
 await status.click();
 assert.match(await panel.innerText(),/Мандарин/);
 assert.equal(await panel.locator('.primary').innerText(),'Повторить');
 // Outlasting the normal upload retry budget must not discard an offline job.
 await p.evaluate(()=>window.failReads=12);
 for(let i=0;i<6;i++){
  await panel.locator('.primary').click();
  await panel.locator('.primary').waitFor()
 }
 assert.equal(await p.evaluate(()=>window.calls.length),0);
 await panel.locator('.ghost').click();
 assert.match(await panel.innerText(),/Отправка отменена.*в черновиках/);
 await panel.locator('.dismiss').click();
 await panel.waitFor({state:'detached'});
 await p.context().setOffline(false);
 await p.evaluate(()=>window.failLookup=false);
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
async function staleOffline(browser,mode){
 const name='Greenfield Чай зелёный байховый с листьями мелиссы и мяты и ароматом лимона';
 const body='Мягкий вкус и аромат мелиссы.';
 const {page:p,errors}=await prepare(browser,'Чай',name,body,false,{optionalTaste:true});
 await p.click('[data-grade=B]');
 // The device reports no internet. The RPCs can recover without an online event.
 await p.evaluate(mode=>{
  Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
  dispatchEvent(new Event('offline'));
  if(mode!=='direct')window.failReads=2
 },mode);
 if(mode==='direct')await publish(p);
 else{
  await p.click('#send');
  await p.waitForSelector('#upload-queue');
  assert.equal(await p.evaluate(()=>window.calls.length),0);
  const receipt=(await p.innerText('.error-code')).match(/READ-NET-([0-9A-F]{6})/)[1];
  if(mode==='manual'){
   await p.click('#transfer-status');
   await p.getByRole('button',{name:'Повторить',exact:true}).click();
   await p.waitForFunction(()=>document.querySelector('#transfer-panel p')?.textContent.includes('Опубликовано'))
  }else{
   // Reload with the queued photo still in IndexedDB and no online event.
   await p.addInitScript(()=>Object.defineProperty(navigator,'onLine',{value:false}));
   await reload(p)
  }
  await p.waitForFunction(()=>window.calls.length===1);
  assert.equal(await p.evaluate(()=>window.lastUploadId.slice(0,6).toUpperCase()),receipt)
 }
 await p.locator('#transfer-status').waitFor({state:'hidden'});
 assert.equal(await p.evaluate(()=>navigator.onLine),false);
 assert.deepEqual(await p.evaluate(()=>window.calls.map(r=>[r.cat,r.name,r.grade,r.body,r.jpeg])),[['Чай',name,'B',body,true]]);
 assert.equal(await p.locator('#upload-queue').count(),0);
 if(mode==='timer'){
  await p.click('[data-cat="Чай"]');
  await p.locator('.tile').filter({hasText:name}).click();
  await p.getByText(body,{exact:true}).waitFor();
  await p.waitForFunction(()=>document.querySelector('.drink-main .cover img')?.naturalWidth>0)
  await reload(p);
  assert.equal(await p.evaluate(()=>navigator.onLine),false);
  assert(await p.locator('#transfer-status').isHidden())
 }
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS stale offline flag, tea with photo and no taste scores, one save:',mode)
}
async function lostReply(browser){
 const {page:p,errors}=await prepare(browser,'Соджу','Соджа','Слива',false);
 await p.evaluate(row=>window.publishRating(row),{...tea,cat:'Соджу',name:'Дыня',author:'other'});
 await reject(p,'Соджу','rejected');
 await showError(p,/SAVE-P0001-[0-9A-F]{6}/);
 assert.doesNotMatch(await p.innerText('#error'),/штрихкод|упаковк|rejected/i);
 assert.equal(await p.inputValue('#body'),'Слива');
 assert.deepEqual(await p.evaluate(()=>window.healthSignals),[{op:'report',section:'save',kind:'rejected'}]);
 assert.equal(await p.evaluate(()=>window.calls.length),1);
 await p.evaluate(()=>{window.reject=null;window.lost='after'});await publish(p);
 assert.deepEqual(await p.evaluate(()=>window.calls.map(r=>[r.rpc,r.cat,r.name])),Array(2).fill(['udtl_xp57','Соджу','Соджа']));
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS missing save response resolved with read only')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  for(const mode of ['direct','manual','timer'])await staleOffline(browser,mode);
  await republish(browser);
  await compatibility(browser,'Газированные напитки','Тархун','Сладкий вкус','Лимонады','[UDTL1:G] ',false);
  await compatibility(browser,'Цикорий','Классический','С молоком','Кофе','[UDTL1:C] ',false);
  await transfers(browser);
  for(const optional of [false,true])await outbox(browser,optional);
  await failure(browser);
  await compatibility(browser,'Газированные напитки','Милкис','Молочная газировка','Лимонады','[UDTL1:G] ');
  await compatibility(browser,'Соджу','Соджа','','Саке','[UDTL1:S] ');
  await lostReply(browser)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
