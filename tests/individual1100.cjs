// Opt-in preview only. All saves use the private in-memory accounts.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const {createStage}=require('../tools/staging.cjs');

(async()=>{
 const small=process.env.NARROW==='1',stage=await createStage();
 stage.listen(0,'127.0.0.1');await once(stage,'listening');
 const host='http://127.0.0.1:'+stage.address().port;
 const browser=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const width=small?320:393,height=small?605:852;
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale:'ru-RU',serviceWorkers:'block',
   colorScheme:small?'light':'dark',reducedMotion:small?'reduce':'no-preference'});
  const faults=[];
  const pending=new Set();
  let offline=false,legacy=false,headers,sequence=0;
  p.on('request',r=>{
   if(r.url().startsWith(host+'/_stage/'))pending.add(r);
   if(r.url()===host+'/_stage/fn'){
    const {name,args}=r.postDataJSON();
    if(name==='profile-style'&&args.op==='wardrobe')
     headers=Object.fromEntries(Object.entries(r.headers()).filter(([k])=>k.startsWith('x-udtl-')))
   }
  });
  p.on('requestfinished',r=>pending.delete(r));
  p.on('requestfailed',r=>pending.delete(r));
  p.setDefaultTimeout(15500);
  p.on('pageerror',err=>{faults.push(err.message);console.error('Visit',sequence,p.url(),err.message)});
  // Observe ordinary saves without intercepting and resuming in-flight feed
  // requests during navigation. Only the offline and legacy cases use mocks.
  await p.route(url=>/^https?:$/.test(url.protocol)&&(url.origin!==host||legacy&&url.pathname==='/_stage/fn'),async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin!==host){faults.push(url.origin);return route.abort()}
   if(url.pathname==='/_stage/fn'){
    const {name,args}=request.postDataJSON();
    if(offline&&name==='profile-style'&&args.op==='wardrobe')
     return route.fulfill({status:503,json:{error:'unavailable'}})
    if(legacy&&name==='profile-style'&&args.op==='get'&&!args.target)
     return route.fulfill({json:{data:{style:{background:'ocean',frame:'plain',title:'legend',badges:[]}}}})
   }
   return route.continue()
  });
  const click=s=>p.locator(s).first().click(),ready=s=>p.waitForSelector(s);
  async function visit(place='profile',owner=false,demo='individual'){
   if(sequence){
    // Saving a look mounts a fresh profile and starts a new event feed.
    // Playwright's earlier networkidle event doesn't cover that request.
    await p.waitForFunction(()=>{
     const count=document.querySelector('#photo-notices b');
     return !count||/^\d+$/.test(count.textContent)
    });
    await p.waitForLoadState('networkidle');
    for(const request of pending){
     const response=await request.response();
     if(response)await response.finished()
    }
   }
   await p.goto(host+'/?demo='+demo+'&layout=profile'+(owner?'':'&as=participant')+'&view='+(++sequence)+'#'+place);
   await p.locator('#launch').waitFor({state:'detached'})
  }
  async function fit(name){
   await p.waitForTimeout(360);
   assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll(
    'main,.piece1100,.piece-text,.sample1100 .identity,.fitting1100,.fitting1100 p,.p19-card,.benefit1100,.goal1100,.detail-sheet'))
    .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.className)),[],name);
   if(process.env.CAPTURE)await p.screenshot({path:path.join(process.env.CAPTURE,name+width+'.png')})
  }
  const motion=selector=>p.locator(selector).evaluate(node=>node.getAnimations({subtree:true})
   .some(a=>a.animationName?.endsWith('1100')));
  async function checkTrim(selector){
   const state=await p.locator(selector).evaluate(frame=>({
    spin:getComputedStyle(frame,':before').transform,
    motion:frame.getAnimations({subtree:true}).filter(a=>a.animationName?.endsWith('1100'))
     .map(a=>[a.animationName,a.effect.getKeyframes().some(k=>k.transform?.includes('rotate'))])
   }));
   assert.equal(state.spin,'none');
   assert.deepEqual(state.motion,small?[]:[['reflection1100',false]])
  }
  async function tab(id){
   await click('[data-style-tab='+id+']');await ready('.for-'+id+' .piece1100')
  }
  async function trial(id,action,check){
   const tile='[data-choice='+id+']';
   await click(tile);await ready('#try1100[open] .sample1100');
   if(check)await check();
   assert(await p.locator('.sample1100 .avatar').evaluate(el=>Math.abs(el.offsetWidth-el.offsetHeight)<=1),id);
   assert.equal(await p.locator('#try1100 [data-wear]').count(),Number(action==='wear'),id);
   if(action==='locked')assert.match(await p.innerText('.benefit1100'),/Закрыто/);
   if(action==='current')assert.match(await p.innerText('.benefit1100'),/Выбрано/);
   await fit(id);
   await click(action==='wear'?'#try1100 [data-wear]':'#try1100 [data-dismiss]');
   await p.locator('#try1100').waitFor({state:'detached'});
   if(action==='wear')await ready(tile+'[aria-pressed=true]')
  }
  async function checkCup(shot){
   await ready('.p19-card.scene-level .frame-level');
   const cup=await p.getAttribute('.p19-card .cup-badge','data-inspect');
   await ready('#p19-wall[data-cup-finish="'+cup+'"]');
   assert.equal(await p.getAttribute('.p19-card','data-cup-finish'),cup);
   const art=await p.locator('#p19-wall .p19-sky .art1100').evaluate(async el=>{
    const img=new Image();
    img.src=getComputedStyle(el).backgroundImage.split('"')[1];
    await img.decode();
    return new URL(img.src).pathname
   });
   assert.equal(art,cup==='10'?'/workshop/themes/pour.svg':'/workshop/themes/cups/'+cup+'.svg');
   await checkTrim('.p19-card .frame-level');
   await fit(shot)
  }
  await visit('profile',false,'cup');await ready('#friends-area [data-friend]');await checkCup('cup');
  await click('[data-pane=collection]');await ready('#p19-collection');await checkCup('cup-collection');
  await click('[data-pane=overview]');await click('#friends-area [data-friend]');
  await ready('#peer .title-founder');await checkCup('cup-friend');await click('#friends-back');
  await click('.p19-gear');await click('#settings');await ready('[data-choice=level][aria-pressed=true]');
  await fit('cup-editor');
  await p.evaluate(()=>{
   window.stylesInMotion=new Set();
   const observer=new MutationObserver(records=>{
    for(const record of records)for(const n of record.addedNodes){
     if(n.classList?.contains('flow190'))stylesInMotion.add(n.classList[1])
    }
   });
   observer.observe(document.querySelector('#p19-editor'),{childList:true,subtree:true})
  });
  await trial('deep','wear',async()=>{
   const active=await p.locator('.sample1100').evaluate(el=>{
    const art=el.querySelector('canvas.flow-material');
    return art?art.getAnimations()[0].effect.getTiming().duration:0
   });
   assert.equal(active,small?0:1680)
  });await tab('frame');await trial('facets','wear');
  assert.deepEqual(await p.evaluate(()=>[...stylesInMotion].sort()),small?[]:['flow-material','flow-rim','flow-sky']);
  await click('[data-choice=level]');await ready('#try1100 .pair-cup input');
  const moving=await p.locator('.pair-cup input').evaluate(n=>{
   n.click();n.click();n.click();
   return !!document.querySelector('.sample1100 .flow-sky')
  });
  assert.equal(moving,!small);
  await ready('.sample1100.scene-level .frame-level');await fit('cup-pair');
  await click('#try1100 [data-wear]');await ready('[data-choice=level][aria-pressed=true]');
  await ready('#p19-editor.scene-level .frame-level');
  assert(await p.isDisabled('#style-save'));
  await tab('background');await trial('deep','wear');await click('#style-save');
  await ready('.p19-card.scene-deep .frame-level');
  await visit('wardrobe',false,'cup');await ready('#p19-editor.scene-deep .frame-level');
  await trial('level','wear');await click('#style-save');await ready('.p19-card.scene-level .frame-level');
  await visit('friend',true,'cup');await ready('#peer .title-taster');await checkCup('cup-public');
  await visit();await ready('.p19-card.scene-space .frame-facets');await ready('#friends-area [data-friend]');
  await fit('identity');
  assert.equal(await motion('.p19-sky'),!small);
  assert.equal(await motion('.p19-card .look-frame'),!small);
  await p.locator('.p19-card').dispatchEvent('pointermove',{clientX:40,clientY:75});
  assert.equal(!!await p.locator('.p19-sky .art1100').evaluate(n=>n.style.transform),!small);
  await p.locator('.p19-card').dispatchEvent('pointerleave');
  assert.equal(await p.locator('.p19-sky .art1100').evaluate(n=>n.style.transform),'');
  await click('#friends-area [data-friend]');await ready('#peer .frame-royal');await ready('#peer .title-founder');
  await fit('friend');await click('#friends-back');
  await click('.p19-gear');await click('#settings');await ready('[data-choice=space]');
  await fit('editor');
  assert.equal(await motion('#style-options'),false);
  for(const patch of [{frame:'royal'},{title:'founder'},{background:'marble'}]){
   const style={background:'ocean',frame:'plain',title:'none',badges:[],...patch};
   const reply=await p.request.post(host+'/_stage/fn',{headers,data:{name:'profile-style',args:{op:'save',style,owner:true}}});
   assert.equal((await reply.json()).data.error,'locked')
  }
  await trial('marble','locked');
  await trial('ice','locked');
  await trial('space','current');
  await trial('deep','wear',async()=>assert.equal(await motion('.sample1100 .art1100'),!small));
  await tab('frame');await fit('frames');
  assert.equal(await motion('#style-options'),false);
  for(const key of ['blaze','arc','chrome','venom','laurel','royal']){
   await trial(key,'locked',async()=>checkTrim('.sample1100 .look-frame'))
  }
  await tab('title');await fit('titles');
  await trial('critic','locked',async()=>assert.match(await p.innerText('.goal1100'),/4 из 25/));
  await trial('monster','locked');await trial('founder','locked');
  await trial('scout','wear');await click('#style-save');
  await ready('.p19-card.scene-deep .title-scout');
  await visit();await ready('.p19-card.scene-deep .title-scout');await fit('ocean');
  await visit('friend',true);await ready('#peer .scene-deep .title-scout');
  await visit('profile',true);await ready('.p19-card.scene-marble .frame-royal');await fit('owner');
  await visit('wardrobe',true);await ready('[data-choice=neon]');
  await trial('neon','wear');await tab('frame');await trial('royal','current');
  await trial('arc','wear');await tab('title');await trial('champion','wear');await click('#style-save');
  await ready('.p19-card.scene-neon .frame-arc');await ready('.p19-card .title-champion');
  await visit('friend');await ready('#peer .scene-neon .title-champion');await fit('night');
  offline=true;legacy=true;await visit('wardrobe');await ready('#style-editor .library-empty button');
  offline=false;await click('#style-editor .library-empty button');
  await ready('#style-message.style-warning');
  await p.fill('#name','ОченьДлинноеИмяБезПробеловДляТеста');
  await p.setInputFiles('#file',path.resolve(__dirname,'../icon-192.png'));
  await ready('#undo-photo:not([hidden])');
  await trial('deep','wear',async()=>{
   await p.waitForFunction(()=>document.querySelector('.sample1100 img.avatar')?.naturalWidth>0);
   assert.match(await p.innerText('.sample1100 .identity'),/ОченьДлинноеИмя/)
  });
  assert.equal(await p.isDisabled('#style-save'),true);
  await tab('title');await trial('none','wear');await ready('#style-save:enabled');
  assert.deepEqual(faults,[]);
  console.log('PASS individual '+width+' try-on, styling, motion, saves, roles, friend, offline, legacy')
 }finally{await browser.close();stage.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
