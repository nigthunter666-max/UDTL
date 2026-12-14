// Account isolation, people and persistent draft checks with intercepted RPCs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {openPage,tea,other}=require('./ratings.cjs');
async function reload(p){
 await p.reload();await p.waitForSelector('[data-overview]')
}
async function account(p,id){
 await p.evaluate(id=>{window.name=id;window.authEvent('SIGNED_OUT')},id);
 await reload(p)
}
async function people(browser){
 const rows=[tea,{...other,nick:'Алёна'},{...other,nick:'Алёна',name:'Жасмин'},
  {...other,nick:'Алёна',author:'third',name:'Улун'},
  {...other,nick:'<b>Участник</b>'.repeat(6),author:'fourth',name:'Горный'}];
 const {page:p,tab,errors}=await openPage(browser,320,rows);
 await p.addInitScript(()=>{
  window.mockAccount=window.name||'account-1';
  window.mockArchive=[{name:'Яблочный сок',grade:'S',body:'<b>Архив</b>'}]
 });
 await reload(p);await tab(3);
 assert.equal(await p.locator('.mine-row').count(),0);
 assert.equal(await p.locator('[data-friend]').count(),0);
 await p.click('#find-friends');
 assert.equal(await p.locator('[data-person]').count(),3);
 assert.equal(await p.locator('.person b').count(),0);
 await p.fill('#people-query','ира');assert.equal(await p.locator('[data-person]').count(),0);
 await p.fill('#people-query','АЛЕНА');assert.equal(await p.locator('[data-person]').count(),2);
 const add=p.locator('.person').filter({hasText:'Жасмин'}).locator('button');
 await add.click();assert.equal(await add.isDisabled(),true);
 assert.equal(await p.locator('[data-person]:enabled').count(),1);
 await p.click('#people-back');
 assert.equal(await p.locator('[data-friend]').count(),1);
 await p.click('[data-friend]');assert.equal(await p.locator('.mine-row').count(),2);
 await p.locator('.mine-row').first().click();await p.click('#to-friend');await p.click('#friends-back');
 await p.click('[data-library=history]');
 assert.equal(await p.locator('.mine-row').count(),1);
 await p.click('[data-journal=archive]');
 assert.equal(await p.textContent('.legacy p'),'<b>Архив</b>');
 assert.equal(await p.locator('.legacy b').count(),0);
 await account(p,'account-2');await tab(3);
 assert.equal(await p.locator('[data-friend]').count(),0);
 await account(p,'account-1');await tab(3);
 await p.click('[data-friend]');
 p.once('dialog',d=>d.dismiss());await p.click('#unfriend');
 p.once('dialog',d=>d.accept());await p.click('#unfriend');
 await reload(p);await tab(3);
 assert.equal(await p.locator('[data-friend]').count(),0);
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS friends, duplicate names, public ratings, archive, removal and separate accounts')
}
async function drafts(browser){
 const {page:p,tab,errors}=await openPage(browser,390,[tea,other]);
 await p.addInitScript(()=>{window.mockAccount=window.name||'account-1'});
 await tab(2);
 await p.fill('#name','Чай с мятой');await p.selectOption('#cat','Чай');
 await p.click('[data-grade=B]');await p.fill('#body','Записка');
 await p.setInputFiles('#file',path.join(__dirname,'..','icon-512.png'));
 await p.waitForSelector('#photo-status.complete',{timeout:45000});
 const photo=await p.getAttribute('#preview img','src');
 await reload(p);await tab(2);
 assert.equal(await p.inputValue('#name'),'Чай с мятой');
 assert.equal(await p.inputValue('#cat'),'Чай');
 assert.equal(await p.inputValue('#body'),'Записка');
 assert.equal(await p.getAttribute('#preview img','src'),photo);
 assert.equal(await p.getAttribute('[data-grade=B]','aria-pressed'),'true');
 await p.fill('#body','После выхода');
 await account(p,'account-2');await tab(2);
 assert.equal(await p.inputValue('#body'),'');
 assert.equal(await p.locator('#preview img').count(),0);
 await p.fill('#name','Второй аккаунт');
 await account(p,'account-1');await tab(2);
 assert.equal(await p.inputValue('#body'),'После выхода');
 p.once('dialog',d=>d.dismiss());await p.click('#clear-form');
 assert.equal(await p.getAttribute('#preview img','src'),photo);
 p.once('dialog',d=>d.accept());await p.click('#clear-form');
 assert.equal(await p.inputValue('#cat'),'');
 assert.equal(await p.inputValue('#name'),'');
 assert.equal(await p.inputValue('#body'),'');
 assert.equal(await p.locator('[data-grade][aria-pressed=true],#preview img').count(),0);
 await reload(p);await tab(2);
 assert.equal(await p.inputValue('#name'),'');
 await tab(3);await p.click('[data-library=history]');await p.click('.mine-row');await p.click('#edit');
 await p.fill('#body','Моя правка');await reload(p);await tab(2);
 assert.equal(await p.inputValue('#body'),'Моя правка');
 assert.equal(await p.isDisabled('#cat'),true);
 p.once('dialog',d=>d.accept());await p.click('#clear-form');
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
 await p.click('#edit');await p.fill('#body','Новый отзыв');
 await p.evaluate(()=>window.mode='error');await p.click('#send');
 await p.waitForFunction(()=>document.querySelector('#error').textContent.includes('подтвердить'));
 await reload(p);await tab(2);
 assert.equal(await p.inputValue('#body'),'Новый отзыв');
 await p.click('#send');await p.waitForSelector('.tile');
 await reload(p);await tab(2);
 assert.equal(await p.inputValue('#body'),'');
 await account(p,'account-2');await tab(2);assert.equal(await p.inputValue('#name'),'Второй аккаунт');
 await p.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw Error('disabled')}}));
 await reload(p);await tab(2);
 await p.fill('#body','Только временно');await tab(1);await tab(2);
 assert.equal(await p.inputValue('#body'),'Только временно');
 assert.match(await p.textContent('#draft-status'),/До перезагрузки/);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS photo, grade, comments and profile after reload, discard, logout, failed save and storage fallback')
}
async function conflicts(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[tea]);
 await tab(3);await p.click('[data-library=history]');await p.click('.mine-row');await p.click('#edit');
 await p.fill('#body','Черновик отзыва');
 await p.addInitScript(row=>window.mockRows=[row],{...tea,at:400,grade:'S',body:'С другого телефона'});
 await reload(p);await tab(2);
 assert.match(await p.textContent('main'),/После создания черновика/);
 p.once('dialog',d=>d.dismiss());await p.click('#send');
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.equal(await p.inputValue('#body'),'Черновик отзыва');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS stale edited draft cannot silently overwrite a newer rating')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await people(browser);await drafts(browser);await conflicts(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err.message.slice(0,400),err.stack?.split('\n').slice(-4));process.exitCode=1});
