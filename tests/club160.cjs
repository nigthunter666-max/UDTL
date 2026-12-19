// UI tests run only against an ephemeral staging room.
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const assert=require('node:assert/strict');
const {createStage}=require('../tools/staging.cjs');

async function run(){
 const narrow=process.env.NARROW==='1',engine=narrow?webkit:chromium;
 const server=await createStage();
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const host='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await engine.launch({executablePath:narrow?webkit.executablePath():process.env.CHROMIUM_PATH});
  const width=narrow?320:390,errors=[];
  const p=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width,height:narrow?660:844},
   reducedMotion:narrow?'reduce':'no-preference',colorScheme:narrow?'light':'dark'});
  p.setDefaultTimeout(16000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',dlg=>dlg.accept());
  await p.route(/^https?:/,r=>r.request().url().startsWith(host+'/')?r.continue():r.abort());
  const first=s=>p.locator(s).first(),wait=s=>first(s).waitFor(),tap=s=>first(s).tap(),act=a=>'[data-act="'+a+'"]';
  const open=async(id,s)=>{
   await p.goto(host+'/?demo=passport#'+id);
   await wait(s);
   assert.ok(await first('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1),id+' overflows')
  };
  const exportImage=async()=>{
   await wait('#tier-export a:not([hidden])');
   const img=await first('#tier-export img').evaluate(async el=>{await el.decode();return [el.naturalWidth,el.naturalHeight]});
   assert.deepEqual(img,[1080,1350]);
   await tap('#tier-export .dismiss');await first('#tier-export').waitFor({state:'detached'})
  };
  await p.goto(host+'/?demo=passport');
  await tap('nav [data-tab="4"]');await tap('[data-open160="league"]');
  await wait('.match160');
  await first('.pick160').evaluate(el=>{el.click();el.click()});
  await wait('.chosen:disabled');
  assert.match(await first('.match160').innerText(),/Голос учтён/);
  await tap(act('nominate'));await wait('text=Изменить выбор');
  await tap(act('hall'));await wait(act('return'));await tap('#back160');await wait('.match160');
  console.log('League OK');
  await open('boards','.sample160');await tap(act('new'));
  await p.fill('#title160','Пробная подборка');await tap(act('theme:berry'));await tap(act('setup'));
  await p.fill('[data-title="0"]','Мой топ');await p.locator('[data-title="0"]').blur();await tap(act('setup'));
  await tap('.choice160');await tap('.move160 '+act('assign:0'));
  await wait('[data-drop="0"] .tile160');
  await first('.tile160').evaluate(el=>el.scrollIntoView({block:'center'}));
  await p.waitForTimeout(300);
  const from=await first('.tile160').boundingBox(),to=await first('[data-drop="1"]').boundingBox();
  await p.mouse.move(from.x+from.width/2,from.y+from.height/2);await p.mouse.down();
  await p.mouse.move(to.x+to.width*.7,to.y+25,{steps:10});await p.mouse.up();
  await wait('[data-drop="1"] .tile160');
  await tap('#back160');await tap(act('edit:0'));
  assert.equal(await first('#title160').inputValue(),'Пробная подборка');
  assert.equal(await first('.tag160').innerText(),'Мой топ');
  await wait('.berry [data-drop="1"] .tile160');
  await tap(act('export'));await exportImage();await tap(act('publish'));
  await wait('.post160 .board160');await tap('[data-act^="pin:"]');await wait('text=Закреплено в профиле');
  console.log('Boards OK');
  await open('social','.post160');
  await tap('[data-act^="follow:"]');await wait('text=Отписаться');
  await tap(act('filter:following'));await wait('.post160');
  await tap('[data-act^="like:"]');await wait('[data-act^="like:"][aria-pressed=true]');
  await tap('[data-act^="thread:"]');await p.fill('#body160','Классный выбор!');
  await tap(act('sendComment'));await wait('.comment160');
  await tap('[data-act^="reply:"]');await p.fill('#body160','Согласен');await tap(act('sendComment'));
  await wait('blockquote');await tap('#back160');await tap(act('filter:boards'));await wait('.post160 .board160');
  await tap('[data-act^="remix:"]');await wait('#title160');
  assert.match(await first('#title160').inputValue(),/Моя версия/);
  await tap('#back160');await tap(act('write'));
  await p.fill('#body160','Обзор <script>');await p.selectOption('#drink160',{index:1});
  await p.setInputFiles('#attach160',{name:'photo.png',mimeType:'image/png',buffer:await p.screenshot()});
  await tap(act('sendPost'));await first('.postphoto160').scrollIntoViewIfNeeded();await wait('.postphoto160 img');
  assert.equal(await p.locator('.post160 script').count(),0);
  await tap(act('filter:popular'));await wait('.postphoto160 img');
  console.log('Posts, replies, pin, photos and remix OK');
  await open('season160','.season160');
  if(await p.locator('[data-act^="wear:"]').count()){
   await tap('[data-act^="wear:"]');await wait('text=Снять рамку')
  }else assert.equal(await p.locator('progress').count()>=3,true);
  await tap(act('replay'));await wait('.story160');
  await tap(act('period:year'));await wait(act('period:year')+'[aria-pressed=true]');
  await tap(act('range:previous'));await wait(act('range:previous')+'[aria-pressed=true]');
  await tap(act('range:current'));await wait('.story160');
  await tap(act('period:month'));await wait(act('period:month')+'[aria-pressed=true]');
  await tap(act('next'));await wait('text=Любимая категория');await tap(act('prev'));
  await tap(act('share'));await exportImage();
  await tap('#back160');await wait('.season160');
  await tap('nav [data-tab="3"]');await wait('.account .pin160');
  await tap('.pin160');await wait('.post160 .board160');
  await p.goto(host+'/?demo=passport&as=participant#social');
  await tap(act('write'));await p.fill('#body160','На проверку');
  await p.setInputFiles('#attach160',{name:'photo.png',mimeType:'image/png',buffer:await p.screenshot()});
  await tap(act('sendPost'));await wait('text=На проверке у владельца');
  assert.equal(await p.locator('[data-act^="approve:"]').count(),0);
  await open('social','.post160');await tap('.wide160[data-act="filter:waiting"]');
  await tap('[data-act^="approve:"]');await wait('text=В этом разделе пока нет публикаций.');
  await tap(act('filter:all'));await wait('.postphoto160 img');
  assert.equal(await first('.body160').textContent(),'На проверку');
  assert.deepEqual(errors,[]);
  console.log('Season and Replay OK at',width)
 }finally{await browser?.close();server.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1});
