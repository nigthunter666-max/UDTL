// Run the real post authorization and the mobile editor with two offline sessions.
const {chromium}=require('playwright');
const {openPage,tea,other}=require('./ratings.cjs');
const assert=require('node:assert/strict');
const files=new Map();
const store={
 async latest(){return structuredClone(files.get([...files.keys()].sort().at(-1)))},
 async insert(path,data){if(files.has(path))return false;files.set(path,structuredClone(data));return true},
 async reserve(){return true}
};
const original={...tea,cat:'Кофе',name:'Цикорй',body:'Вкус с ореховой ноткой',at:10};
const review={...other,cat:original.cat,name:original.name,body:'Мне понравился со льдом',at:20};
const taken={...other,cat:'Цикорий',name:'Классический',image:'d'.repeat(36)};
const source='Кофе:цикорй',title='Цикорий с молоком',destination='Цикорий:цикорийсмолоком';
const openPost=async({page:p,tab},query)=>{
 await tab(1);await p.fill('#query',query);await p.click('[data-match]');await p.waitForSelector('.drink')
};
(async()=>{
 const {reports}=await import('../supabase/functions/drink-duplicates/reports.mjs');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const owner=await openPage(browser,320,[original,taken]),p=owner.page;
  const guest=await openPage(browser,390,[{...review,author:'self'},{...original,author:'other'},taken]),q=guest.page;
  let offline=false;
  async function connect(page,actor){
   await page.exposeFunction('duplicatesMock',async input=>{
    if(offline&&input.op==='correct')return {error:true};
    const get=async()=>page.evaluate(async()=>(await window.supabase.createClient().rpc('udtl_tiers21',{op:'get'})).data);
    return {data:await reports(input,store,actor,get)}
   });
   await page.addInitScript(flag=>window.mockMod=flag,actor==='guest');
   await page.reload();await page.waitForSelector('[data-overview]');await page.locator('#launch').waitFor({state:'detached'})
  }
  await connect(p,'owner');
  await openPost(owner,'Цикорй');await p.click('[data-save-list=favorites]');await require('./scan.cjs').edit(p);
  assert.equal(await p.textContent('main h1'),'Изменить оценку');
  assert.equal(await p.locator('#name,#cat,#file,#attach-own').count(),0);
  await p.click('#to-drink');
  // Simulate a name correction from an earlier release. A new review must
  // follow the redirect, while preserving the original storage key.
  const legacy=await p.evaluate(({source,title})=>window.duplicatesMock({op:'correct',version:0,source,name:title,cat:'Цикорий'}),{source,title});
  assert(!legacy.data.error);
  await p.reload();await p.waitForSelector('[data-overview]');await openPost(owner,'Цикорй');
  assert.equal(await p.textContent('main h1'),title);
  assert.equal(await p.textContent('.drink-info small:first-child'),'Цикорий');
  assert.equal(await p.evaluate(()=>window.writes),0);
  assert.equal(await p.getAttribute('.post-body .votes','data-review'),original.image);
  assert.equal(await p.getAttribute('[data-save-list=favorites]','aria-pressed'),'true');
  await p.addInitScript(row=>window.publishRating(row),review);
  await p.reload();await p.waitForSelector('[data-overview]');await openPost(owner,'Цикорй');
  assert.equal(await p.textContent('main h1'),title);
  assert.equal(await p.textContent('.post-body>p'),original.body);
  assert.equal(await p.textContent('.card.review>p'),review.body);
  assert.equal(await p.textContent('.drink-info .line b'),'90 из 100');
  assert.equal(await p.locator('.post-body .picture').count(),1);
  assert.equal(await p.locator('.post-body .picture img').getAttribute('data-photo'),original.image);
  assert.equal(await p.textContent('#edit'),'Изменить оценку и отзыв');
  await p.click('.post-body .chat');await p.waitForSelector('.post-body .comment');
  await connect(q,'guest');await openPost(guest,title);
  assert.equal(await q.textContent('.post-body>p'),original.body);
  assert.equal(await q.textContent('#edit'),'Изменить оценку и отзыв');
  await require('./scan.cjs').edit(q);
  assert.equal(await q.locator('#name,#cat,#file').count(),0);
  assert.equal(await q.locator('#change-category').count(),0,'a contributor cannot move another author’s card');
  assert.equal(await q.inputValue('#body'),review.body);
  const spoof=await q.evaluate(source=>window.duplicatesMock({op:'correct',source,name:'Чужая правка',cat:'Чай',author:'self',mod:true,version:1}),destination);
  assert.deepEqual(spoof.data,{error:'forbidden'});
  assert.equal(files.size,1);
  await require('./scan.cjs').edit(p);await p.fill('#body','Новое описание');
  await p.click('#change-category');
  await p.selectOption('#review-category','Чай');
  offline=true;
  await p.click('#move-drink');
  await p.getByText(/Не удалось подтвердить перенос/).waitFor();
  assert.equal(await p.textContent('.product-cat'),'Цикорий');
  assert.equal(await p.inputValue('#body'),'Новое описание');
  offline=false;
  await p.evaluate(row=>window.publishRating(row),{...taken,cat:'Вода',name:title,image:'f'.repeat(36)});
  await p.selectOption('#review-category','Вода');await p.click('#move-drink');
  await p.getByText(/Здесь уже есть такой напиток/).waitFor();
  assert.equal(files.size,1,'never overwrite an occupied destination');
  await p.selectOption('#review-category','Чай');await p.click('#move-drink');
  await p.locator('.product-cat',{hasText:'Чай'}).waitFor();
  assert.equal(await p.inputValue('#body'),'Новое описание');
  assert.equal(await p.evaluate(()=>window.writes),0);
  await p.click('#send');await p.waitForSelector('.drink');
  assert.equal(await p.textContent('main h1'),title);
  assert.equal(await p.textContent('.post-body>p'),'Новое описание');
  assert.equal(await p.textContent('.card.review>p'),review.body);
  assert.equal(await p.evaluate(()=>window.lastName),original.name);
  assert.equal(await p.evaluate(()=>window.writes),1);
  assert.equal(await p.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  assert.equal((await store.latest()).links[source].cat,'Чай');
  assert.equal(await p.getAttribute('[data-save-list=favorites]','aria-pressed'),'true');
  assert.equal(await p.getAttribute('.post-body .votes','data-review'),original.image);
  await p.click('.post-body .chat');await p.waitForSelector('.post-body .comment');
  await q.reload();await q.locator('#launch').waitFor({state:'detached'});await openPost(guest,title);
  assert.equal(await q.textContent('.drink-info small'),'Чай');
  assert.equal(await q.textContent('.card.review>p'),review.body);
  assert.deepEqual(owner.errors,[]);assert.deepEqual(guest.errors,[]);
  console.log('PASS creator-only category moves, network failure, collision, original review key, draft, favorites, discussion and second account')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
