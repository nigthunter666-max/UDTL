// Two browser stores, a real community handler and isolated mock user catalogues.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,xpTea:tea}=require('./ratings.cjs');
const files=new Map();
const store={
 latest:async path=>structuredClone(files.get(path)||null),
 async insert(path,data){
  if((files.get(path)?.version||0)!==(data.version||0))return false;
  files.set(path,structuredClone({...data,version:(data.version||0)+1}));return true
 }
};
const author={id:'123456789',name:'Алиса',ticket:'first',status:'none'};
const mint={...tea,image:'b'.repeat(36),nick:author.name,author:'alice',body:'Свежий вкус мяты, приятная кислинка и совсем немного сахара.',grade:'S'};
const peach={...mint,name:'Персиковый чай',at:tea.at+200,image:'c'.repeat(36),grade:'B',body:'Много персика!'};
const rows=[tea,mint,peach,{...mint,author:'other',name:'Лишний',body:'Другой автор с тем же именем',image:'d'.repeat(36)}];
const photos=[mint.image,peach.image];
const social=async(op,id,ticket)=>{
 if(['sync','list'].includes(op))return {id:'234567891',items:author.status==='none'?[]:[{...author}]};
 assert.equal(id,author.id);
 if(op==='request')author.status='outgoing';
 if(op==='cancel'||op==='decline'){assert.equal(ticket,author.ticket);author.status='none'}
 if(op==='accept'){assert.equal(ticket,author.ticket);author.status='friend'}
 return {...author,...(author.status==='friend'?{photos}:{})}
};
const fit=async p=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,dialog,.feed-card,.proposal,.category-form,.rank-views,.member-actions')]
 .filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className||n.tagName)),[]);
