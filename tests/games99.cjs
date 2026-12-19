const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const {createStage}=require('../tools/staging.cjs');
(async()=>{
 const small=process.env.NARROW==='1',stage=await createStage();
 stage.listen(0,'127.0.0.1');await once(stage,'listening');
 const host='http://127.0.0.1:'+stage.address().port;
 const b=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const context=await b.newContext({viewport:small?{width:320,height:640}:{width:390,height:844},deviceScaleFactor:1,
   locale:'ru-RU',hasTouch:true,isMobile:true,serviceWorkers:'block',colorScheme:small?'light':'dark',
   reducedMotion:small?'reduce':'no-preference'});
  const errors=[];
  context.setDefaultTimeout(13000);
  context.on('page',p=>p.on('pageerror',err=>{errors.push(err.message);console.error(err.message)}));
  await context.addInitScript(()=>{
   Object.defineProperty(navigator,'share',{value:async d=>{window.shared=d}});
   Object.defineProperty(navigator,'canShare',{value:()=>true});
  });
  let offline=false;
  await context.route(/^https?:/,r=>{
   const url=new URL(r.request().url());
   if(url.origin!==host){errors.push(url.origin);return r.abort()}
   if(offline&&url.pathname==='/_stage/rpc'&&r.request().postDataJSON().name==='udtl_play99')return r.fulfill({status:503,body:''});
   return r.continue()
  });
  const a=await context.newPage();
  const tap=(s,page=a)=>page.locator(s).first().click(),ready=(s,page=a)=>page.waitForSelector(s);
  const shot=async(name,page=a)=>{
   await page.waitForTimeout(process.env.CAPTURE?720:320);
   if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/'+name+(small?'-small':'')+'.png'});
   assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('main,#play99,.surface,fieldset,.line99,.trophies99 button')]
    .filter(x=>x.scrollWidth>x.clientWidth+1&&x.clientWidth).map(x=>[x.className,x.scrollWidth,x.clientWidth])),[])
  };
  await a.goto(host+'/index.html?demo=games#games');
  await a.locator('#launch').waitFor({state:'detached'});
  await ready('#friend99');await shot('start');
  await a.selectOption('#friend99',{label:'Соня'});
  await tap('[data-op=quiz]');await a.getByText(/Нужны пять/).waitFor();
  await a.selectOption('#friend99',{label:'Мира'});
  await tap('[data-op=quiz]');
  let points=0;
  for(let i=1;i<=5;i++){
   await ready('[data-guess=S]');
   assert.match(await a.locator('.score99').innerText(),new RegExp('Раунд '+i+' из 5'));
   if(i===1)await shot('round');
   await a.locator('[data-guess=A]').evaluate(b=>{b.click();b.click()});
   await ready('.reveal99');
   const [mine,peer]=await a.locator('.reveal99 .tier').allTextContents();
   assert.equal(mine,'A');assert.ok('SABCDF'.includes(peer));
   points+=peer==='A'?2:'SB'.includes(peer)?1:0;
   if(i===1)await shot('reveal');
   await tap('[data-op=next]')
  }
  await ready('.big99');await shot('score');
  assert.equal(await a.locator('.big99').textContent(),points+' / 10');
  await tap('[data-op=rematch]');await ready('[data-guess=S]');await tap('[data-op=home]');
  await ready('[data-quiz]');assert.equal(await a.locator('[data-quiz]').count(),2);
  await tap('.won[data-trophy="0"]');await ready('.award-stage canvas');await shot('medal');
  await tap('[data-toggle-pin]:enabled');await ready('[data-toggle-pin][aria-pressed=true]:enabled');
  await tap('.award-dialog .dismiss');
  await a.locator('.award-dialog').waitFor({state:'detached'});
  const retired='#drink99,[data-op=invite],[data-op=telegram],[data-vote],[data-op=taste],[data-op=leave],[data-alert99=tasting]';
  assert.deepEqual(await a.locator('.tabs99 button:visible').allTextContents(),['Угадай','Архив','Сезон']);
  await a.locator('[data-mode99="1"]').press('Enter');await ready('[data-room]');await shot('archive');
  assert.equal(await a.locator('[data-room]').count(),1);
  assert.equal(await a.locator(retired+',.prefs99').count(),0);
  assert.ok(await a.locator('#play99 h2').evaluate(el=>el===document.activeElement));
  await a.locator('.tabs99').evaluate(t=>{for(const i of [2,0,1])t.children[i].click()});
  await tap('[data-room]');await ready('.reveal99');await shot('result');
  assert.equal(await a.locator(retired).count(),0);
  const p=await context.newPage();
  const legacy=host+'/index.html?demo=games&as=participant#tasting/dddd0000-0000-0000-0000-00000000000';
  await p.goto(legacy+'1');await p.locator('#launch').waitFor({state:'detached'});
  await ready('.reveal99',p);
  assert.deepEqual(await p.locator('.reveal99 .tier').allTextContents(),['B','S']);
  await tap('[data-op=home]',p);await ready('[data-room]',p);
  // Let the fixture finish warming photos before replacing its document.
  // WebKit reports cancelled fetches as page errors during navigation.
  await p.waitForLoadState('networkidle');
  await p.goto(legacy.replace('#','&old=1#')+'2');await p.locator('#launch').waitFor({state:'detached'});
  await ready('[data-room]',p);
  assert.match(await p.locator('#status99').innerText(),/Результат недоступен/);
  assert.equal(await p.locator(retired+',.reveal99').count(),0);
  assert.doesNotMatch(await p.locator('#play99').innerText(),/Незаконченная/);
  await p.waitForLoadState('networkidle');await p.close();await a.bringToFront();
  assert.deepEqual(await a.locator('.reveal99 .tier').allTextContents(),['S','B']);
  assert.equal(await a.locator('.axis99').count(),4);
  await tap('[data-op=share]');await ready('#tier-export a:visible');
  await a.waitForFunction(()=>document.querySelector('#tier-export img')?.naturalWidth>0);
  assert.deepEqual(await a.locator('#tier-export img').evaluate(el=>[el.naturalWidth,el.naturalHeight]),[1080,1350]);
  if(process.env.CAPTURE&&!small)require('node:fs').writeFileSync(process.env.CAPTURE+'/taste.png',Buffer.from(await a.locator('#tier-export img')
   .evaluate(async el=>Array.from(new Uint8Array(await (await fetch(el.src)).arrayBuffer())))));
  await tap('.export-actions button');assert.equal(await a.evaluate(()=>window.shared.files[0].type),'image/png');
  await tap('#tier-export .dismiss');await tap('[data-mode99="2"]');await ready('.runs99');await shot('season');
  assert.deepEqual(await a.locator('.runs99 b').allTextContents(),['6','3','3']);
  await tap('[data-season]');await ready('.award-stage canvas');await tap('.award-dialog .dismiss');
  await tap('.prefs99 summary');await ready('[data-alert99=finish]:enabled');await tap('[data-alert99=finish]');await ready('[data-alert99=finish][aria-checked=true]');
  assert.equal(await a.locator(retired).count(),0);
  await tap('#back99');await ready('[data-pin=lens99]');
  await tap('nav [data-tab="4"]');await ready('#games99-open');
  // An unsized SVG can squeeze the label without overflowing the button.
  const entry=await a.locator('#games99-open').evaluate(button=>{
   const [pad,text]=button.children;
   return {icons:[pad].map(el=>[el.clientWidth,el.clientHeight]),
    textWidth:text.clientWidth,buttonWidth:button.clientWidth,wraps:text.scrollWidth<=text.clientWidth+1}
  });
  assert.deepEqual(entry.icons,[small?[19,19]:[21,21]]);
  assert(entry.wraps&&entry.textWidth>entry.buttonWidth/2,'game label should have most of the row');
  assert.doesNotMatch(await a.innerText('#games99-open'),/дегустац/i);
  offline=true;
  await a.locator('#games99-open').press('Enter');await ready('#retry99');
  assert.match(await a.innerText('#status99'),/Нет связи/);
  offline=false;await tap('#retry99');await ready('[data-quiz]');assert.equal(await a.locator('[data-quiz]').count(),2);
  await a.goto(host+'/index.html?demo=activity#duel-result/aaaa0000-0000-0000-0000-000000000003');
  await a.locator('#launch').waitFor({state:'detached'});
  await ready('dialog.victory99 canvas');await shot('victory');
  assert.match(await a.locator('dialog.victory99').innerText(),/835 : 720 XP/);
  if(small)assert.equal(await a.locator('.award-spark').count(),0);
  await tap('.award-dialog .dismiss');await tap('[data-game] [data-prize]');await ready('dialog.victory99 canvas');
  assert.deepEqual(errors,[]);
  console.log('PASS',small?'WebKit / 320 reduced':'Chromium / 390','1.0.1 quiz, private archive, old links, image export, medals, streaks, season, alerts, retry and victory')
 }finally{await b.close();stage.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
