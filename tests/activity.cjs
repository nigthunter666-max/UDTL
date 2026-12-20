// Run against the local session server only. No account tokens, screenshots or network traffic leave the sandbox.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const {once}=require('node:events');
async function run(){
 const app=process.env.LOCAL_COMPARE_PORT?null:await createStage();
 if(app){app.listen(0,'127.0.0.1');await once(app,'listening')}
 const host='http://127.0.0.1:'+(app?.address().port||Number(process.env.LOCAL_COMPARE_PORT));
 const narrow=process.env.NARROW==='1',prior=process.env.PRIOR==='1';
 const base=host+(prior?'/before':'')+'/index.html?v='+(prior?'0.93.0':'1.10.10')+'&demo=moderation';
 const b=await (narrow?webkit:chromium).launch({executablePath:narrow?webkit.executablePath():process.env.CHROMIUM_PATH});
 const p=await b.newPage({viewport:narrow?{width:320,height:589}:{width:390,height:844},deviceScaleFactor:narrow?1:2,isMobile:true,hasTouch:true,colorScheme:narrow?'light':'dark',locale:'ru-RU',serviceWorkers:'block'});
 const errors=[];p.setDefaultTimeout(13000);
 p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 await p.route(/^https?:/,r=>{if(new URL(r.request().url()).origin!==host){errors.push('outbound');return r.abort()}return r.continue()});
 const go=async(role,hash='profile')=>{await p.goto(base+'&as='+role+'#'+hash);await p.locator('#launch').waitFor({state:'detached'});
  if(hash==='profile')await p.waitForSelector(prior?'#xp-profile':'.p19-gear')};
 const snap=async label=>{
  if(!process.env.CAPTURE)return;
  await p.waitForTimeout(420);
  assert(await p.evaluate(()=>document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1&&[...document.querySelectorAll('dialog[open]')].every(d=>d.clientWidth+1>=d.scrollWidth)),label);
  await p.screenshot({path:process.env.CAPTURE+'/'+(prior?'old':'new')+(narrow?'-light-':'-dark-')+label+'.png'})
 };
 const click=s=>p.locator(s).first().click();
 const center=async s=>p.locator(s).evaluate(n=>n.scrollIntoView({block:innerHeight<680?'start':'center'}));
 const upload=async shot=>{
  await p.setInputFiles('#cover-gallery','tests/fixtures/catalogue/'+shot+'.jpg');
  await p.waitForSelector('.publish-cover:visible');await click('.publish-cover');await p.locator('#cover-dialog').waitFor({state:'detached'})
 };
 try{
  await go('owner');await p.getByText('На проверке · '+(prior?4:5)).waitFor();
  await center('#mod-center');await snap('profile');await click('#telegram-test');await snap('telegram');
  if(prior){
   await click('#telegram-preview .dismiss');await click('#cover-queue');await click('[data-reject]');
   await click('[data-reason=wrong]');await click('#reject-confirm');await p.getByText(/Нет фото на проверке/).waitFor();
   await go('participant');await center('#photo-notices');await snap('member');await click('#photo-notices');
   await p.waitForSelector('.photo-event');await snap('inbox');
   await click('#notices-back');if(!prior)await click('[data-pane=awards]');await click('.level-link');await snap('awards');
   console.log('PASS 0.93 baseline');return
  }
  await click('.telegram-sample [data-reject]');await click('[data-reason=wrong]');await click('#reject-confirm');
  await p.locator('.telegram-sample [role=status]').filter({hasText:'Отклонено'}).waitFor();
  await click('#telegram-preview .dismiss');await p.getByText('На проверке · 4').waitFor();
  await click('#history-open');await p.waitForSelector('.photo-event');await snap('history');
  await go('participant');await center('#photo-notices');await snap('member');await click('#photo-notices');
  await p.getByText('Отправить новое фото').waitFor();await snap('inbox');
  await click('#notify-open');await p.locator('#notify-prefs [value=photo]').check();await snap('prefs');
  await click('#notify-prefs .primary');await p.waitForSelector('#notify-prefs',{state:'detached'});
  await p.getByText('Отправить новое фото').click();await upload('4600494223013');
  await go('owner','queue/photo');await click('#cover-list [data-approve]');await p.getByText(/Нет фото на проверке/).waitFor();
  await go('participant','inbox');await p.getByText('Фото одобрено · +50 XP').waitFor();
  await click('#medal-notice .view-new');
  assert.equal(await p.textContent('#medal-name'),'Первый кадр');
  assert.match(await p.textContent('#medal-dialog .mint-copy'),/\+25 XP/);
  await click('#medal-dialog .dismiss');await p.waitForSelector('#medal-dialog',{state:'detached'});
  await click('#notify-open');assert(await p.isChecked('[value=photo]'));await p.locator('#notify-prefs').getByText(/одобрено/).waitFor();
  await click('#notify-prefs .dismiss');await click('#notices-back');await click('#need-photos');
  await p.waitForSelector('.need-photo');await snap('photos');
  assert.equal(await p.locator('[data-goal]').count(),5);
  assert.equal(await p.locator('[data-goal].earned').count(),1);
  await click('.need-photo button');
  const dark=await p.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=400;canvas.height=600;const ctx=canvas.getContext('2d');ctx.fillStyle='#111';ctx.fillRect(0,0,400,600);return canvas.toDataURL('image/jpeg').split(',')[1]});
  await p.setInputFiles('#cover-gallery',{name:'dark.jpg',mimeType:'image/jpeg',buffer:Buffer.from(dark,'base64')});
  await p.getByText(/Темновато/).waitFor();await snap('quality');await click('#cover-dialog .dismiss');
  await go('owner','queue/issue');await p.getByText('Изменить карточку').waitFor();await snap('issue');
  await p.getByText('Изменить карточку').click();await p.fill('#fix-name','Зелёный чай с манго и маракуйей');await snap('edit');
  await click('#fix-drink .primary');await p.waitForSelector('#fix-drink',{state:'detached'});
  await p.getByText('Исправлено',{exact:true}).click();
  await p.getByText('Все сообщения рассмотрены.').waitFor();
  await go('owner');await click('#history-open');await p.getByText('Карточка изменена').waitFor();await p.waitForTimeout(1800);await snap('journal');
  await p.getByText('Отменить правку').click();await p.getByText('Снова на проверке').waitFor();
  await go('participant','queue/photo');assert.equal(await p.locator('#cover-list').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS 0.94 bot decision, personal opt-in, resubmit, direct links, medals, quality, issue, owner correction and rollback')
 }catch(e){console.error(errors,await p.locator('dialog[open],main').allInnerTexts().then(a=>a.map(t=>t.slice(-320))));throw e}
 finally{await b.close();app?.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