const saved='udtl-library-v1:account-1',view='udtl-cup-view-v2:account-1:2',glass='udtl-cup-view-v2:account-1:20',ref='Чай:зеленыйчай';
const reload=async p=>{await p.reload();await p.locator('#launch').waitFor({state:'detached'});await p.waitForSelector('[data-overview]')};
async function capture(p,name){
 await fit(p);
 assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.feed-card,.proposal')]
  .filter(card=>[...card.children].some(el=>el.clientWidth<card.clientWidth*.8))
  .map(card=>card.className)),[],'card content should fill its own row');
 if(process.env.CAPTURE){await p.waitForTimeout(420);await p.screenshot({path:process.env.CAPTURE+'/'+name+'.png'})}
}
async function run(browser){
 const {community}=await import('../supabase/functions/community/community.mjs');
 await community({op:'register'},{store,actor:'alice',social:async()=>author,catalog:async()=>({entries20:photos.map(image=>({image,author:'self'}))})});
 async function device(width,actor,mod=false){
  const {page:p,tab,errors}=await openPage(browser,width,rows);
  p.setDefaultTimeout(10500);
  await p.exposeFunction('socialRPC',social);
  let offline=false,feeds=0;
  await p.exposeFunction('communityMock',async body=>{
   if(offline)return {error:'offline'};
   if(body.op==='feed')feeds++;
   return {data:await community(body,{actor,store,social,catalog:async()=>({entries20:rows,mod})})}
  });
  await p.addInitScript(({actor,mod})=>{window.mockAccount=actor;window.mockMod=mod},{actor,mod});
  await reload(p);
  return {p,tab,errors,setOffline:value=>offline=value,feeds:()=>feeds}
 }
 const first=await device(320,'account-1'),{p,tab}=first;
 const shot=name=>capture(p,name);
 await p.click('[data-cat="Чай"]');await p.click('[title="Зелёный чай"]');
 const dialog=p.locator('#member-profile'),act=op=>dialog.locator('[data-social="'+op+'"]');
 const open=()=>p.locator('.byline .author-link').click();
 await open();await act('request').waitFor();await shot('author');
 assert.equal(await dialog.locator('.stats').count(),0);
 assert.equal(await dialog.locator('.view-account').textContent(),'Перейти в профиль');
 await act('request').click();await act('cancel').click();await act('request').waitFor();
 await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
 author.status='incoming';await open();await act('accept').click();await dialog.locator('.view-account').waitFor();
 await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
 assert.equal(author.status,'friend');
 console.log('PASS add, cancel and accept from a review without manual ID');
 await p.click('[data-save-list=favorites]');await p.click('[data-save-list=wishlist]');
 await p.evaluate(([a,b])=>{localStorage.setItem(a,'seen');localStorage.setItem(b,'badge')},[view,glass]);
 await p.evaluate(()=>window.dispatchEvent(new Event('online')));
 await p.waitForFunction(()=>document.querySelector('[data-save-list=favorites]')?.getAttribute('aria-pressed')==='true');
 await p.waitForTimeout(650);
 const second=await device(390,'account-1'),q=second.p;
 assert.equal(await q.evaluate(k=>localStorage.getItem(k),view),'seen');
 assert.equal(await q.evaluate(k=>localStorage.getItem(k),glass),'badge');
 for(const k of ['favorites','wishlist'])assert.deepEqual(await q.evaluate(([s,k])=>JSON.parse(localStorage.getItem(s))[k],[saved,k]),[ref]);
 await q.click('[data-cat="Чай"]');await q.click('[title="Зелёный чай"]');
 await q.waitForSelector('#friend-marks .tier');
 assert.equal(await q.textContent('#friend-marks .tier'),'S');
 assert.equal(second.feeds(),1,'one fresh lookup of friend grades on the second device');
 await q.click('[data-save-list=favorites]');await q.waitForTimeout(600);
 await reload(p);
 assert.deepEqual(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).favorites,saved),[]);
 assert.deepEqual(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).wishlist,saved),[ref]);
 console.log('PASS cross-device lists, removal and cup history');
 const sync='udtl-sync-v1:account-1',other='Чай:персиковыйчай';
 await q.evaluate(([saved,sync,ref,other])=>{
  localStorage.removeItem(sync);
  localStorage.setItem(saved,JSON.stringify({favorites:[ref,other],wishlist:[],history:[]}))
 },[saved,sync,ref,other]);
 await reload(q);
 const flushed=()=>q.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.changes.length===0,sync);
 await flushed();
 assert.deepEqual(await q.evaluate(k=>JSON.parse(localStorage.getItem(k)).favorites,saved),[other]);
 second.setOffline(true);
 await q.click('[data-cat="Чай"]');await q.click('[title="Зелёный чай"]');
 await q.click('[data-save-list=wishlist]');
 await q.waitForTimeout(500);await reload(q);
 assert.equal(await q.evaluate(k=>JSON.parse(localStorage.getItem(k)).changes.length,sync),1);
 second.setOffline(false);await q.evaluate(()=>window.dispatchEvent(new Event('online')));await flushed();
 await reload(p);
 assert.deepEqual(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).favorites,saved),[other]);
 assert.deepEqual(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).wishlist,saved),[]);
 console.log('PASS legacy import skips stale removals and offline changes survive reload');
 await p.click('[data-rank-view=friends]');await p.waitForSelector('[data-event]');
 assert.equal(await p.locator('[data-event]').count(),4,'public catalogue includes self and unrelated authors');
 await p.click('[data-feed-scope=friends]');await p.waitForSelector('[data-event]');
 assert.equal(await p.locator('[data-event]').count(),2);assert.equal(await p.locator('.milestone').count(),2);
 assert(!(await p.innerText('#activity')).includes('Лишний'));await shot('feed');
 await p.selectOption('#feed-filter','levels');assert.equal(await p.locator('[data-event]').count(),0);
 await p.waitForSelector('.feed-history');
 await p.locator('.feed-level').first().click();await p.waitForSelector('#peer .mine-row');await p.click('#friends-back');
 await p.waitForSelector('.milestone');await p.selectOption('#feed-filter','reviews');
 await p.locator('[data-event]').first().click();await p.click('#to-activity');await p.waitForSelector('[data-event]');
 assert.equal(await p.inputValue('#feed-filter'),'reviews');
 assert.equal(first.feeds(),1,'returning to the feed should not spend another profile lookup');
 const previousLookups=second.feeds();
 await second.tab(3);await q.click('#activity-open');await q.waitForSelector('[data-event]');await capture(q,'feed-dark');
 author.status='none';await q.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await q.waitForSelector('#feed-friends');assert.equal(second.feeds(),previousLookups+1);
 await q.click('#feed-refresh');await q.waitForSelector('#feed-refresh:enabled');assert.equal(second.feeds(),previousLookups+2);
 assert.equal(await q.locator('[data-event]').count(),0);
 console.log('PASS friend-only feed, reviews, levels, profile and drink links, removal');
 await tab(1);await p.click('#open-categories');await p.fill('.picker-search input','Комбуча');
 await p.click('#category-picker .suggest-category');await p.waitForSelector('.proposal-list .hint');
 assert.equal(await p.inputValue('#proposal-name'),'Комбуча');
 await p.selectOption('#proposal-section','0');await p.click('.category-form .primary');
 await p.waitForSelector('.proposal .pending');await shot('proposal');
 await tab(3);assert.equal(await p.locator('#category-queue').count(),0);
 const admin=await device(390,'mod',true),m=admin.p;
 await admin.tab(3);await m.click('#category-queue');await m.waitForSelector('[data-approve]');await capture(m,'queue');
 m.once('dialog',d=>d.accept());await m.click('[data-approve]');await m.waitForSelector('.proposal-list .hint');
 await reload(p);await tab(1);await p.click('#open-categories');await p.fill('.picker-search input','комбу');
 await p.click('[data-add="Комбуча"]');await p.click('#scanner .dismiss');await p.waitForSelector('#scanner',{state:'detached'});
 await tab(1);await p.click('.suggest-category');await p.waitForSelector('.proposal .approved');
 assert.deepEqual([...first.errors,...second.errors,...admin.errors],[]);
 console.log('PASS propose from empty search, approve as moderator, select a new category and see status');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await run(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
