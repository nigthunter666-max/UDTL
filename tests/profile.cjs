// Account isolation, people and persistent draft checks with intercepted RPCs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {scan,register,resume,edit}=require('./scan.cjs');
const {openPage,tea,other}=require('./ratings.cjs');
async function reload(p){
 await p.reload();await p.waitForSelector('[data-overview]')
}
async function account(p,id){
 await p.evaluate(id=>{window.name=id;window.authEvent('SIGNED_OUT')},id);
 await reload(p)
}
async function people(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[tea,{...other,nick:'Алёна'}]);
 await p.addInitScript(()=>{
  window.mockAccount=window.name||'account-1';
  window.mockArchive=[{name:'Яблочный сок',grade:'S',body:'<b>Архив</b>'}];
  window.calls=[];
  window.socialRPC=async(op,id,token)=>{
   window.calls.push({op,id,token});
   if(op==='sync'||op==='list')return {id:window.mockAccount==='account-2'?'216547984':'345678912',items:[]};
   if(op==='view'&&id==='111111111'){
    await new Promise(r=>setTimeout(r,300));
    return {id,status:'none',name:'Устаревший ответ'}
   }
   if(id!=='222222222')return {error:'unknown'};
   return {id,name:'<b>Участник</b>'.repeat(3),status:op==='request'?'outgoing':'none'}
  }
 });
 await p.evaluate(()=>{const key='udtl-library-v1:account-1';const x=JSON.parse(localStorage.getItem(key));x.friends=['other'];localStorage.setItem(key,JSON.stringify(x))});
 await reload(p);await tab(3);
 assert.equal(await p.locator('.mine-row,[data-friend]').count(),0);
 assert.equal((await p.textContent('#copy-code')).trim(),'ID 345 678 912');
 await p.click('#find-friends');
 assert.equal(await p.locator('[data-person]').count(),0);
 assert.ok(!(await p.textContent('main')).includes('Алёна'));
 const find=async q=>{await p.fill('#people-query',q);await p.click('.id-search button')};
 await find('Алёна');assert.match(await p.textContent('#people-results'),/9 цифр/);
 await find('345678912');assert.match(await p.textContent('#people-results'),/твой/);
 assert.equal(await p.evaluate(()=>window.calls.some(c=>c.op==='view')),false);
 await find('987654321');assert.match(await p.textContent('#people-results'),/не найден/);
 await find('111111111');await find('222 222 222');await p.waitForTimeout(330);
 assert.ok(!(await p.textContent('main')).includes('Устаревший ответ'));
 assert.equal(await p.locator('.person b').count(),0);
 await p.click('[data-social=request]');await p.waitForSelector('[data-social=cancel]');
 await p.click('#people-back');
 await p.click('[data-library=history]');assert.equal(await p.locator('.mine-row').count(),1);
 await p.click('[data-journal=archive]');
 assert.equal(await p.textContent('.legacy p'),'<b>Архив</b>');assert.equal(await p.locator('.legacy b').count(),0);
 await account(p,'account-2');await tab(3);
 assert.equal((await p.textContent('#copy-code')).trim(),'ID 216 547 984');
 await p.addInitScript(()=>window.socialFailure=true);
 await reload(p);await tab(3);
 await p.waitForSelector('#retry-social');assert.equal(await p.locator('[data-friend],#find-friends,#copy-code').count(),0);
 await p.evaluate(()=>window.socialFailure=false);await p.click('#retry-social');await p.waitForSelector('#find-friends');
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS ID only, stale responses, local contacts ignored, archive, account isolation, server outage and retry')
}
async function drafts(browser){
 const {page:p,tab,errors}=await openPage(browser,390,[tea,other]);
 await p.addInitScript(()=>{window.mockAccount=window.name||'account-1'});
 await register(p,{'4006381333931':tea});
 await tab(2);await p.click('.scan-start button');await scan(p);
 await p.click('[data-grade=B]');await p.fill('#body','Записка');
 await reload(p);await tab(2);await resume(p);
 assert.equal(await p.textContent('.product-card h2'),tea.name);
 assert.equal(await p.textContent('.product-cat'),tea.cat);
 assert.equal(await p.inputValue('#body'),'Записка');
 assert.equal(await p.getAttribute('[data-grade=B]','aria-pressed'),'true');
 await p.fill('#body','После выхода');
 await account(p,'account-2');await tab(2);
 assert.equal(await p.locator('.drafts').count(),0);
 await p.click('.scan-start button');await scan(p);
 await p.fill('#body','Второй аккаунт');
 await account(p,'account-1');await tab(2);await resume(p);
 assert.equal(await p.inputValue('#body'),'После выхода');
 p.once('dialog',d=>d.dismiss());await p.click('.draft-tools summary');await p.click('#clear-form');
 assert.equal(await p.inputValue('#body'),'После выхода');
 p.once('dialog',d=>d.accept());await p.click('.draft-tools summary');await p.click('#clear-form');
 assert.equal(await p.locator('.drafts,#body').count(),0);
 await reload(p);await tab(2);
 assert.equal(await p.locator('.drafts').count(),0);
 await tab(3);await p.click('[data-library=history]');await p.click('.mine-row');await edit(p);
 await p.fill('#body','Моя правка');await reload(p);await tab(2);await resume(p);
 assert.equal(await p.inputValue('#body'),'Моя правка');
 assert.equal(await p.locator('#cat').count(),0);
 p.once('dialog',d=>d.accept());await p.click('.draft-tools summary');await p.click('#clear-form');
 assert.equal(await p.evaluate(()=>window.writes),0);
 await tab(3);await p.click('[data-library=history]');await p.click('.mine-row');
 assert.equal(await p.textContent('.my-score .rank'),'A');
 await p.click('.chat');await p.waitForSelector('.comment');await p.fill('.thread textarea','Сохранить ответ');
 await tab(3);await p.click('#settings');await p.fill('#name','Правка имени');
 await reload(p);await tab(3);await p.click('#settings');
 assert.equal(await p.inputValue('#name'),'Правка имени');
 await tab(3);await p.click('[data-library=history]');await p.click('.mine-row');await p.click('.chat');
 await p.waitForSelector('.comment');assert.equal(await p.inputValue('.thread textarea'),'Сохранить ответ');
 await p.click('.thread form button');
 await p.waitForFunction(()=>document.querySelector('.thread textarea').value==='');
 await edit(p);await p.fill('#body','Новый отзыв');
 await p.evaluate(()=>window.mode='error');await p.click('#send');
 await p.waitForSelector('#error .error-code');
 assert.match(await p.textContent('#error'),/не подтвердил сохранение.*EDIT-NET/);
 await reload(p);await tab(2);await resume(p);
 assert.equal(await p.inputValue('#body'),'Новый отзыв');
 await p.click('#send');await p.waitForSelector('.tile');
 await reload(p);await tab(2);
 assert.equal(await p.locator('.drafts').count(),0);
 await account(p,'account-2');await tab(2);await resume(p);assert.equal(await p.inputValue('#body'),'Второй аккаунт');
 await p.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw Error('disabled')}}));
 await reload(p);await tab(2);
 await p.click('.scan-start button');await scan(p);
 await p.fill('#body','Только временно');await tab(1);await tab(2);await resume(p);
 assert.equal(await p.inputValue('#body'),'Только временно');
 assert.match(await p.textContent('#draft-status'),/Текст и оценка сохранены/);
 await p.click('[data-grade=B]');
 const rescue=await p.evaluate(()=>JSON.parse(localStorage.getItem('udtl-rescue-141:account-2')));
 assert.ok(rescue&&!('image' in rescue.data)&&!('pending' in rescue.data));
 await account(p,'account-1');await tab(2);
 assert.equal(await p.locator('.drafts').count(),0);
 await account(p,'account-2');await tab(2);await resume(p);
 assert.equal(await p.inputValue('#body'),'Только временно');
 assert.equal(await p.getAttribute('[data-grade=B]','aria-pressed'),'true');
 p.once('dialog',d=>d.accept());await p.click('.draft-tools summary');await p.click('#clear-form');
 await reload(p);await tab(2);assert.equal(await p.locator('.drafts').count(),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS photo, grade, comments and profile after reload, discard, logout, failed save and storage fallback')
}
async function resumeProfile(browser){
 const {page:p,tab,errors}=await openPage(browser,390,[tea]);
 await tab(3);
 assert.match(await p.getAttribute('[data-library]','aria-label'),/история 1$/);
 await p.evaluate(row=>{
  window.publishRating(row);
  const now=Date.now();Date.now=()=>now+30000;
  document.dispatchEvent(new Event('visibilitychange'))
 },{...tea,name:'Эрл Грей',grade:'S',image:'c'.repeat(36)});
 await p.waitForFunction(()=>document.querySelector('[data-library]')?.ariaLabel.endsWith('история 2'));
 await p.click('[data-library=history]');
 assert.equal(await p.locator('.mine-row').count(),2);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS profile refreshed on resume, including newly rated drink')
}
async function conflicts(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[tea]);
 await tab(3);await p.click('[data-library=history]');await p.click('.mine-row');await edit(p);
 await p.fill('#body','Черновик отзыва');
 await p.addInitScript(row=>window.mockRows=[row],{...tea,at:400,grade:'S',body:'С другого телефона'});
 await reload(p);await tab(2);await resume(p);
 assert.equal(await p.locator('#scanner,#rescan,.product-code').count(),0);
 assert.match(await p.textContent('main'),/После создания черновика/);
 p.once('dialog',d=>d.dismiss());await p.click('#send');
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.equal(await p.inputValue('#body'),'Черновик отзыва');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS stale edited draft cannot silently overwrite a newer rating')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await people(browser);await drafts(browser);await conflicts(browser);await resumeProfile(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err.message.slice(0,400),err.stack?.split('\n').slice(-4));process.exitCode=1});
