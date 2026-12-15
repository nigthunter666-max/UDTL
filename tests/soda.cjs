const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {openPage,tea}=require('./ratings.cjs');
const {scan}=require('./scan.cjs');
const cat='Газированные напитки',old='Лимонады',title='Черноголовка «Мандарин»';
const encoded='Черноголовка Газированный напиток &quot;Мандарин&quot;';
const tag='[UDTL1:G] ';
async function check(browser,width){
 const rows=[
  {...tea,cat:old,name:encoded,grade:'F',at:10,body:'Первая проба'},
  {...tea,cat:old,name:tag+encoded,grade:'A',at:20,body:'Новая проба',image:'b'.repeat(36)},
  {...tea,cat,name:title,author:'friend',grade:'S',image:'c'.repeat(36),at:30,body:'Сочный вкус'},
  {...tea,cat:old,name:'Кока-Кола',grade:'D',image:'d'.repeat(36)},
  {...tea,cat,name:'Coca-Cola',grade:'C',author:'friend',image:'e'.repeat(36)}
 ];
 const {page:p,tab,errors}=await openPage(browser,width,rows);
 p.setDefaultTimeout(9500);
 await p.evaluate(()=>localStorage.setItem('udtl-library-v1:account-1',JSON.stringify({
  favorites:['Лимонады:черноголовкагазированныйнапитокquotмандаринquot','Газированные напитки:черноголовкамандарин'],
  wishlist:['Лимонады:cocacola'],history:[]})));
 await p.reload();await p.waitForSelector('[data-cat]');await p.locator('#launch').waitFor({state:'detached'});
 assert.deepEqual(await p.locator('[data-cat]').evaluateAll(rows=>rows.map(r=>r.dataset.cat)),[cat]);
 assert.equal(await p.textContent('[data-cat] small'),'2 напитка');
 await p.click('[data-cat]');assert.deepEqual(await p.locator('.tile small').allTextContents(),['90','30']);
 await p.locator('.tile').first().click();
 assert.equal(await p.textContent('main h1'),title);
 assert.equal(await p.getAttribute('[data-save-list=favorites]','aria-pressed'),'true');
 for(const text of ['Первая проба','Новая проба','Сочный вкус'])assert((await p.innerText('main')).includes(text));
 assert(!(await p.innerText('main')).includes('quot'));
 await p.click('#edit');await scan(p,{cat:old,name:encoded});
 assert.equal(await p.textContent('.product-card h2'),title);
 assert.equal(await p.textContent('.product-cat'),cat);
 assert.equal(await p.inputValue('#body'),'Новая проба');
 await p.fill('#body','Правка после объединения');
 await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.evaluate(()=>window.lastName),tag+encoded);
 await tab(1);await p.fill('#query','мандарин');assert.equal(await p.locator('[data-match]').count(),1);
 await p.fill('#query','фанта');assert.equal(await p.locator('[data-match]').count(),0);
 await tab(3);assert.equal(await p.textContent('[data-library=favorites] b'),'1');
 await p.click('[data-library=wishlist]');await p.click('[data-library-item]');
 assert.equal(await p.textContent('.drink-info .line b'),'30 из 100');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'single soda ranking, legacy aliases, both reviews, one vote, old bookmarks and exact edit key')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{for(const width of [320,390])await check(browser,width)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
