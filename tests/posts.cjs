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
  await openPost(owner,'Цикорй');await p.click('[data-save-list=favorites]');await p.click('#edit');
  assert.equal(await p.textContent('main h1'),'Изменить пост');
  assert.equal(await p.isDisabled('#cat'),false);
  await p.fill('#name','Классический');await p.selectOption('#cat','Цикорий');await p.click('#send');
  assert.match(await p.textContent('#error'),/уже есть/);
  assert.equal(files.size,0);
  await p.fill('#name',title);await p.click('#to-drink');await p.click('#edit');
  assert.equal(await p.inputValue('#name'),title);
  assert.equal(await p.inputValue('#cat'),'Цикорий');
  offline=true;await p.click('#send');await p.getByText(/Сервер не подтвердил правку/).waitFor();
  assert.equal(files.size,0);offline=false;await p.click('#send');await p.waitForSelector('.drink');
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
  assert.equal(await p.textContent('#edit'),'Изменить пост');
  await p.click('.post-body .chat');await p.waitForSelector('.post-body .comment');
  await connect(q,'guest');await openPost(guest,title);
  assert.equal(await q.textContent('.post-body>p'),original.body);
  assert.equal(await q.textContent('#edit'),'Изменить свой отзыв');
  await q.click('#edit');assert.equal(await q.isDisabled('#cat'),true);
  assert.equal(await q.getAttribute('#name','readonly'),'');
  assert.equal(await q.inputValue('#body'),review.body);
  const spoof=await q.evaluate(source=>window.duplicatesMock({op:'correct',source,name:'Чужая правка',cat:'Чай',author:'self',mod:true,version:1}),destination);
  assert.deepEqual(spoof.data,{error:'forbidden'});
  assert.equal(files.size,1);
  await p.click('#edit');await p.fill('#body','Новое описание');await p.fill('#name','Цикорий с Молоком');
  await p.click('#send');await p.waitForSelector('.drink');
  assert.equal(await p.textContent('main h1'),'Цикорий с Молоком');
  assert.equal(await p.textContent('.post-body>p'),'Новое описание');
  assert.equal(await p.textContent('.card.review>p'),review.body);
  assert.equal(await p.evaluate(()=>window.lastName),original.name);
  assert.equal(await p.evaluate(()=>window.writes),1);
  assert.equal(await p.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  assert.equal((await store.latest()).links[source].cat,'Цикорий');
  assert.deepEqual(owner.errors,[]);assert.deepEqual(guest.errors,[]);
  console.log('PASS post edits, collision, draft, offline retry, favorites, cover, discussion, contributor and moderator restrictions')
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
