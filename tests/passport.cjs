const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const {createStage}=require('../tools/staging.cjs');
(async()=>{
 const small=process.env.NARROW==='1';
 if(small)process.env.STAGE_DEMO='passport';
 const stage=await createStage();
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
  let offline=false,artRequests=0;
  await context.route(/^https?:/,r=>{
   const url=new URL(r.request().url());
   if(url.pathname==='/workshop/collection-art.mjs')artRequests++;
   if(url.origin!==host){errors.push(url.origin);return r.abort()}
   if(offline&&url.pathname==='/_stage/rpc'&&r.request().postDataJSON().name==='udtl_compass100')return r.abort();
   return r.continue()
  });
  const a=await context.newPage();
  const tap=(s,page=a)=>page.locator(s).first().click(),ready=(s,page=a)=>page.waitForSelector(s);
  const shot=async(name,page=a)=>{
   await page.waitForTimeout(process.env.CAPTURE?720:320);
   if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/'+name+(small?'-small':'')+'.png'});
   assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('main,#book100,#home100,.surface,.map100,.row100')]
    .filter(x=>x.scrollWidth>x.clientWidth+1&&x.clientWidth).map(x=>[x.className,x.scrollWidth,x.clientWidth])),[])
  };
  const landing=host+(small?'/?test=1':'/index.html?demo=passport');
  const go=async(page,suffix='')=>{
   const response=await page.goto(landing+suffix);
   if(!suffix)assert.equal(response.request().redirectedFrom(),null,'open directly in the embedded browser');
   await page.locator('#launch').waitFor({state:'detached'})
  };
  await go(a);await ready('#home100');await shot('overview');
  assert.deepEqual(await a.locator('#home100>div,#home100>section').evaluateAll(nodes=>nodes.map(el=>el.id||el.className)),['summary171','rank-block171','home-picks']);
  await tap('.pass100');await ready('[data-do=founder]');
  await shot('chart');assert.equal(await a.locator('[data-axis100]').count(),4);
  const old=await a.innerText('#explain100');await tap('[data-axis100="2"]');
  assert.notEqual(await a.innerText('#explain100'),old);
  await tap('[data-do=founder]');await ready('.award-stage canvas[aria-keyshortcuts]');
  assert.match(await a.innerText('.award-dialog'),/№ 00001/);
  await tap('.award-stage canvas');await tap('.award-dialog .dismiss');
  await tap('[data-do=share]');await ready('#tier-export a:visible');
  await a.waitForFunction(()=>document.querySelector('#tier-export img')?.naturalWidth>0);
  assert.deepEqual(await a.locator('#tier-export img').evaluate(el=>[el.naturalWidth,el.naturalHeight]),[1080,1350]);
  if(process.env.CAPTURE&&!small)require('node:fs').writeFileSync(process.env.CAPTURE+'/passport.png',Buffer.from(await a.locator('#tier-export img')
   .evaluate(async el=>Array.from(new Uint8Array(await (await fetch(el.src)).arrayBuffer())))));
  await tap('.export-actions button');assert.equal(await a.evaluate(()=>window.shared.files[0].type),'image/png');
  await tap('#tier-export .dismiss');await tap('#back100');
  await tap('#layout100');await tap('[data-next=guide]');await shot('guide');
  await tap('[data-do=more]');await tap('[data-do=more]');await ready('[data-do=scan]');
  await tap('[data-do=skip]');await tap('[data-id=card][data-shift="1"]');await tap('[data-do=save]');
  await go(a);await ready('#home100>.rank-block171:first-child');
  await tap('nav [data-tab="4"]');await ready('#club-index');
  for(const key of ['collections','together','duel'])assert(await a.locator('[data-route100="'+key+'"]').isVisible());
  assert.equal(artRequests,0,'only fetch collection artwork when opening the catalogue');
  await tap('[data-route100=collections]');await ready('#peer100');await shot('collections');
  assert.equal(artRequests,1);
  await a.locator('[data-award="1"]').scrollIntoViewIfNeeded();
  await ready('[data-award="1"] .medal-art[style]');
  assert.equal(await a.locator('[data-award]').count(),112);
  assert.equal(await a.locator('[data-group]').count(),112);
  assert.equal(await a.locator('[data-award="1"] .medal-art').getAttribute('aria-label'),'Языки пламени');
  assert.match(await a.locator('[data-award="2"] .medal-art').getAttribute('aria-label'),/монстр/);
  assert.match(await a.locator('[data-award="3"] .medal-art').getAttribute('aria-label'),/Золотая буква А/);
  const {emblems}=await import('../workshop/collection-art.mjs');
  const {collections}=await import('../workshop/passport.mjs');
  const {brandIndex,brandNames}=await import('../supabase/functions/profile-style/collections.mjs');
  const drinks=[...emblems.keys()].flatMap(name=>[' One',' Two'].map(s=>({
   cat:['Боржоми','Байкал'].includes(name)?'Вода':'Энергетики',name:name+s,ratings:[]})));
  const sets=collections([{items:drinks}],'self');
  assert.equal(sets.length,132);
  assert.deepEqual(new Set(sets.map(g=>g.label)),new Set(emblems.keys()));
  assert.equal(new Set([...emblems.values()].map(m=>m.layers.map(l=>l.d).join())).size,sets.length);
  const linesFor=(names,cat='Энергетики')=>{
   const ids=names.map(name=>brandIndex({cat,name}));
   return [...brandNames].filter((_,i)=>ids.filter(n=>n===i).length>=2)
  };
  assert.deepEqual(linesFor(['Берн','Бёрн','Монстр','Monster']),['Burn','Monster Energy']);
  for(const [label,...names] of [
   ['Adrenaline Rush','Адреналин Раш','AdrenalinRush Zero'],
   ['Red Bull','RedBull','Редбул зелёный'],['LIT Energy','Лит Манго','Lit Energy Original'],
   ['HQD Energy','Ашкуди','HQD Energy Mango'],['E-ON','Eon','Е-ОН лимон'],
   ['Flash Up','Флэшап','Flash Energy Lime'],['Black Monster','Black Monster','Блэк Монстр Khaos'],
   ['Tornado','Энергетический напиток торнадо ориджинал','Tornado Energy Skill'],
   ['Байкал Natural Energy','Байкал Natural Energy','Baikal Energy'],['Borjomi Energia','Боржоми Энергия','Borjomi Energia Citrus']
  ])assert.deepEqual(linesFor(names),[label]);
  assert.deepEqual(linesFor(['LIT Energy','Liter Cola','HQD','Energy Drink','Energy Drink 2']),[]);
  assert.deepEqual(linesFor(['Prime Energy','Prime Energy Blue','Сова','Сова Апельсин'],'Сок'),[]);
  const input=a.locator('#line-query');
  const search=async term=>input.fill(term);
  await search('ашкуди');await search('еон');await search('адреналин');
  assert.equal(await a.locator('[data-group]:visible').count(),1);
  await ready('[data-award="3"] .medal-art[style]');
  await tap('[data-award="3"]');await ready('.award-stage canvas[data-side=front]');
  assert.match(await a.innerText('.award-dialog'),/Adrenaline Rush/);await shot('rush');await tap('.award-dialog .dismiss');
  await a.locator('.award-dialog').waitFor({state:'detached'});
  await search('Лит');await tap('[data-group="30"]');await ready('[data-do=award]');
  await tap('#back100');assert.equal(await input.inputValue(),'Лит');
  await search('незнакомый бренд');await ready('#line-empty');await tap('[data-do=clear]');
  assert.equal(await input.inputValue(),'');
  await a.locator('[data-award]').last().scrollIntoViewIfNeeded();
  await a.waitForFunction(()=>document.querySelector('[data-line]:last-child .medal-art').style.backgroundImage.includes('data:image/png'));
  const icons=await a.locator('[data-award] .medal-art[style]').evaluateAll(nodes=>nodes.map(el=>el.style.backgroundImage));
  assert(icons.length>3);assert.equal(new Set(icons).size,icons.length);
  assert(icons.every(url=>url.includes('data:image/png')));
  await a.selectOption('#peer100',{label:'Мира'});await tap('[data-award="1"]');
  const model=a.locator('.award-stage canvas');
  await ready('.award-stage canvas[data-side=front]');assert.match(await a.innerText('.award-dialog'),/Burn/);
  assert.equal(await a.locator('.replay-award').count(),1);
  await model.tap();await ready('.award-stage canvas[data-side=back]');
  await model.press('Home');await ready('.award-stage canvas[data-side=front]');
  await tap('.award-dialog .dismiss');await tap('[data-award="2"]');
  await ready('.award-stage canvas[data-side=front]');assert.match(await a.innerText('.award-dialog'),/Monster Energy/);
  assert.equal(await a.locator('.replay-award').count(),0);
  await tap('.award-dialog .dismiss');
  await tap('[data-group="0"]');await tap('[data-filter="1"]');
  assert.equal(await a.locator('#flavours121 .product100').count(),10);
  assert(await a.locator('[data-product]').count()>0);
  assert.match(await a.innerText('#book100'),/Мира ·/);
  await tap('[data-product]');await ready('.drink');await tap('#to-picks');await ready('#peer100');
  await ready('[data-filter="1"][aria-pressed=true]');await tap('#back100');await tap('#back100');
  await tap('nav [data-tab="4"]');offline=true;
  await tap('[data-route100=together]');await ready('[data-do=reload]');offline=false;
  await tap('[data-do=reload]');await ready('[data-person]');await shot('peers');
  await a.locator('[data-person]').filter({hasText:'Мира'}).click();await ready('#choose100');await shot('together');
  await tap('[data-do=compare]');await ready('#peer100');
  assert.equal(await a.locator('#peer100 option:checked').innerText(),'Мира');await tap('#back100');
  await ready('#choose100');await tap('[data-choose]');
  await tap('[data-do=want]');await ready('[data-do=want]:disabled');await tap('[data-do=send]');
  await ready('[data-do=send]:disabled');assert.equal(await a.locator('[data-remove]').count(),2);
  const guest=await context.newPage();await go(guest,'&as=participant#together');
  await tap('[data-person]',guest);await ready('[data-remove]',guest);
  assert.equal(await guest.locator('[data-remove]').count(),2);
  assert.match(await guest.innerText('#book100'),/От друга/);
  await tap('[data-remove]',guest);await guest.waitForFunction(()=>document.querySelectorAll('[data-remove]').length===1);
  await tap('[data-do=reload]');await a.waitForFunction(()=>document.querySelectorAll('[data-remove]').length===1);
  await go(a,'#passport');await tap('[data-product]');await tap('#edit');await tap('#taste100');
  await ready('.taste-fields');assert.equal(await a.locator('.taste-fields input:checked').count(),4);
  await tap('#taste100');assert.equal(await a.locator('.taste-fields').count(),0);
  await go(a,'&brand=adrenaline#collections');await ready('#peer100');
  assert.equal(await input.inputValue(),'adrenaline');
  assert.equal(await a.locator('[data-group]:visible').count(),1);
  await ready('[data-group="3"]');
  await go(a,'#games');await ready('#friend99');
  assert.deepEqual(await a.locator('.tabs99 button:visible').allTextContents(),['Угадай','Сезон']);
  await go(a,'#tasting');await ready('#play99 .surface');
  assert.match(await a.innerText('#play99'),/Старые приглашения больше не действуют/);
  await tap('[data-mode99="0"]');await ready('#friend99');
  assert.equal(await a.locator('[data-mode99="1"]:visible').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS',small?'WebKit / 320 reduced':'Chromium / 390','1.0 onboarding, layout, passport, award, share, friend collections, retry, shared list, advice, optional taste')
 }finally{await b.close();stage.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
