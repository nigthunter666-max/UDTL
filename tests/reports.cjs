// Run the real Edge report logic over an in-memory object store and two browser sessions.
const {chromium,webkit}=require('playwright');
const {openPage,tea,other}=require('./ratings.cjs');
const assert=require('node:assert/strict');
const cat='Энергетики',title='Адреналин',alt='Rush Classic';
const rows=[
 {...tea,cat,name:title,body:'Первая банка',at:10,grade:'F'},
 {...other,cat,name:title,body:'Вкусно',at:11,grade:'S'},
 {...tea,cat:'Лимонады',name:alt,body:'Вторая банка',at:12,image:'c'.repeat(36),grade:'A'},
 {...other,cat,name:'Адреналин Зеро',image:'d'.repeat(36),grade:'B'}
];
const map=new Map();
const store={
 read:async p=>structuredClone(map.get(p)||null),
 async latest(){return this.read([...map.keys()].filter(k=>k.startsWith('decisions/')).sort().at(-1))},
 async insert(p,o){if(map.has(p))return false;map.set(p,structuredClone(o));return true},
 async reserve(){return true},
 async *batches(){yield [...map.keys()].filter(k=>k.startsWith('reports/')).map(k=>k.split('/')[1].split('.')[0])}
};
const fit=async p=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,dialog,.case,.report-body,.dup-row')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.id||e.className)),[]);
async function snap(p,name){
 if(!process.env.CAPTURE)return;
 await p.waitForTimeout(380);
 await p.screenshot({path:process.env.CAPTURE+'/report-'+name+'.png'})
}
let reports,fail=false;
async function session(browser,width,mod){
 const result=await openPage(browser,width,rows);
 const p=result.page;
 await p.exposeFunction('duplicatesMock',async input=>{
  if(fail&&input.op==='report')return {error:true};
  return {data:await reports(input,store,mod?'admin':'user',async()=>({mod,entries20:rows}))}
 });
 await p.addInitScript(flag=>window.mockMod=flag,mod);
 await p.reload();await p.waitForSelector('[data-overview]');await p.locator('#launch').waitFor({state:'detached'});
 return result
}
async function run(browser){
 const user=await session(browser,390,false),p=user.page;
 const moderator=await session(browser,320,true),m=moderator.page;
 await user.tab(3);assert.equal(await p.locator('#reports-open').count(),0);
 await user.tab(1);await p.fill('#query','Rush Classic');await p.click('[data-match]');
 await p.click('[data-save-list=favorites]');await p.click('#report-duplicate');
 await p.waitForSelector('[data-duplicate]');
 assert.equal(await p.locator('[data-duplicate]').count(),2);
 assert.equal(await p.locator('[data-duplicate]').filter({hasText:alt}).count(),0);
 await snap(p,'picker');await fit(p);
 await p.fill('#report-query','Латте');await p.getByText('Ничего не найдено. Попробуй другое написание.').waitFor();
 await p.fill('#report-query','Adrenaline Rush');await p.click('[data-duplicate]');
 await p.fill('#report-note','Это оригинал. <b>Тот же вкус</b>');
 await p.click('#report-change');await p.click('[data-duplicate]');
 assert.equal(await p.inputValue('#report-note'),'Это оригинал. <b>Тот же вкус</b>');
 await fit(p);await snap(p,'chosen');
 fail=true;await p.click('#submit-report');await p.getByText(/Отправку не удалось/).waitFor();
 assert.equal(map.size,0);fail=false;
 await p.click('#submit-report');await p.getByText(/Жалоба отправлена/).waitFor();await p.click('#submit-report');
 await p.waitForSelector('#report-dialog',{state:'detached'});
 await p.click('#to-results');await p.fill('#query','Adrenaline Rush');await p.click('[data-match]');
 await p.click('#report-duplicate');await p.fill('#report-query',alt);await p.click('[data-duplicate]');
 await p.click('#submit-report');await p.getByText('Эта пара уже на проверке.').waitFor();
 await p.click('#submit-report');assert.equal(map.size,1);
 assert.equal(await p.textContent('.drink-info .line b'),'50 из 100');
 await moderator.tab(3);await m.click('#reports-open');await m.waitForSelector('[data-case]');
 assert.equal(await m.locator('[data-case]').count(),1);
 assert.equal(await m.locator('[data-case] p b').count(),0);
 assert.equal(await m.isDisabled('[data-merge]'),true);
 await m.click('[data-keep="1"]');await snap(m,'queue');await fit(m);
 m.once('dialog',d=>d.dismiss());await m.click('[data-merge]');assert.equal(map.size,1);
 m.once('dialog',d=>d.accept());await m.click('[data-merge]');
 await m.getByText('Сейчас нет жалоб на дубли.').waitFor();
 assert.equal(await m.evaluate(()=>window.writes),0);
 await p.reload();await p.waitForSelector('[data-overview]');
 assert.equal(await p.locator('[data-cat]').count(),1);
 assert.equal(await p.textContent('[data-cat] small'),'2 напитка');
 await user.tab(3);assert.equal(await p.textContent('[data-library=favorites] b'),'1');
 assert.deepEqual(await p.locator('.account .stats b').allTextContents(),['1','1','1'],'Merged cards count once, including across categories');
 await p.click('[data-library=favorites]');await p.click('[data-library-item]');
 assert.equal(await p.textContent('main h1'),title);
 assert.equal(await p.textContent('.drink-info .line b'),'90 из 100');
 assert.equal(await p.locator('.review').count(),3);
 assert.equal(await p.locator('#delete-review').count(),1);
 await p.getByText('Первая банка',{exact:true}).waitFor();await p.getByText('Вторая банка',{exact:true}).waitFor();
 await p.click('#edit');assert.equal(await p.inputValue('#body'),'Вторая банка');
 await p.fill('#body','Обновил отзыв');await p.click('[data-grade=B]');await p.click('#send');
 await p.waitForSelector('.drink-info');
 assert.equal(await p.evaluate(()=>window.lastName),alt);
 assert.equal(await p.textContent('.drink-info .line b'),'80 из 100');
 await user.tab(1);await p.fill('#query',alt);assert.equal(await p.locator('[data-match]').count(),1);
 await p.click('[data-match]');assert.equal(await p.textContent('main h1'),title);
 await p.click('#report-duplicate');await p.click('[data-duplicate]');
 await p.click('#submit-report');await p.getByText(/Жалоба отправлена/).waitFor();
 await m.click('#refresh-reports');await m.waitForSelector('[data-case]');
 m.once('dialog',d=>d.accept());await m.click('[data-reject]');
 await m.getByText('Сейчас нет жалоб на дубли.').waitFor();
 await p.click('#submit-report');await user.tab(1);await p.fill('#query','Зеро');
 assert.equal(await p.locator('[data-match]').count(),1);
 await p.exposeFunction('barcodeMock',()=>({data:{drink:{cat:'Лимонады',name:alt}}}));
 await p.click('.scan-button');await p.fill('#scan-number','96385074');await p.click('#scanner [type=submit]');
 await p.waitForSelector('.drink-info');assert.equal(await p.textContent('main h1'),title);
 assert.deepEqual(user.errors,[]);assert.deepEqual(moderator.errors,[]);
 console.log('PASS two roles, reversed pair, failure/retry, merge across categories, reviews, rank, favorites, edit, old names and codes, rejection')
}
(async()=>{
 ({reports}=await import('../supabase/functions/drink-duplicates/reports.mjs'));
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await run(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
