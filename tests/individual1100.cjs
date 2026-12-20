// Default profile. All saves use the private in-memory accounts.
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
  let offline=false,legacy=false,cacheOnly=false,headers,sequence=0;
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
  await p.route(url=>/^https?:$/.test(url.protocol)&&(url.origin!==host||(legacy||cacheOnly)&&url.pathname==='/_stage/fn'),async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin!==host){faults.push(url.origin);return route.abort()}
   if(url.pathname==='/_stage/fn'){
    const {name,args}=request.postDataJSON();
    if(cacheOnly&&name==='profile-style'&&args.op==='get'&&!args.target)
     return route.fulfill({status:503,json:{error:'unavailable'}})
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
   await p.goto(host+'/?demo='+demo+(cacheOnly?'&layout=classic':'')+(owner?'':'&as=participant')+'&view='+(++sequence)+'#'+place);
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
  async function trial(id,action,check){
   const tile='[data-choice='+id+']';
   await click(tile);await ready('#try1100[open] .sample1100');
   await ready('#try1100 .sample1100.scene-level .frame-level');
   assert.equal(await p.getAttribute('#try1100','data-cup-finish'),await p.getAttribute('#style-editor','data-cup-finish'));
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
  async function checkHeader(){
   const samples=await p.locator('.p19-card .identity').evaluate(el=>{
    const name=el.querySelector('strong'),level=el.querySelector('.p19-lvl');
    const title=el.querySelector('.look-title'),code=el.querySelector('.user-code');
    const original=[name.textContent,level.textContent];
    try{
     level.textContent='Ур. 14';
     return ['Никита','Александр Александрович','Оченьдлинноеимябезпробелов'].map(label=>{
      name.textContent=label;
      const rect=node=>node.getBoundingClientRect();
      return {label,gap:rect(title).top-rect(level).bottom,idGap:rect(code).top-rect(title).bottom,
       fits:[name,level,title,code].every(node=>node.scrollWidth<=node.clientWidth+1&&rect(node).right<=rect(el).right+1),
       button:level.closest('button')?.offsetHeight}
     })
    }finally{[name.textContent,level.textContent]=original}
   });
   for(const row of samples)assert(row.gap>=6&&row.idGap>=-0.5&&row.fits&&(!row.button||row.button>=44),JSON.stringify(row))
  }
  async function checkCup(shot){
   await ready('.p19-card.scene-level .frame-level');
   const cup=await p.locator('.p19-card .cup-badge').evaluate(el=>el.dataset.cupLevel||el.dataset.inspect);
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
   await fit(shot);return cup
  }
  await visit('profile',false,'cup');await ready('#friends-area [data-friend]');await checkCup('cup');
  await click('[data-pane=collection]');await ready('#p19-collection');await checkCup('cup-collection');
  await click('[data-pane=overview]');await click('#friends-area [data-friend]');
  await ready('#peer .title-founder');await checkCup('cup-friend');await click('#friends-back');
  async function editor(){
   await ready('#p19-editor.scene-level .frame-level');
   await ready('[data-choice=none]');
   assert.deepEqual(await p.locator('[data-style-tab]').allTextContents(),['Титулы','Награды']);
   assert.equal(await p.locator('[data-choice=level],[data-choice=space],[data-choice=royal],#style-prism').count(),0);
   const level=await p.getAttribute('#style-editor','data-cup-finish');
   assert.ok(level&&level!=='0');
   assert.ok((await p.innerText('.cup-caption')).includes('Уровень '+level+' ·'));
   assert.ok(await p.isDisabled('#style-save'))
  }
  await click('.p19-gear');await click('#settings');await editor();await fit('cup-editor');
  await trial('taster','current');
  await visit('friend',true,'cup');await ready('#peer .title-taster');await checkCup('cup-public');
  const cacheKey='udtl-style-v1:staging-participant';
  const cached={background:'sunset',frame:'mint',title:'scout',badges:['star','chat','map']};
  await p.evaluate(([key,style])=>localStorage.setItem(key,JSON.stringify(style)),[cacheKey,cached]);
  cacheOnly=true;await visit();await ready('.p19-card .title-scout');await checkCup('old-cache');
  assert.deepEqual(await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),cacheKey),{...cached,background:'level',frame:'level'});
  cacheOnly=false;
  await visit();await ready('.p19-card .title-taster');await ready('#friends-area [data-friend]');
  const participantLevel=await checkCup('identity');
  assert.equal(await p.locator('.p19-card [data-pin]').count(),3);
  assert.equal(await motion('.p19-card .look-frame'),!small);
  await click('#friends-area [data-friend]');await ready('#peer .title-founder');
  const ownerLevel=await checkCup('friend');await click('#friends-back');
  await click('.p19-gear');await click('#settings');await editor();await fit('editor');
  assert.equal(await motion('#style-options'),false);
  for(const patch of [{frame:'royal'},{title:'founder'},{background:'marble'}]){
   const style={background:'ocean',frame:'plain',title:'none',badges:[],...patch};
   const reply=await p.request.post(host+'/_stage/fn',{headers,data:{name:'profile-style',args:{op:'save',style,owner:true}}});
   assert.equal((await reply.json()).data.error,'locked')
  }
  await trial('taster','current',async()=>checkTrim('.sample1100 .look-frame'));
  await trial('critic','locked',async()=>assert.match(await p.innerText('.goal1100'),/4 из 25/));
  await trial('monster','locked');await trial('founder','locked');
  await trial('scout','wear');await click('#style-save');
  await ready('.p19-card.scene-level .title-scout');
  await visit();await ready('.p19-card.scene-level .title-scout');await checkCup('scout');await checkHeader();
  await visit('friend',true);await ready('#peer .scene-level .title-scout');assert.equal(await checkCup('public'),participantLevel);await checkHeader();
  await visit('profile',true);await ready('.p19-card .title-founder');assert.equal(await checkCup('owner'),ownerLevel);
  await visit('wardrobe',true);await editor();await trial('founder','current');
  await trial('champion','wear');await click('#style-save');
  await ready('.p19-card.scene-level .frame-level');await ready('.p19-card .title-champion');
  await visit('friend');await ready('#peer .scene-level .title-champion');assert.equal(await checkCup('night'),ownerLevel);
  await visit('profile',true,'medals');await ready('.p19-card .photo-ribbon');
  assert.equal(await p.locator('.prism-profile,.p19-prismatic').count(),0);
  await checkCup('photo-award');await click('.photo-ribbon');await ready('#medal-dialog[open] #medal-pin');
  assert.ok(await p.isHidden('#medal-prism'));
  await visit('wardrobe',true,'medals');await editor();
  offline=true;legacy=true;await visit('wardrobe');await ready('#style-editor .library-empty button');
  offline=false;await click('#style-editor .library-empty button');
  await ready('#style-message.style-warning');
  await p.fill('#name','ОченьДлинноеИмяБезПробеловДляТеста');
  await p.setInputFiles('#file',path.resolve(__dirname,'../icon-192.png'));
  await ready('#undo-photo:not([hidden])');
  await trial('legend','locked',async()=>{
   await p.waitForFunction(()=>document.querySelector('.sample1100 img.avatar')?.naturalWidth>0);
   assert.match(await p.innerText('.sample1100 .identity'),/ОченьДлинноеИмя/)
  });
  // Editing only the name or photo does not resubmit a legacy locked title.
  await ready('#style-save:enabled');
  await click('[data-style-tab=badges]');await click('.for-badges [data-choice=star]');
  assert.ok(await p.isDisabled('#style-save'));
  await click('[data-style-tab=title]');
  await trial('none','wear');await ready('#style-save:enabled');
  assert.deepEqual(faults,[]);
  console.log('PASS individual '+width+' automatic cup styling, old cache, title try-on, motion, saves, roles, friend, offline, legacy')
 }finally{await browser.close();stage.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
