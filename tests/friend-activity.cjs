// Local catalogue and account fixtures, including an incoming request and an outgoing one.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {openPage,xpTea:tea}=require('./ratings.cjs');
const photo=i=>String(i).padStart(36,'0');
const friend={id:'123456789',name:'Алёна',ticket:'123',status:'friend'};
const rating=i=>({...tea,author:'alice',nick:friend.name,image:photo(i),name:'Чай '+i,body:'Мой отзыв '+i,at:tea.at+i*100});
const rows=Array.from({length:31},(_,i)=>rating(i+1));
const other=Array.from({length:8},(_,i)=>({...rating(16),author:'other'+i,image:photo(i+100),
 at:i?tea.at+20000+i:tea.at,body:'Другой отзыв',nick:friend.name}));
async function editedReviews(browser){
 const edits=[{...rating(1),xpMeta:{first:null}},{...rating(2),xpMeta:{first:null,originalAt:'2026-12-14T11:00:00Z'}}];
 const {page:p,errors}=await openPage(browser,320,edits);
 await p.addInitScript(person=>{
  window.socialRPC=async op=>op==='view'?person:{id:'987654321',items:[person]};
  window.communityMock=async({op})=>op==='feed'?{data:{friends:[person]}}:{error:'offline'}
 },{...friend,photos:edits.map(r=>r.image)});
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await p.click('[data-rank-view=friends]');await p.waitForSelector('.feed-review');
 assert.equal(await p.locator('.feed-review').count(),2);
 assert.equal(await p.locator('.feed-level').count(),0);
 await p.locator('.feed-person').first().click();await p.waitForSelector('#peer .mine-row');
 assert.equal(await p.textContent('#peer .level-line span'),'0 XP');
 assert.equal(await p.textContent('#peer .level-row small'),'Достижения · 2 из 12');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS edited pre-reset reviews appear in the feed without a new level or friend XP')
}
async function run(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,[...other,...rows]);
 p.setDefaultTimeout(11000);
 await p.addInitScript(({friend,photos})=>{
  const people=[friend,...['Алина','Оля','Тимур','Света','Илья','Ира'].map((name,i)=>({
   id:String(600000001+i),name,ticket:String(i),status:i<4?'friend':i===4?'incoming':'outgoing'
  }))];
  window.contacts=people;window.photos=photos;
  window.socialRPC=async(op,id)=>{
   const p=contacts.find(item=>item.id===id);
   if(op==='view')return {...p,photos:p.id===friend.id?photos:[],avatar:'a'.repeat(36)};
   if(op==='decline'){window.contacts=contacts.filter(c=>c.id!==id);return {id,status:'none'}}
   return {id:'987654321',items:contacts}
  };
  window.communityMock=async({op})=>op==='feed'?{data:{friends:contacts.filter(p=>p.status==='friend')
   .map(p=>({...p,photos:p.id===friend.id?photos:[]}))}}:{error:'offline'};
 },{friend,photos:rows.map(r=>r.image)});
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 const fit=async()=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,.look-heading,.friend-modes,.feed-card,.review-context,.person,.friend-search')]
  .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className||el.id)),[]);
 const shot=async label=>{await fit();if(process.env.CAPTURE){await p.waitForTimeout(450);await p.screenshot({path:process.env.CAPTURE+'/'+label+width+'.png'})}};
 await tab(3);await p.click('#requests-shortcut');
 assert.equal(await p.textContent('.social-tabs b'),'1');
 assert.equal(await p.getAttribute('[data-requests="1"]','aria-pressed'),'true');
 await p.click('[data-social=decline]');await p.locator('#requests-shortcut').waitFor({state:'hidden'});
 assert.equal(await p.locator('[data-social=cancel]').count(),1);
 assert.equal(await p.locator('.new-requests').count(),0);
 await p.click('[data-requests="0"]');await p.fill('#friend-query','алена');
 assert.equal(await p.locator('[data-friend]').count(),1);
 await p.fill('#friend-query','Нет такого');await p.click('#reset-friend-search');
 assert.equal(await p.locator('[data-friend]').count(),5);
 await p.fill('#friend-query','123 456');await p.locator('#friend-query').blur();
 await shot('peopleSearch');await p.click('[data-friend]');
 await p.click('[data-friend-mode=reviews]');await p.click('[data-peer-grade=A]');
 await p.locator('.mine-row').filter({hasText:'Мой отзыв 16'}).click();
 const check=async()=>{
  await p.waitForSelector('.linked-review');
  await p.waitForSelector('.linked-review .actions');
  assert.equal(await p.textContent('.linked-review p'),'Мой отзыв 16');
  assert.ok(await p.locator('main').evaluate(el=>el.scrollTop>500),'selected review is deep in a discussion');
  await p.waitForFunction(()=>{const byline=document.querySelector('.linked-review .byline').getBoundingClientRect();
   return byline.top>=document.querySelector('.review-context').getBoundingClientRect().bottom-1&&
    byline.bottom<=document.querySelector('main').getBoundingClientRect().bottom});
 };
 await check();await shot('selected');await p.click('#to-friend');
 await p.waitForSelector('[data-friend-mode=reviews][aria-pressed=true]');
 assert.equal(await p.getAttribute('[data-peer-grade=A]','aria-pressed'),'true');
 await p.click('#friends-back');
 assert.equal(await p.inputValue('#friend-query'),'123 456');
 console.log('PASS',width,'incoming count, directory search, review targets and friend filters');
 await p.click('#activity-open');await p.waitForSelector('.feed-card .friend-avatar-photo.loaded');
 assert.equal(await p.locator('.feed-card').count(),24);
 assert.ok(await p.locator('.feed-unlock').count()>0);
 const feedCard=p.locator('.feed-card').filter({hasText:'Мой отзыв 16'});
 await feedCard.evaluate(el=>el.scrollIntoView({block:'center'}));await p.waitForTimeout(350);
 const y=async()=>(await feedCard.boundingBox()).y;
 const initial=await y();
 await p.evaluate(row=>{window.photos.push(row.image);window.publishRating(row);document.dispatchEvent(new Event('visibilitychange'))},rating(32));
 await p.waitForSelector('.feed-card:has-text("Мой отзыв 32")');
 assert.ok(Math.abs((await y())-initial)<2,'newer posts must not move the card being read');
 await feedCard.locator('.feed-rating').click();await check();await p.click('#to-activity');
 await feedCard.waitFor();assert.ok(Math.abs((await y())-initial)<2);
 await p.evaluate(()=>{window.contacts=[];document.dispatchEvent(new Event('visibilitychange'))});
 await p.click('#feed-friends');await p.waitForSelector('#friends-start');
 await p.waitForFunction(()=>document.querySelector('#find-friends').getBoundingClientRect().bottom<document.querySelector('main').getBoundingClientRect().bottom);
 assert.equal(await p.locator('.feed-card,[data-friend]').count(),0);assert.deepEqual(errors,[]);
 console.log('PASS',width,'combined events, avatars, scroll anchor, review return and revoked friendship');
 await p.close()
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await editedReviews(browser);for(const width of [320,390,900])await run(browser,width)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
