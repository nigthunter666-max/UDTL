// Offline browser tests for category selection, rankings and recent drinks.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other}=require('./ratings.cjs');

async function fit(p){
 const overflow=await p.evaluate(()=>Array.from(document.querySelectorAll(
  'main,.picker-list,dialog,.results-head,.leader,.rank-head,.rank-views,.category-row,.category-row .grow'
 )).filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className||el.tagName));
 assert.deepEqual(overflow,[]);
}
async function picker(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,[tea,other]);
 await tab(1);
 const button=p.locator('#open-categories'),dialog=p.locator('#category-picker');
 const search=dialog.locator('input'),options=dialog.locator('[data-add]');
 assert.equal(await button.locator('.total').textContent(),'36');
 assert.equal(await p.locator('main [data-add]').count(),0);
 assert.equal(await p.locator('.collection').count(),1);
 assert.ok((await button.boundingBox()).height<=48);
 await p.fill('#query','чай');assert.equal(await button.isVisible(),false);
 await p.click('#reset-filters');await button.tap();
 assert.equal(await dialog.locator('details').count(),6);
 assert.equal(await dialog.locator('[data-add]:visible').count(),0);
 const names=await options.allTextContents();
 assert.equal(names.length,36);assert.equal(new Set(names).size,names.length);
 assert.ok(!names.includes('Чай'));assert.ok(!names.includes('Лимонады'));
 await fit(p);
 await dialog.locator('summary').first().click();
 await dialog.locator('[data-add="Вода"]').waitFor();
 await dialog.locator('details[open] [data-add="Газированные напитки"]').waitFor();
 await fit(p);
 await dialog.locator('summary').last().click();
 await p.waitForFunction(()=>document.querySelectorAll('#category-picker details[open]').length===1);
 await dialog.locator('details[open] [data-add="Виски"]').waitFor({state:'visible'});
 await dialog.locator('details[open] [data-add="Соджу"]').waitFor();
 for(const query of ['сОдЖ','SOJU']){
  await search.fill(query);
  assert.deepEqual(await options.allTextContents(),['Соджу'])
 }
 await search.fill('цИКОр');
 assert.deepEqual(await options.allTextContents(),['Цикорий']);
 for(const query of ['газированные нап','ГАЗИРОВКА','Лимонад','лимонады']){
  await search.fill(query);
  assert.deepEqual(await options.allTextContents(),['Газированные напитки'])
 }
 await search.fill('неттакойкатегории');
 await dialog.locator('[role=status]').waitFor();
 await search.press('Escape');
 assert.equal(await search.inputValue(),'');
 await search.press('Escape');
 await dialog.waitFor({state:'detached'});
 assert.equal(await button.evaluate(b=>b===document.activeElement),true);
 await button.click();await search.fill('ЛИ-керы');
 assert.deepEqual(await options.allTextContents(),['Ликёры']);
 await search.press('Enter');
 assert.equal(await options.evaluate(el=>el===document.activeElement),true);
 assert.equal(await p.locator('#scanner').count(),0);
 await p.keyboard.press('Enter');await dialog.waitFor({state:'detached'});
 await p.waitForSelector('#scanner');
 assert.equal(await p.locator('#cat,#name,#file').count(),0);
 await p.click('#scanner .dismiss');await p.waitForSelector('#scanner',{state:'detached'});
 const all=[...names,'Чай'];
 await tab(1);await button.click();await dialog.locator('.dismiss').click();
 await dialog.waitFor({state:'detached'});
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'compact category picker, grouped options, search, Escape, selection and filters');
 return all
}
async function rankings(browser,width){
 const day=n=>Date.UTC(2026,1,n,12);
 const juice={...tea,cat:'Соки',name:'Апельсин',grade:'C',at:day(2)};
 const rows=[
  {...tea,grade:'F',at:new Date(day(1)).toISOString()},
  {...tea,at:day(7)/1000},{...other,at:day(8)},
  juice,{...juice,author:'u2'},{...juice,author:'u3'},
  {...juice,at:day(9)}, // same author, same drink: still 3 votes, still February 2
  {...tea,cat:'Кофе',grade:'S',at:day(3)}, // same name as tea, different category
  {...tea,name:'Латте',cat:'Кофе',grade:'S',at:'invalid'},
  ...['u1','u2'].map(author=>({...tea,author,name:'Американо',cat:'Кофе',grade:'D',at:day(4)})),
  {...tea,cat:'Вода',grade:'?',at:day(10)}
 ];
 const {page:p,errors}=await openPage(browser,width,rows);
 const drinks=p.locator('[data-leader]');
 await p.click('[data-scope="1"]');
 await p.click('[data-rank-view="drinks"]');
 assert.deepEqual(await p.locator('.drink-group').allTextContents(),['Кофе','Соки','Чай']);
 assert.deepEqual(await drinks.locator('.medal').allTextContents(),['1','1','3','1','1']);
 assert.equal(await drinks.last().getAttribute('data-group'),'Чай');
 assert.equal(await drinks.last().locator('.leader-stats span').first().textContent(),'S90');
 await p.selectOption('#drink-sort','popular');await fit(p);
 assert.deepEqual(await drinks.locator('.medal').allTextContents(),['1','2','2','1','1']);
 assert.equal(await drinks.first().locator('strong').first().textContent(),'Американо');
 await p.selectOption('#drink-category','Соки');
 assert.equal(await drinks.count(),1);
 assert.equal(await p.locator('.drink-group').count(),0);
 assert.equal(await drinks.first().getAttribute('data-group'),'Соки');
 assert.equal(await drinks.first().locator('.leader-stats span').first().textContent(),'3 оценки');
 await drinks.first().click();
 assert.equal(await p.textContent('.drink-info .line b'),'40 из 100');
 await p.click('#to-leaders');assert.equal(await p.inputValue('#drink-sort'),'popular');
 assert.equal(await p.inputValue('#drink-category'),'Соки');
 await p.selectOption('#drink-sort','recent');await fit(p);
 assert.match(await p.textContent('.recent-title+.hint'),/Все категории/);
 assert.equal(await drinks.locator('.medal').count(),0);
 assert.deepEqual(await drinks.evaluateAll(list=>list.map(el=>el.dataset.group)),['Кофе','Кофе','Соки','Чай','Кофе']);
 assert.equal(await p.locator('.rank-date').last().textContent(),'Без даты');
 await drinks.first().click();assert.equal(await p.textContent('.drink-info .line b'),'20 из 100');
 await p.click('#to-leaders');await p.waitForSelector('.rank-date');
 assert.equal(await p.inputValue('#drink-sort'),'recent');
 await p.click('[data-rank-view="categories"]');
 assert.equal(await p.getAttribute('[data-scope="1"]','aria-pressed'),'true');
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'independent category rankings, filter, shared places, unique voters, mixed date formats, first rating and return to ranking')
}
async function lastCategory(browser,names){
 const rows=names.slice(1).map(cat=>({...tea,cat}));
 const {page:p,tab,errors}=await openPage(browser,320,rows);
 await tab(1);await p.click('#open-categories');
 assert.deepEqual(await p.locator('#category-picker [data-add]:visible').allTextContents(),[names[0]]);
 await p.fill('#category-picker input','проверка');
 await p.waitForSelector('#category-picker [role=status]');
 await p.fill('#category-picker input','');
 await p.click('#category-picker [data-add]');
 await p.waitForSelector('#scanner');assert.equal(await p.locator('#cat').count(),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS direct selection of the last available category')
}
async function boundary(browser){
 const rows=Array.from({length:26},(_,i)=>({...tea,cat:'Лимонады',name:'Цитрус '+(100+i),grade:i<25?'A':'C'}));
 const {page:p,tab,errors}=await openPage(browser,320,[...rows,{...tea,name:'Цитрус из чая',grade:'S'}]);
 await p.click('[data-rank-view="drinks"]');
 await p.click('#more-drinks');
 const ranks=await p.locator('[data-leader] .medal').allTextContents();
 assert.deepEqual(ranks,[...Array(25).fill('1'),'26','1']);
 await tab(1);
 await p.fill('#query','цитрус');
 const matches=await p.locator('[data-match]').evaluateAll(list=>list.map(x=>x.dataset.group));
 assert.deepEqual(matches,[...Array(26).fill('Газированные напитки'),'Чай']);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS ties across pagination, independent following category, grouped search even with a higher score in another category')
}
async function extremes(browser,names){
 for(const filled of [false,true]){
  const rows=filled?names.map((cat,i)=>({...tea,cat,name:'Напиток '+i,at:Date.UTC(2026,2,1)})):[];
  const {page:p,tab,errors}=await openPage(browser,320,rows);
  if(filled){
   // The artwork must work offline, including for the last, offscreen category.
   const cards=p.locator('.category-row');
   assert.equal(await cards.count(),names.length);
   const art=await cards.evaluateAll(async rows=>{
    const sources=rows.map(row=>getComputedStyle(row.querySelector('.category-still')).backgroundImage);
    for(const src of new Set(sources)){
     if(!src.startsWith('url("data:image/svg+xml,'))throw Error('Missing local category illustration');
     const img=new Image();img.src=src.slice(5,-2);await img.decode()
    }
    return Object.fromEntries(rows.map((row,i)=>[row.dataset.cat,sources[i]]))
   });
   assert.notEqual(art['Чай'],art['Кофе']);
   for(const width of [320,390,680,900]){
    await p.setViewportSize({width,height:760});await fit(p)
   }
   await p.setViewportSize({width:320,height:760})
  }
  await tab(1);await fit(p);
  if(filled){
   assert.equal(await p.locator('#open-categories').count(),0);
   assert.equal(await p.locator('.collection').count(),names.length);
   const title=p.locator('[data-cat="Газированные напитки"] .collection-title');
   for(const width of [320,340,520,800]){
    await p.setViewportSize({width,height:760});
    for(const font of ['', 'DejaVu Sans'])assert.equal(await title.evaluate((el,font)=>{
     el.style.fontFamily=font;
     const word=document.createRange();
     word.setStart(el.firstChild,0);word.setEnd(el.firstChild,el.textContent.indexOf(' '));
     const lines=word.getClientRects().length;
     el.style.removeProperty('font-family');
     return lines
    },font),1,'Газированные must fit at '+width+'px with '+(font||'the default font'))
   }
   await p.setViewportSize({width:320,height:760});
   for(const category of ['Цикорий','Газированные напитки','Соджу','Водка','Саке']){
    await p.selectOption('#category',category);
    assert.equal(await p.locator('[data-match]').count(),1);
    assert.equal(await p.getAttribute('[data-match]','data-group'),category)
   }
  }else{
   await p.click('#open-categories');assert.equal(await p.locator('#category-picker [data-add]').count(),names.length);
   await p.click('.dismiss')
  }
  await tab(0);
  await p.click('[data-rank-view="drinks"]');
  for(const view of ['points','recent']){
   await p.selectOption('#drink-sort',view);
   if(filled){
    assert.equal(await p.locator('[data-leader]').count(),24);
    await p.click('#more-drinks');
    assert.equal(await p.locator('[data-leader]').count(),names.length);
    assert.deepEqual(await p.locator('[data-leader] .medal').allTextContents(),view==='points'?names.map(()=>'1'):[]);
    await fit(p);
    const last=p.locator('[data-leader]').last();
    await last.scrollIntoViewIfNeeded();
    const top=await p.locator('main').evaluate(el=>el.scrollTop);
    await last.click();await p.click('#to-leaders');
    assert.equal(await p.locator('main').evaluate(el=>el.scrollTop),top);
    assert.equal(await p.locator('[data-leader]').count(),names.length)
   }else await p.getByText('Напитков пока нет').waitFor();
  }
  assert.deepEqual(errors,[]);await p.close()
 }
 console.log('PASS empty catalogue, all categories filled, pagination and scroll restoration')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  let names;
  for(const width of [320,390,900]){
   names=await picker(browser,width);
   await rankings(browser,width)
  }
  await lastCategory(browser,names);
  await boundary(browser);
  await extremes(browser,names)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
