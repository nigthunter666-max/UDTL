'use strict';
// Browser tests use an ephemeral UDTL service. Device permission is simulated.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const {once}=require('node:events');

(async()=>{
 const {rarity,collect}=await import('../workshop/cards.mjs');
 assert.deepEqual([0,1,5,6,15,16,30,31,100].map(n=>rarity(n,100)),[0,1,1,2,2,3,3,4,4]);
 assert.equal(rarity(0,0),0);
 const d={name:'Мята',ratings:[{author:'a',at:10},{author:'b'}]},f={name:'Чай',ratings:[{author:'a',at:20}]};
 const rows=[{items:[d,f]}];
 assert.deepEqual(collect(rows,'a',r=>r.at),{total:2,mine:[f,d]});
 assert.deepEqual(collect(rows,'c',r=>r.at).mine,[]);
 const server=await createStage();
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const host='http://127.0.0.1:'+server.address().port;
 const small=process.env.NARROW==='1',engine=small?webkit:chromium;
 const b=await engine.launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const w=small?320:390,errors=[];
  const p=await b.newPage({viewport:{width:w,height:small?640:844},hasTouch:true,isMobile:true,locale:'ru-RU',
   colorScheme:small?'light':'dark',reducedMotion:small?'reduce':'no-preference'});
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(17000);
  let requests=0;
  await p.route(/^https?:/,r=>{
   const url=new URL(r.request().url());
   if(url.origin!==host){errors.push(url.origin);return r.abort()}
   if(url.pathname==='/workshop/cards.mjs')requests++;
   return r.continue()
  });
  await p.addInitScript(()=>{
   window.permission='denied';window.attempts=0;
   Object.defineProperty(window,'DeviceOrientationEvent',{value:{requestPermission:async()=>{window.attempts++;return window.permission}}});
   window.held=false;
   new MutationObserver(()=>{if(document.querySelector('#launch')&&document.querySelector('#cards170[open]'))window.held=true}).observe(document,{subtree:true,childList:true})
  });
  const click=s=>p.locator(s).first().tap();
  const close=async()=>{await click('#cards170 .dismiss');await p.locator('#cards170').waitFor({state:'detached'})};
  const go=async route=>{await p.goto(host+'/?demo='+route);await p.locator('#launch').waitFor({state:'detached'})};
  const fits=async()=>{
   const clipped=await p.locator('#cards170,.card170,.name170,.line170,.stats170,.foot170').evaluateAll(nodes=>
    nodes.filter(el=>el.clientWidth+1<el.scrollWidth).map(el=>el.className||el.id));
   assert.deepEqual(clipped,[])
  };
  const still=()=>p.waitForFunction(()=>document.querySelector('.card170')?.style.transform==='none');
  const tilted=()=>p.waitForFunction(()=>parseFloat(document.querySelector('.card170')?.style.transform.split('(')[1])>3);
  const orient=(beta,gamma)=>p.evaluate(([beta,gamma])=>{
   const e=new Event('deviceorientation');Object.assign(e,{beta,gamma});window.dispatchEvent(e)
  },[beta,gamma]);

  await go('passport#burn');await p.waitForSelector('.open170');assert.equal(requests,0);
  await click('.open170');await p.waitForSelector('.loaded170');
  assert.equal(await p.textContent('.name170 h3'),'Burn Original');
  assert.deepEqual(await p.locator('.stats170 dd').allTextContents(),['65','4','B']);
  await fits();await click('.why170');await p.waitForSelector('#rules170:visible');
  assert.match(await p.innerText('#rules170'),/4 из 6/);
  await click('.why170');await still();
  if(small){
   assert.equal(await p.isVisible('.phone170'),false);
   await p.emulateMedia({reducedMotion:'no-preference'})
  }
  assert.equal(await p.evaluate(()=>window.attempts),0);
  await click('.phone170');await p.waitForSelector('.hint170:has-text("Нет доступа")');
  const stage=p.locator('.stage170'),box=await stage.boundingBox(),x=box.x+box.width*.5,y=box.y+box.height*.52;
  await p.mouse.move(x,y);await p.mouse.down();
  await p.mouse.move(x+box.width*.38,y-52,{steps:5});await tilted();
  const sheen=await p.locator('.foil170').evaluate(el=>el.style.transform);
  await p.mouse.up();await still();
  assert.notEqual(await p.locator('.foil170').evaluate(el=>el.style.transform),sheen);
  await p.evaluate(()=>window.permission='granted');await click('.phone170');
  await p.waitForSelector('.phone170[aria-pressed=true]');
  await orient(31,2);await orient(34,24);
  // WebKit can expose a 90° screen rotation even with a portrait viewport.
  await p.waitForFunction(()=>{
   const transform=document.querySelector('.card170').style.transform;
   return Array.from(transform.matchAll(/rotate[XY]\(([-.0-9]+)deg/g)).some(m=>Math.abs(Number(m[1]))>10)
  });
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.locator('.phone170').waitFor({state:'hidden'});await still();
  await orient(32,19);assert.equal(await p.isVisible('.phone170'),false);
  await close();await orient(42,8);
  assert.equal(await p.locator('.open170').evaluate(el=>el===document.activeElement),true);
  console.log('PASS detail, movement, permission, return to center, reduced motion and focus');

  await p.emulateMedia({reducedMotion:small?'reduce':'no-preference'});
  await go('cards#cards');await p.waitForSelector('.loaded170');
  assert.equal(await p.evaluate(()=>window.held),false);
  for(const [i,name] of ['Легендарная','Эпическая','Редкая','Обычная'].entries()){
   if(i)await click('.next170');
   await p.waitForSelector('.art170.loaded170');await still();await fits();
   assert.equal((await p.innerText('.line170 span')).trim(),name);
   assert.match(await p.getAttribute('.credit170 a','href'),/^https:\/\/world.openfoodfacts.org\/product\/\d+$/);
   assert.equal(await p.locator('.count170').innerText(),(i+1)+' из 6')
  }
  await p.keyboard.press('ArrowLeft');assert.equal(await p.textContent('.count170'),'3 из 6');
  await p.locator('.next170').evaluate(btn=>{for(let i=0;i<10;i++)btn.click()});
  await p.waitForSelector('.loaded170');assert.equal(await p.textContent('.count170'),'1 из 6');
  await p.keyboard.press('Escape');await p.locator('#cards170').waitFor({state:'detached'});
  await click('[data-pane=collection]');await click('[data-open160=cards]');await p.waitForSelector('.loaded170');
  assert.equal(await p.locator('#cards170').count(),1);
  await close();console.log('PASS four finishes, album, credits, fast navigation and close');

  await go('catalogue#scans');await click('.scan-start .scan-button');
  await p.setInputFiles('#scan-photo','tests/fixtures/4600494223013.png');
  await click('.product-card .open170');await p.waitForSelector('.card170');
  assert.match(await p.innerText('.line170 span'),/Без оценок/);
  assert.deepEqual(await p.locator('.stats170 dd').allTextContents(),['—','0','—']);
  await close();await p.waitForSelector('#send');
  assert.deepEqual(errors,[]);console.log('PASS unranked scan at',w)
 }finally{await b.close();server.close()}
})().catch(err=>{console.error(err);process.exit(1)});
