// Public activity, privacy and ranking dates with an offline catalogue.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,xpTea:tea,other}=require('./ratings.cjs');
const edit={...tea,image:'d'.repeat(36),name:'Чай с малиной',at:tea.at+50000,
 xpMeta:{first:null,originalAt:new Date(tea.at-2*86400000).toISOString()}};
const stranger={...other,at:tea.at+2000,nick:'Ира',name:'Чай с вишней',
 xpMeta:{first:tea.at+2000,own:true,added:true}};
const review={...other,at:tea.at+3000,nick:'Ира',image:'c'.repeat(36),body:'С жасмином'};
const rows=[edit,tea,stranger,review,{...review,at:tea.at+1000,body:'Старый отзыв'}];
async function delayedRoster(browser){
 const shared={...stranger,author:'third',name:'Кофе с молоком'};
 const {page:p,errors}=await openPage(browser,375,[review,stranger,shared]);
 await p.evaluate(()=>{window.communityMock=({op})=>op==='feed'?
  new Promise(resolve=>window.reply=resolve):{error:'offline'}});
 await p.click('[data-rank-view=friends]');
 await p.waitForSelector('.feed-card .chat');
 assert.equal(await p.locator('.feed-card').count(),3);
 assert.equal(await p.locator('.milestone').count(),0);
 assert.deepEqual(await p.evaluate(()=>window.stats),[review.image]);
 await p.click('.feed-card .chat');
 await p.fill('.thread textarea','Сохранить до отправки');
 await p.evaluate(photos=>window.reply({data:{friends:[{id:'123456789',name:'Ира',photos}]}}),[review.image,stranger.image]);
 await p.waitForSelector('#feed-refresh:enabled');
 assert.equal(await p.locator('.milestone').count(),1);
 assert.match(await p.innerText('.feed-card:has(.milestone)'),/С жасмином/);
 assert.equal(await p.inputValue('.thread textarea:visible'),'Сохранить до отправки');
 assert.deepEqual(await p.evaluate(()=>window.stats),[review.image]);
 assert.deepEqual(errors,[]);
 await p.close();
 console.log('PASS slow roster leaves public reviews usable, preserves drafts and excludes ambiguous photo IDs')
}
async function run(browser,width){
 const {page:p,errors}=await openPage(browser,width,rows);
 const select=type=>p.selectOption('#feed-filter',type);
 const names=selector=>p.locator(selector).allTextContents();
 const order=[stranger.name,tea.name,edit.name];
 const capture=async name=>{
  assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,.feed-heading,.feed-card,.rank-head,.scope,.votes')]
   .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className)),[]);
  if(process.env.CAPTURE){
   await p.waitForTimeout(360);
   await p.screenshot({path:process.env.CAPTURE+'/'+name+width+'.png'})
  }
 };
 await p.click('[data-rank-view=drinks]');
 await p.selectOption('#drink-sort','recent');
 assert.deepEqual(await names('[data-leader] .grow strong'),order);
 await capture('newest');
 // Community is unavailable. The public catalogue still works, with no
 // personal milestones inferred from a stranger's name or XP metadata.
 await p.click('[data-rank-view=friends]');
 await p.waitForSelector('.feed-card .actions');
 assert.equal(await p.getAttribute('[data-feed-scope=all]','aria-pressed'),'true');
 assert.equal(await p.locator('.feed-rating').count(),4);
 assert.equal(await p.locator('.feed-card').first().locator('.feed-new').count(),0);
 assert.equal(await p.locator('.feed-review').count(),2);
 assert.equal(await p.locator('.feed-card:has(.feed-review) .milestone').count(),0);
 assert.equal(await p.locator('.feed-unlock.feed-level').count(),1);
 assert.deepEqual(await p.evaluate(()=>window.stats.sort()),[stranger.image,review.image]);
 await capture('public');
 await select('posts');
 assert.deepEqual(await names('.feed-product b'),order);
 await select('reviews');
 assert.deepEqual(await names('.feed-review'),[review.body,stranger.body]);
 await select('ratings');
 assert.deepEqual(await names('.feed-product b'),[edit.name,tea.name]);
 for(const type of ['awards','levels']){
  await select(type);
  assert.equal(await p.locator('.milestone').count(),1);
  assert.match(await p.innerText('.feed-person'),/Вы/);
  assert.equal(await p.locator('.feed-rating').count(),0);
  assert.equal(await p.locator('.feed-level').count(),Number(type==='levels'));
  await capture(type)
 }
 await select('all');
 await p.click('[data-feed-scope=friends]');
 await p.getByText(/Не удалось загрузить ленту/).waitFor();
 assert.equal(await p.locator('.feed-card').count(),0);
 await p.evaluate(()=>{window.communityMock=async({op})=>op==='feed'?{data:{friends:[]}}:{error:'offline'}});
 if(width===320)await p.evaluate(()=>window.dispatchEvent(new Event('online')));
 else await p.click('#feed-refresh');
 await p.waitForSelector('#feed-friends');
 assert.equal(await p.locator('.feed-placeholder,.feed-error,[aria-busy=true]#feed-refresh').count(),0);
 await capture('empty');
 await p.click('[data-feed-scope=all]');
 await p.waitForSelector('.feed-review');
 assert.equal(await p.locator('.feed-review').count(),2);
 assert.deepEqual(errors,[]);
 await p.close();
 console.log('PASS',width,'public activity, no friends, six filters, private milestones and original publication dates')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await delayedRoster(browser);for(const width of [320,390,900])await run(browser,width)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
