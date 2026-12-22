// Compare the default profile with the classic layout using only local staging accounts.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const {createStage}=require('../tools/staging.cjs');

(async()=>{
 const small=process.env.NARROW==='1',stage=await createStage({legacyProfile:true});
 stage.listen(0,'127.0.0.1');await once(stage,'listening');
 const host='http://127.0.0.1:'+stage.address().port;
 const browser=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const width=small?320:393,height=small?605:852;
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale:'ru-RU',serviceWorkers:'block',
   colorScheme:small?'light':'dark',reducedMotion:small?'reduce':'no-preference'});
  const faults=[];
  let visit=0,empty=false,offline=false,failStyle=false,saves=0;
  p.setDefaultTimeout(16000);
  p.on('pageerror',err=>{faults.push(err.message);console.error(err.message)});
  await p.route(/^https?:/,async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin!==host){faults.push(url.origin);return route.abort()}
   if(failStyle&&url.pathname==='/_stage/fn'){
    const {name,args}=request.postDataJSON();
    if(name==='profile-style'&&args.op==='save')return route.abort()
   }
   if(url.pathname==='/_stage/rpc'){
    const {name,args}=request.postDataJSON();
    if(args?.op==='profile')saves++;
    if(offline&&name==='udtl_social35')return route.abort();
    if(empty&&name==='udtl_xp57'&&args.op==='get'){
     const res=await route.fetch(),json=await res.json();
     json.data.entries20=json.data.entries20.filter(r=>r.author!=='self');
     json.data.identity.nick='ОченьДлинноеИмяБезПробеловДляТеста';
     return route.fulfill({response:res,json})
    }
   }
   return route.continue()
  });
  const click=s=>p.locator(s).first().click(),ready=s=>p.waitForSelector(s);
  const items=s=>p.locator(s).count();
  const participant='passport&as=participant';
  async function go(demo,hash='profile',preview=true){
   await p.goto(host+'/?demo='+demo+'&visit='+(++visit)+(preview?'':'&layout=classic')+'#'+hash);
   await p.locator('#launch').waitFor({state:'detached'});
   await ready(hash==='friend'?'#peer .account':'.account')
  }
  async function fit(key){
   await p.waitForTimeout(330);
   assert.deepEqual(await p.evaluate(()=>Array.from(document.querySelectorAll('main,.identity,.p19-nav,.p19-nav button,.p19-gear,.p19-earned,.look-rack,.p19-item,.p19-stats,.p19-pass,.p19-cover,#p19-tools,.p19-saved'))
    .filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>[x.className,x.scrollWidth,x.clientWidth])),[]);
   if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+key+width+'.png'})
  }
  await go(participant,'profile',false);
  await ready('#friends-area [data-friend]');
  assert.equal(await items('.p19-card'),0);
  assert.equal(await items('#p19-wall'),0);
  await fit('before');
  await click('#friends-area [data-friend]');await ready('#peer .mine-row');await fit('friend-before');
  const oldY=(await p.locator('#peer .mine-row').first().boundingBox()).y;

  await go(participant);await ready('#friends-area [data-friend]');await fit('after');
  const cup='.p19-card .cup-badge';
  const ownLevel=Number(await p.getAttribute(cup,'data-inspect'));
  const checkCup=async()=>{
   const bounds=await p.locator(cup).boundingBox();
   assert.ok(bounds.width>=64&&bounds.y>=0&&bounds.y+bounds.height<height-70);
   assert.equal(await items('main .cup-badge'),1);
   const wall=await p.locator('#p19-wall').boundingBox();
   assert.ok(wall.height>=height-1&&wall.width>=width-1)
  };
  await checkCup();
  await click('[data-pane=collection]');await checkCup();
  await click('[data-pane=awards]');await checkCup();
  await click(cup);await ready('.cup-dialog .cup-view button');await click('.cup-dialog .dismiss');
  await click('[data-pane=overview]');
  assert.deepEqual(await p.locator('.p19-stats b').allTextContents(),['25','4','1']);
  assert.equal(await items('.p19-tile'),3);
  assert.equal(await items('.p19-month,[data-spotlight]'),1);
  assert.equal(await items('#mod-center'),0);
  assert.equal(await items('#photo-notices'),1);
  await click('#photo-notices');await ready('#notify-open');await click('#notices-back');
  await click('#pass-entry100');await ready('[data-section-tab=stats]');await click('#back100');
  await click('[data-top]');await click('#to-profile');await ready('.p19-tile');
  await click('[data-stat=reviews]');assert.equal(await items('[data-entry190]'),4);
  await click('[data-entry190]');await click('#to-profile');await ready('[data-read190=reviews][aria-pressed=true]');
  await click('[data-read190=ratings]');await click('[data-more190]');
  assert.equal(await items('[data-entry190]'),25);
  await click('[data-entry190="24"]');await click('#to-profile');await ready('[data-entry190="24"]');
  await click('[data-library=favorites]');await click('#library-back');await ready('#p19-collection');
  await click('[data-stat=ratings]');await ready('[data-read190=ratings][aria-pressed=true]');
  assert.equal(await items('[data-to-awards],[data-show-all]'),0);
  assert.match(await p.innerText('.p19-goal'),/XP/);
  await click('[data-pane=awards]');await ready('[data-won]');
  await fit('awards');
  await click('[data-won]');await click('dialog.award-dialog .dismiss');
  await click('[data-rack]');await click('#style-back');await ready('#p19-awards');
  await click('.level-link');
  await ready('.award-tile.won[data-award]');await ready('.award-tile.locked[data-award]');
  assert.equal(await p.locator('#award-body .award-grid').first().locator('.locked').count(),0);
  await click('#history-view');await ready('[data-replay]');
  await click('#achievements-back');await ready('#p19-awards');
  await p.evaluate(()=>{for(const key of ['overview','collection','awards','overview'])
   document.querySelector('[data-pane='+key+']').click()});
  assert.equal(await items('.p19-panel:not([hidden])'),1);
  await ready('#p19-overview');
  if(small)assert.equal(await p.locator('#p19-overview').evaluate(el=>el.getAnimations().length),0);
  await click('.p19-gear');await ready('#p19-tools');await fit('settings');
  await p.keyboard.press('Escape');await p.locator('#p19-tools').waitFor({state:'hidden'});
  await click('.p19-gear');await click('#theme');await ready('#theme-picker');await click('#theme-picker .dismiss');
  await click('.p19-gear');assert.equal(await items('#style-open'),0);
  await click('#settings');await ready('#name');await ready('[data-choice=taster]');await fit('edit-profile');
  assert.equal(await items('#p19-wall'),0);
  await click('#style-back');
  await click('[data-pane=collection]');await click('.p19-gear');await click('#requests-shortcut');
  await ready('[data-requests="1"][aria-pressed=true]');
  await click('[data-stat=friends]');await ready('#friend-list [data-friend]');await click('#friend-list [data-friend]');
  await ready('.p19-peer .mine-row');await fit('friend-after');
  const newY=(await p.locator('#peer .mine-row').first().boundingBox()).y;
  assert.ok(newY<oldY&&newY<height-80);
  await checkCup();
  const guestLevel=Number(await p.getAttribute(cup,'data-cup-level'));
  assert.ok(guestLevel>ownLevel);
  const views=()=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.includes('cup-view'))));
  const before=await views();
  assert.equal(await items('#peer :is([data-inspect],.level-material,.level-cup,.cup-chip,button.cup-badge)'),0);
  assert(await p.locator(cup+' .cup-silhouette').evaluate((node,n)=>
   getComputedStyle(node).maskImage.includes(cupBadges.silhouette(n)),guestLevel));
  await click(cup);
  assert.equal(await items('.cup-dialog'),0);
  assert.deepEqual(await views(),before);
  await click('.p19-shared');await ready('[data-taste-filter=favorites][aria-pressed=true]');
  await ready('.taste-row');await click('#friends-back');
  await click('#taste-open');await ready('[data-taste-filter=shared][aria-pressed=true]');await click('#friends-back');
  await click('[data-friend-mode=reviews]');await ready('.review-excerpt');await click('.mine-row');await click('#to-friend');
  await ready('[data-friend-mode=reviews][aria-pressed=true]');await click('#friends-back');await ready('#p19-overview');
  await go(participant,'friend');await ready('#peer .mine-row');await fit('friend-direct');

  await go('passport');await ready('#mod-center');await click('[data-friend="531208644"]');
  await ready('#peer [data-pin]');assert.equal(await items('#peer [data-pin]'),3);await fit('showcase');
  assert.ok((await p.locator('#peer [data-pin] .medal-art').first().boundingBox()).width>=60);
  await click('#peer [data-pin]');await click('dialog.award-dialog .dismiss');
  await go('activity');await click('[data-pane=awards]');await click('[data-rack]');
  await click('[data-choice=winner]');await click('[data-choice=fire7]');await click('[data-choice=monthly]');
  await click('[data-style-tab=title]');await click('[data-choice=rookie]');await click('[data-wear]');
  await ready('[data-choice=rookie][aria-pressed=true]');
  await p.selectOption('#month-pick98','1');
  await p.fill('#name','  ');await click('#style-save');await ready('#name[aria-invalid=true]');
  await p.fill('#name','Алиса');
  await p.setInputFiles('#file',require('node:path').resolve(__dirname,'../icon-192.png'));
  await ready('#undo-photo:not([hidden])');await ready('#style-save:enabled');
  failStyle=true;await click('#style-save');await ready('#style-message.style-warning');
  assert.match(await p.innerText('#style-message'),/сохранены/);
  assert.equal(await p.inputValue('#name'),'Алиса');
  failStyle=false;await click('#style-save');
  await ready('.p19-card.scene-level .frame-level');await click('[data-pane=overview]');
  assert.equal(saves,1);
  assert.equal(await p.innerText('.p19-line strong'),'Алиса');
  await ready('.p19-face img.avatar');await ready('#p19-wall.scene-level');await ready('.p19-card .title-rookie');
  await ready('[data-pin=monthly]');assert.equal(await items('.p19-card [data-pin]'),3);
  assert.match(await p.innerText('.p19-tile:has(.p19-month)'),/Колд-брю/);
  await p.locator('main').evaluate(el=>el.scrollTop=0);await checkCup();
  await fit('custom');
  assert.ok((await p.locator('.p19-card [data-pin] .medal-art').first().boundingBox()).width>=60);
  await go('activity');await ready('.p19-card.scene-level .frame-level');
  assert.equal(await p.innerText('.p19-line strong'),'Алиса');
  assert.equal(await items('.p19-card [data-pin]'),3);

  empty=true;offline=true;
  await go('review&as=participant');await ready('[data-start-rating]');await ready('#retry-social');await fit('empty');
  offline=false;await click('#retry-social');await ready('#find-friends');
  await click('[data-start-rating]');await ready('.scan-button');
  assert.deepEqual(faults,[]);
  console.log('PASS profile preview',width,'friend first item',Math.round(oldY),'->',Math.round(newY))
 }finally{await browser.close();stage.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
