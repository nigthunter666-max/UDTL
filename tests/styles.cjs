// Standalone profile style tests. Catalogue, accounts and network are intercepted.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,xpTea:tea,other}=require('./ratings.cjs');

const friend='123456789';
const defaults={background:'ocean',frame:'plain',title:'none',badges:[]};
const chosen={background:'sunset',frame:'amber',title:'taster',badges:['compass','cup','gem']};
const rows=[tea,{...tea,name:'Ассам',image:'c'.repeat(36),body:'Отзыв'},
 {...tea,name:'Белый чай',image:'d'.repeat(36)},{...tea,name:'Мокка',cat:'Кофе',image:'e'.repeat(36)},other];
const peerName='<b>Ира</b>'.repeat(5);
const fit=async p=>assert.deepEqual(await p.evaluate(()=>Array.from(
 document.querySelectorAll('main,.identity,.look-heading,.look-rack,.style-item-label,.style-tabs,.user-code,.look-title,.title-sample,.level-cup'))
 .filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>[x.className,x.scrollWidth,x.clientWidth])),[]);

// A label can touch its outline even when the entire row fits the viewport.
async function checkActions(p){
 for(const id of ['style-save','style-reset']){
  const m=await p.locator('#'+id).evaluate(button=>{
   const range=document.createRange();range.selectNodeContents(button);
   const text=range.getBoundingClientRect(),box=button.getBoundingClientRect();
   const row=button.parentElement.getBoundingClientRect();
   const sibling=button.previousElementSibling.getBoundingClientRect();
   return {height:button.offsetHeight,left:text.left-box.left,right:box.right-text.right,
    top:text.top-box.top,bottom:box.bottom-text.bottom,lines:range.getClientRects().length,
    fits:box.left>=row.left-1&&box.right<=row.right+1&&
     (box.left>=sibling.right+5||box.top>=sibling.bottom+5)}
  });
  const why=id+' at '+p.viewportSize().width+'px '+JSON.stringify(m);
  assert(m.height>=44&&m.lines===1&&m.fits,why);
  assert(Math.min(m.left,m.right)>=12&&Math.abs(m.left-m.right)<=2,why);
  assert(Math.min(m.top,m.bottom)>=6&&Math.abs(m.top-m.bottom)<=4,why)
 }
}

async function profilePhoto(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[tea]);
 const workers=[];
 p.on('request',req=>{if(req.url().includes('/studio/'))workers.push(req.url())});
 await p.addInitScript(row=>{
  const c=document.createElement('canvas');c.width=150;c.height=210;
  const ctx=c.getContext('2d');ctx.fillStyle='#ffcb34';ctx.fillRect(0,0,150,210);
  ctx.fillStyle='#113470';ctx.fillRect(55,10,40,190);
  window.mockAvatar=c.toDataURL('image/jpeg').split(',')[1];
  window.mockRows=[{...row,image:window.mockAvatar}]
 },tea);
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await tab(3);await p.click('#settings');await p.waitForSelector('#preview .big');
 const src=await p.getAttribute('#preview .big','src');
 await tab(0);await p.click('[data-cat]');await p.click('.tile');
 await p.waitForSelector('.drink-main .cover img');
 assert.equal(await p.getAttribute('.drink-main .cover img','src'),src);
 await tab(3);await p.click('#settings');await p.waitForSelector('#preview .big');
 // A shared JPEG must keep the original background in both contexts.
 await p.evaluate(async()=>{
  const img=document.querySelector('#preview img');await img.decode();
  const control=img.cloneNode();control.className='thumb';document.querySelector('main').append(control);
  await control.decode()
 });
 for(const selector of ['main>img.thumb','#preview .big']){
  assert.equal(await p.getAttribute(selector,'src'),src);
  assert.equal(await p.locator(selector).evaluate(el=>getComputedStyle(el).maskImage),'none')
 }
 assert.deepEqual(workers,[]);
 assert.equal(await p.locator('.photo-light').count(),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS identical profile and drink photos retain their full original background')
}

