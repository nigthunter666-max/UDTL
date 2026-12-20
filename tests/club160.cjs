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
  await tap('nav [data-tab="1"]');await tap('[data-open160=boards]');await wait('.sample160');
  assert.equal(await p.locator(act('feed')).count(),0);await tap('#back160');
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
  await tap(act('export'));await exportImage();assert.equal(await p.locator(act('publish')).count(),0);
  await p.reload();await wait(act('edit:0'));await tap(act('edit:0'));
  assert.equal(await first('#title160').inputValue(),'Пробная подборка');
  await wait('.berry [data-drop="1"] .tile160');
  await open('awards','.archive-frames .coin160');
  assert.equal(await p.locator('[data-frame],.archive-frames button').count(),0);
  await tap('#achievements-back');await wait('.account.scene-level .frame-level');
  assert.equal(await p.locator('.account.wear160').count(),0);
  await tap('[data-pane=awards]');await tap('.level-link');await wait('.archive-frames .coin160');
  assert.deepEqual(errors,[]);
  console.log('Private drafts, export and archived commemorative medals OK at',width)
 }finally{await browser?.close();server.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1});
