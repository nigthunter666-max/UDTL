'use strict';
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
async function run(engine,width){
 const server=await createStage();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const host='http://127.0.0.1:'+server.address().port;
 const narrow=width===320;
 let browser,p;
 const errors=[],writes=[];
 try{
  browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH}:{});
  p=await browser.newPage({viewport:{width,height:narrow?589:844},isMobile:true,hasTouch:true,locale:'ru-RU',serviceWorkers:'block',colorScheme:narrow?'light':'dark',reducedMotion:narrow?'reduce':'no-preference'});
  p.setDefaultTimeout(14000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const req=r.request();
   if(new URL(req.url()).origin!==host){errors.push('outbound');return r.abort()}
   if(req.method()==='POST'){
    const {name,args}=req.postDataJSON()||{};
    if(name==='udtl_photo_medals'&&['pin','prism'].includes(args?.op)||name==='profile-style'&&args?.op==='save')writes.push([name,args.op])
   }
   return r.continue()
  });
  const click=s=>p.locator(s).first().tap();
  const ready=s=>p.locator(s).first().waitFor();
  const gone=s=>p.locator(s).waitFor({state:'detached'});
  const dismiss=async()=>{await click('#medal-dialog .dismiss');await gone('#medal-dialog')};
  const go=async q=>{
   await p.goto(host+'/index.html?'+q);await gone('#launch');await click('nav [data-tab="3"]');await ready('.p19-wrap .p19-card');
   assert.equal(new URL(p.url()).searchParams.has('layout'),false);
  };
  const photos=async()=>{await click('[data-pane=overview]');await click('#need-photos');await ready('.photo-medals [data-goal="50"]')};
  const noPin=async()=>{
   await ready('#medal-dialog[open] #medal-name');
   for(const s of ['#medal-pin','#medal-prism','[data-toggle-pin]'])assert.equal(await p.locator('#medal-dialog '+s).isVisible(),false,s);
  };
  await go('demo=medals');
  const xp=await p.innerText('.p19-goal span');
  assert.equal(xp,'3425 XP');
  await click('button.p19-goal');await ready('#xp-ledger');
  assert.match(await p.innerText('#xp-ledger summary'),/3425 XP/);
  await click('#xp-back');await ready('.p19-gear');
  assert.equal(await p.innerText('.p19-goal span'),xp);
  await photos();
  assert.equal(await p.locator('.photo-medals .earned').count(),5);
  assert.match(await p.innerText('.medal-info'),/3425 XP/);
  console.log('PASS 5 earned, 3425 XP');
  await click('#hub-back');await click('[data-pane=awards]');await click('#xp-profile');await click('#xp-ledger summary');
  await ready('#xp-ledger[open] .xp-sum');
  const ledger=await p.innerText('#xp-ledger');
  assert.match(ledger,/2500 XP/);assert.match(ledger,/Медали за фото\s*925 XP/);
  console.log('PASS ledger 2500 XP + 925 XP');
  await click('#xp-back');await click('[data-pane=awards]');await click('.level-link');
  await ready('[data-earned-photo="50"]');
  assert.equal(await p.locator('.award-tile.won[data-earned-photo]').count(),5);
  for(const goal of [1,5,10,25,50]){
   const tile=p.locator('[data-earned-photo="'+goal+'"]');
   const label=await tile.locator('span:not(.medal-art)').first().textContent();
   await tile.tap();await ready('#medal-name');
   assert.equal(await p.textContent('#medal-name'),label);
   await dismiss()
  }
  await click('#achievements-back');
  for(const [id,n] of [['531208644',5],['781509342',3]]){
   await click('[data-pane=overview]');await click('[data-friend="'+id+'"]');await ready('#peer.p19-peer .photo-ribbon');
   if(n===5)await p.locator('#peer .level-line span').filter({hasText:/^3755 XP$/}).waitFor();
   const peerXP=await p.innerText('#peer .level-line span');
   await click('#peer .photo-ribbon');await noPin();
   assert.equal(await p.locator('#medal-dialog [data-choose]').count(),n);
   await click('#medal-dialog [data-choose="5"]');await noPin();await dismiss();
   console.log('PASS friend',n,peerXP,'no photo pin or shelf pin');
   await click('#friends-back')
  }
  assert.deepEqual(writes,[]);
  await click('.p19-card .photo-ribbon');await click('[data-choose="5"]');await click('#medal-pin');
  await ready('#medal-pin[aria-pressed=true]');await dismiss();
  await p.reload();await gone('#launch');await click('nav [data-tab="3"]');await ready('.p19-card .photo-ribbon');
  assert.equal(await p.innerText('.p19-card .photo-ribbon strong'),'Пять ракурсов');
  assert.equal(await p.locator('#medal-notice').count(),0);
  assert.equal(await p.innerText('.p19-goal span'),xp);
  await click('.p19-card .photo-ribbon');await ready('[data-choose="5"][aria-pressed=true]');await ready('#medal-pin[aria-pressed=true]');
  assert.equal(await p.isHidden('#medal-prism'),true);
  console.log('PASS photo pin 5 persists after reload, XP unchanged, no duplicate notice, classic prism absent');
  await click('[data-toggle-pin]');await ready('[data-toggle-pin][aria-pressed=true]');await dismiss();
  await p.reload();await gone('#launch');await click('nav [data-tab="3"]');await ready('.p19-card [data-pin=photo5]');
  assert.equal(await p.innerText('.p19-goal span'),xp);
  console.log('PASS showcase pin 5 persists after reload, XP unchanged',JSON.stringify(writes));
  const before=writes.length;
  await go('as=participant');await photos();await click('.photo-medals .locked[data-goal="50"]');await noPin();
  assert.match(await p.innerText('.mint-copy p'),/0 из 50/);await dismiss();
  assert.equal(writes.length,before);assert.deepEqual(errors,[]);
  console.log('PASS participant 0/50 cannot pin unearned medal, zero extra writes, no external traffic or page errors');
 }catch(e){if(p)console.error('UI',(await p.locator('dialog[open],main').allInnerTexts()).map(s=>s.slice(0,600)),errors);throw e}
 finally{await browser?.close();server.close()}
}
const narrow=process.env.NARROW==='1';
run(narrow?webkit:chromium,narrow?320:390).catch(err=>{console.error(err);process.exitCode=1});