async function check(browser,width){
 const {page:p,errors,tab}=await openPage(browser,width,rows);
 // Exercise both the offline fallback and the newly lazy renderer.
 if(width===320)await p.route('**/workshop/medals.js?*',r=>r.abort());
 const reload=async()=>{
  await p.reload();await p.waitForSelector('[data-overview]');await p.locator('#launch').waitFor({state:'detached'});
  await tab(3);await p.waitForSelector('#style-open')
 };
 const pick=key=>p.click('[data-choice="'+key+'"]');
 const section=key=>p.click('[data-style-tab="'+key+'"]');
 const pins=()=>p.locator('main [data-pin]').evaluateAll(nodes=>nodes.map(el=>el.dataset.pin));
 const calls=[];
 let stored=null;
 await p.exposeFunction('styleServer',input=>{
  calls.push(input);
  if(input.target){
   assert.deepEqual(input,{op:'get',target:friend});
   // The peer has just one vote and a review. Keep the frame but hide unearned medals and unknown IDs.
   return {data:{style:{background:'sunset',frame:'crown',title:'rookie',badges:['chat','chat','map','<img>']}}}
  }
  if(input.op==='save')stored=input.style;
  return {data:{style:stored}}
 });
 await p.addInitScript(({friend,peerName,photo,avatar})=>{
  const peer=window.peer={id:friend,name:peerName,status:'friend',ticket:'1'};
  window.mockAccount=sessionStorage.account;
  window.offline=!!sessionStorage.styleOffline;
  window.mockAvatar=avatar;
  window.failPhotoId=avatar&&innerWidth===900?avatar:null;
  window.socialRPC=async op=>op==='view'?{...peer,photos:[photo]}:{id:'345678912',items:[peer]};
  window.styleMock=async input=>{
   if(window.offline)return {error:Error('offline')};
   if(input.target&&window.blockStyle)return {error:{context:{status:403}}};
   if(input.target&&window.holdStyle){
    await new Promise(resolve=>window.releaseStyle=resolve);
    return {data:{style:{background:'space',frame:'mint',title:'none',badges:[]}}}
   }
   return window.styleServer(input)
  }
 },{friend,peerName,photo:other.image,avatar:width===320?null:'f'.repeat(36)});
 await reload();await fit(p);
 assert.deepEqual(await pins(),[]);
 await p.click('#style-open');await p.waitForSelector('[data-choice]');
 assert(await p.isDisabled('#style-save'));await fit(p);await checkActions(p);
 const {styleOptions}=await import('../supabase/functions/profile-style/styles.mjs');
 for(const [key,items] of Object.entries(styleOptions)){
  await section(key);
  assert.deepEqual(await p.locator('[data-choice]').evaluateAll(els=>els.map(el=>el.dataset.choice)),items);
  assert.equal(await p.locator('.style-locked').count(),0);
  assert.doesNotMatch(await p.innerText('main'),/уровень|опыт|XP/i);
  await fit(p)
 }
 await section('background');await pick('space');
 await p.waitForSelector('.account.scene-space');assert(await p.isEnabled('#style-save'));
 await pick('sunset');await section('frame');await pick('crown');
 await p.waitForSelector('#style-preview .frame-crown');assert(await p.isEnabled('#style-save'));
 await checkActions(p);
 await pick('amber');await section('title');await pick('taster');
 await p.waitForSelector('#style-preview .frame-amber');
 await p.click('[data-slot="0"]');await p.waitForSelector('.for-badges');
 assert.equal(await p.locator('[data-choice]').count(),12);
 await pick('map');assert(await p.isDisabled('#style-save'));
 assert.match(await p.textContent('#style-message'),/4 разных категориях/);
 await p.click('[data-untry]');assert(await p.isEnabled('#style-save'));
 await pick('chat');await pick('compass');await pick('cup');await pick('gem');
 assert.match(await p.textContent('#style-message'),/уже три/);
 assert.equal(await p.locator('[data-choice=chat] .style-check').textContent(),'1');
 await p.click('[data-slot="0"]');await pick('gem');
 assert.equal(await p.locator('[data-choice=gem] .style-check').textContent(),'3');
 await fit(p);
 assert.equal(stored,null);
 if(width===320){
  await p.evaluate(()=>window.offline=true);await p.click('#style-save');
  await p.waitForSelector('.style-warning');assert.equal(stored,null);
  assert(await p.isEnabled('#style-save'));await p.evaluate(()=>window.offline=false)
 }
 await p.click('#style-save');await p.waitForSelector('#style-open');assert.deepEqual(stored,chosen);
 await reload();await p.waitForSelector('main .scene-sunset .frame-amber');
 assert.match(await p.textContent('.look-title'),/Дегустатор/);assert.deepEqual(await pins(),chosen.badges);
 assert.equal(await p.getAttribute('#achievements .level-cup','data-level'),'3');
 if(width===320)assert.equal(await p.locator('.account .pin-mark svg').count(),3);
 else await p.waitForFunction(()=>[...document.querySelectorAll('.account .pin-mark .medal-art')]
  .filter(el=>el.style.backgroundImage.includes('data:image/')).length===3);
 // Switching system appearance must keep the same choices and use the app's text colours.
 for(const scheme of ['dark','light']){
  await p.emulateMedia({colorScheme:scheme});
  await p.locator('html[data-theme="'+scheme+'"]').waitFor({state:'attached'});
  assert(await p.locator('.account.scene-sunset').evaluate(card=>{
   const color=sel=>getComputedStyle(card.querySelector(sel)).color;
   return color('.user-code')===color('.stats span')&&color('.identity strong')===color('.stats b')
  }));
  assert.deepEqual(await pins(),chosen.badges);await fit(p)
 }
 await p.emulateMedia({colorScheme:width===390?'dark':'light'});
 if(width===320)assert.equal(await p.textContent('main .frame-amber .avatar'),'И');
 else {
  if(width===900){
   const retry='main .frame-amber button.avatar';
   assert.equal(await p.textContent(retry),'И');await fit(p);
   await p.evaluate(()=>window.failPhotoId=null);await p.click(retry)
  }
  await p.waitForSelector('main .frame-amber img.avatar[src]')
 }
 await fit(p);
 await p.click('[data-friend]');await p.waitForSelector('#peer .scene-sunset .title-rookie');
 assert.equal(await p.textContent('#peer .identity strong'),peerName);
 assert.equal(await p.locator('#peer .identity strong b,#style-open').count(),0);
 assert.equal(await p.locator('#peer .frame-crown').count(),1);
 assert.deepEqual(await pins(),['chat']);await fit(p);
 await p.click('#friends-back');await p.waitForSelector('#style-open');assert.deepEqual(await pins(),chosen.badges);
 if(width===390){
  // The previous background is present on the first frame of a verified return.
  const visit=async()=>{await p.click('[data-friend]');await p.waitForSelector('#peer .account')};
  const back=async()=>{await p.click('#friends-back');await p.waitForSelector('#style-open')};
  await p.evaluate(()=>window.holdStyle=true);
  await visit();await p.waitForFunction(()=>!!window.releaseStyle);
  await p.waitForSelector('#peer .scene-sunset .frame-crown');
  await p.evaluate(()=>{window.holdStyle=false;window.releaseStyle()});
  await p.waitForSelector('#peer .scene-space .frame-mint');
  await back();await p.evaluate(()=>window.offline=true);
  await visit();assert.equal(await p.locator('#peer .scene-space .frame-mint').count(),1);
  await back();await p.evaluate(()=>window.peer.ticket='2');
  await visit();assert.equal(await p.locator('#peer .scene-ocean').count(),1);
  await back();await p.evaluate(()=>window.offline=false);
  await visit();await p.waitForSelector('#peer .scene-sunset');await back();
  await p.evaluate(()=>window.blockStyle=true);
  await visit();await p.waitForSelector('#peer .scene-ocean');await back();
  // Reload without the customization service, then switch accounts on this device.
  await p.evaluate(()=>sessionStorage.styleOffline='1');
  await reload();await p.waitForSelector('.scene-sunset .frame-amber');
  assert.deepEqual(await pins(),chosen.badges);
  await p.evaluate(()=>sessionStorage.account='account-2');
  await reload();await p.waitForSelector('.scene-ocean');assert.deepEqual(await pins(),[]);
  await p.evaluate(()=>{delete sessionStorage.account;delete sessionStorage.styleOffline});
  await reload();await p.waitForSelector('.scene-sunset .frame-amber')
 }
 if(width===320){
  await p.evaluate(()=>window.offline=true);await p.click('#style-open');await p.waitForSelector('#style-editor .ghost');
  await p.evaluate(()=>window.offline=false);await p.click('#style-editor .ghost')
 }else await p.click('#style-open');
 await p.click('#style-reset');await p.waitForSelector('.scene-ocean');
 await p.click('#style-back');await p.waitForSelector('.account.scene-sunset');assert.deepEqual(stored,chosen);
 await p.click('#style-open');await p.click('#style-reset');await p.click('#style-save');
 await p.waitForSelector('#style-open');assert.deepEqual(stored,defaults);assert.deepEqual(await pins(),[]);
 if(width===390){
  await p.evaluate(()=>sessionStorage.styleOffline='1');
  await reload();await p.waitForSelector('.scene-ocean');assert.deepEqual(await pins(),[])
 }
 assert.equal(calls.filter(r=>r.op==='save').length,2);
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS profile customization, preview, locks, award order, save, reload, peer and reset at',width)
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  await profilePhoto(browser);
  for(const width of [320,390,900])await check(browser,width)
 }
 finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
