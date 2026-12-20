// Exercise the 0.28.0 screens against local rating fixtures only.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other}=require('./ratings.cjs');

const name='Очень длинное название '.repeat(4)+'<b>Чай</b>';
const rows=[
 {...tea,grade:'F',at:10,body:'Старая версия'},
 {...tea,body:'Мой отзыв'},other,
 {...other,name:'С молоком',image:'c'.repeat(36),grade:'F'},
 {...tea,cat:'Кофе',name:'Айс-латте',image:'d'.repeat(36),grade:'B'},
 {...other,cat:'Вода',name:'Родниковая',image:'e'.repeat(36),grade:'B'},
 {...tea,cat:'Кисломолочные напитки',name,image:'f'.repeat(36),grade:'F'}
];
async function screens(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,rows);
 const fit=async()=>assert.ok(await p.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 const all=selector=>p.locator(selector).allTextContents();
 const picture=async selector=>{
  await p.locator(selector).first().scrollIntoViewIfNeeded();
  await p.waitForFunction(s=>document.querySelector(s+' img')?.naturalWidth>0,selector);
  const src=await p.getAttribute(selector+' img','src');
  await p.click(selector+' .zoom');
  await p.waitForSelector('dialog[open]');
  assert.equal(await p.getAttribute('dialog img','src'),src);
  if(width===390)await p.keyboard.press('Escape');
  else await p.click('dialog button');
  await p.waitForSelector('dialog',{state:'detached'})
 };
 const categories=()=>p.locator('[data-cat]').evaluateAll(rows=>rows.map(r=>r.dataset.cat));
 const names=['Вода','Кисломолочные напитки','Кофе','Чай'];
 assert.deepEqual(await categories(),names);
 // Visit every cover before checking counts, including those hidden
 // in the compact category layout. Review images stay lazy.
 await p.click('[data-rank-view=drinks]');
 for(const row of await p.locator('[data-leader]').all()){
  await row.scrollIntoViewIfNeeded();
  await p.waitForFunction(el=>el.querySelector('img')?.naturalWidth>0,await row.elementHandle())
 }
 await p.click('[data-rank-view=categories]');
 assert.deepEqual(await all('[data-cat] small'),['1 напиток','1 напиток','1 напиток','2 напитка']);
 // Count only current votes. The earlier edit for the same author is excluded.
 assert.equal(await p.textContent('[data-cat="Чай"] .category-data span'),'3 оценки');
 assert.equal(await p.locator('.winner,.medal,.score,[data-cat] .meter').count(),0);
 await p.click('[data-cat="Чай"]');
 assert.equal(await p.textContent('.board-head'),'2 напитка');
 assert.deepEqual(await all('.tile .medal'),['1','2']);
 assert.deepEqual(await all('.tile small'),['90','0']);
 assert.deepEqual(await all('.tile-data span'),['2 оценки','1 оценка']);
 assert.equal(await p.locator('.board-heading .category-still').count(),1);
 await p.click('#to-rank');
 if(width===320){
  await p.click('[data-cat="Кисломолочные напитки"]');
  const larger=await p.addStyleTag({content:'html{font-size:20px!important}'});
  const lines=await p.locator('.board-heading h1').evaluate(title=>{
   const range=document.createRange();
   range.setStart(title.firstChild,0);range.setEnd(title.firstChild,title.textContent.indexOf(' '));
   return range.getClientRects().length
  });
  assert.equal(lines,1,'Scale the decoration before breaking a word');
  await fit();
  await larger.evaluate(el=>el.remove());
  await p.click('#to-rank')
 }
 await fit();
 await p.click('[data-scope="1"]');
 assert.deepEqual(await categories(),names.slice(1));
 assert.equal(await p.locator('[data-cat] .medal,[data-cat] .score').count(),0);
 assert.equal(await p.textContent('[data-cat="Чай"] small'),'1 напиток');
 // Only covers should be requested before opening the other user's review.
 assert.deepEqual((await p.evaluate(()=>window.photoCalls)).sort(),[...new Set(rows.filter(r=>r!==other).map(r=>r.image))].sort());
 await p.click('[data-cat="Чай"]');
 assert.equal(await p.locator('.tile').count(),1);
 assert.equal(await p.textContent('.tile small'),'80');
 assert.equal(await p.locator('.tile-data span').count(),0,'No global counts on a personal board');
 await p.click('.tile');
 assert.equal(await p.textContent('.line b'),'90 из 100');
 assert.equal(await p.textContent('.my-score .rank'),'A');
 assert.deepEqual(await all('.legend b'),['1','1','0','0','0','0']);
 assert.deepEqual(await all('.legend .rated i'),['S','A']);
 assert.equal(await p.locator('.distribution span').count(),2);
 assert.ok(await p.evaluate(()=>document.querySelector('.legend').getBoundingClientRect().bottom<=
  document.querySelector('.review .byline').getBoundingClientRect().top));
 assert.equal(await p.locator('.review').count(),2);
 await picture('.cover');await picture('.review .sample');
 assert.deepEqual((await p.evaluate(()=>window.photoCalls)).sort(),[...new Set(rows.map(r=>r.image))].sort());
 await fit();
 await p.click('#to-board');await p.click('#to-rank');
 assert.equal(await p.getAttribute('[data-scope="1"]','aria-pressed'),'true');
 await p.click('[data-scope="0"]');
 assert.deepEqual(await categories(),names);
 await tab(3);
 assert.deepEqual(await all('.stats b'),['3','3','1']);
 assert.equal(await p.locator('.mine-row').count(),0);
 await p.click('[data-library=history]');
 assert.equal(await p.locator('.mine-row').count(),3);
 assert.equal(await p.locator('[data-mine="S"]').isDisabled(),true);
 await p.click('[data-mine="F"]');
 assert.equal(await p.locator('.mine-row').count(),1);
 assert.ok((await p.textContent('.mine-row .grow')).includes(name));
 assert.equal(await p.locator('.mine-row .grow b').count(),0);
 await fit();
 await p.locator('.mine-row').scrollIntoViewIfNeeded();
 const top=await p.locator('main').evaluate(e=>e.scrollTop);
 await p.click('.mine-row');
 assert.equal(await p.textContent('h1'),name);
 assert.equal(await p.textContent('.line b'),'0 из 100');
 assert.equal(await p.textContent('.no-reviews'),'Отзывов пока нет');
 await fit();
 await require('./scan.cjs').edit(p);await p.click('#to-drink');
 await p.click('#to-library');
 assert.equal(await p.getAttribute('[data-mine="F"]','aria-pressed'),'true');
 assert.equal(await p.locator('main').evaluate(e=>e.scrollTop),top);
 await p.click('#all-mine');
 assert.equal(await p.locator('.mine-row').count(),3);
 assert.equal(await p.evaluate(()=>window.writes),0);
 // Saving from a personal board returns to that board, with the new grade.
 await tab(0);await p.click('[data-scope="1"]');await p.click('[data-cat="Чай"]');
 await p.click('.tile');await require('./scan.cjs').edit(p);
 await p.locator('[data-grade=C]').press('Enter');
 await p.click('#send');await p.waitForSelector('.tile');
 assert.equal(await p.textContent('.tile small'),'40');
 if(await p.locator('#xp-notice .dismiss-notice').isVisible())await p.click('#xp-notice .dismiss-notice');
 await p.click('#to-rank');
 assert.deepEqual(await categories(),names.slice(1));
 assert.equal(await p.locator('[data-cat] .score').count(),0);
 assert.equal(await p.evaluate(()=>window.writes),1);
 assert.deepEqual(errors,[]);
 await p.close();
 console.log('PASS',width,'alphabetical categories, places inside each category, personal and overall scores, photos, profile filters and return')
}
async function empty(browser){
 const {page:p,tab,errors}=await openPage(browser,320,[other]);
 await p.click('[data-scope="1"]');
 assert.equal(await p.locator('[data-cat]').count(),0);
 await p.click('[data-add]');await p.waitForSelector('#scanner');await p.click('#scanner .dismiss');await p.waitForSelector('#scanner',{state:'detached'});
 await tab(3);
 assert.deepEqual(await p.locator('.stats b').allTextContents(),['0','0','0']);
 await p.click('[data-library=history]');
 await p.click('[data-add]');await p.waitForSelector('#scanner');await p.click('#scanner .dismiss');await p.waitForSelector('#scanner',{state:'detached'});
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS empty personal profile and ranking')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  for(const width of [320,390,900])await screens(browser,width);
  await empty(browser)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
