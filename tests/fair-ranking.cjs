// Intercept all network calls, including the clock. No live accounts.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {openPage,tea}=require('./ratings.cjs');
const day=86400000,start=Date.UTC(2026,11,16,1);
const make=(name,grade,author='self',at=100)=>({...tea,name,grade,author,at});
const group=(name,grades)=>[...grades].map((g,i)=>make(name,g,'person'+i));
const sample=[
 make('Мята 250 мл','F','self',30),make('Мята (0,5 л)','C','self',45),make('Мята [450 ml]','S'),
 {...make('Скрытый','S'),hidden:true},make('Без имени','S',''),
 ...group('Север','AAAAAAAAAAAA'),...group('Лист','FSS'),make('Ночь','F'),
 {...make('Гора','F'),cat:'Вода'}
];
const pulse=(p,rows,now)=>p.evaluate(([rows,xpNow])=>{
 window.mockRows=rows;window.mockLedger={xpNow};
 document.dispatchEvent(new Event('visibilitychange'))
},[rows,now]);
const leaders='[data-leader]';
const open=async p=>{
 await p.click('[data-rank-view=drinks]');
 await p.waitForSelector(leaders);
 await p.waitForFunction(()=>!document.querySelector('.moving-pill'))
};
const ids=p=>p.locator(leaders).evaluateAll(list=>list.map(x=>x.dataset.item));
const close=async p=>{
 await p.click('#score-guide .dismiss');
 await p.waitForSelector('#score-guide',{state:'detached'})
};
async function ranking(browser,width){
 const {page:p,errors}=await openPage(browser,width,sample);
 await open(p);
 // Prior is 1260/18 = 70, including the other category. No extra votes
 // from the two older packages and no minimum-voter cutoff.
 assert.deepEqual(await ids(p),['гора','север','мята','лист','ночь']);
 const scores=()=>p.locator('[data-index] b').allTextContents();
 assert.deepEqual(await scores(),['52,5','78','77,5','68,3','52,5']);
 assert.equal(await p.locator('.rank-delta').count(),0);
 await p.click('[data-index="мята"]');
 assert.equal(await p.textContent('.actual-score .index-math'),'(100 + 3 × 70) ÷ 4 ≈ 77,5');
 assert.match(await p.innerText('.week-note'),/нет данных/);
 await p.click('#try-score');
 assert.equal(await p.textContent('.example-math'),'(80 + 100) ÷ 2 = 90');
 assert.equal(await p.textContent('.score-example .index-math'),'(180 + 3 × 60) ÷ 5 = 72');
 await close(p);
 await p.click('[data-item="лист"]');
 assert.equal(await p.textContent('#raw-score b'),'66,7 из 100');
 assert.equal(await p.textContent('.opinion'),'Мнения разделились');
 assert.deepEqual(await p.locator('.legend b').allTextContents(),['2','0','0','0','0','1']);
 await p.click('#raw-score');await close(p);
 await p.click('#to-leaders');
 await p.click('[data-item="север"]');
 assert.equal(await p.textContent('.opinion'),'Все выбрали тир A');
 await p.click('#to-leaders');
 await p.click('[data-item="мята"]');
 assert.equal(await p.textContent('.opinion'),'Пока мало оценок');
 await p.click('#to-leaders');
 const edited=sample.map(r=>r.name==='Мята [450 ml]'?{...r,grade:'D',at:201}:r);
 await pulse(p,edited,start+7*day);
 await p.waitForSelector('[data-item="мята"] .down');
 assert.deepEqual(await ids(p),['гора','север','лист','мята','ночь']);
 assert.equal(await p.textContent('[data-item="мята"] .down'),'1');
 assert.equal(await p.textContent('[data-item="лист"] .up'),'1');
 await p.selectOption('#drink-sort','popular');
 assert.equal(await p.locator('.rank-delta').count(),0);
 await p.selectOption('#drink-sort','points');
 await pulse(p,edited.filter(r=>r.name!=='Лист'),start+7*day+1);
 await p.waitForSelector('[data-item="лист"]',{state:'detached'});
 assert.equal(await p.locator('[data-item="мята"] .down').count(),0);
 await pulse(p,edited.filter(r=>r.name!=='Лист'),start+8*day);
 await p.waitForSelector('.rank-delta',{state:'detached'});
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'global prior, deduplication, grades, agreement, edit, removal and exact server week')
}
async function retained(browser){
 const row=(name,at)=>({...make(name,'A','self',start-10000+at),xpMeta:{first:start-10000+at}});
 const {page:p,tab,errors}=await openPage(browser,390,[row('Мята 250 мл',1),row('Мята [450 ml]',2)]);
 await open(p);
 assert.deepEqual(await ids(p),['мята']);
 assert.equal(await p.textContent('.few-votes'),'Пока 1 оценка');
 await tab(3);
 assert.equal(await p.textContent('.level-line span'),'80 XP');
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS new volume grouping preserves previously earned XP')
}
async function movement(browser,width){
 const rows=Array.from({length:28},(_,i)=>make('Тест '+(100+i),'B','guest'));
 const {page:p,errors}=await openPage(browser,width,rows);
 await open(p);
 assert.deepEqual(await p.locator('.standing .medal').allTextContents(),Array(24).fill('1'));
 await p.click('#more-drinks');
 await p.evaluate(()=>{
  document.querySelector('[data-item="тест115"]').scrollIntoView({block:'center'});
  document.querySelector('[data-index="тест115"]').focus({preventScroll:true})
 });
 await p.waitForTimeout(360);
 const anchor=async()=>p.locator('[data-item="тест115"]').evaluate(el=>el.getBoundingClientRect().top);
 const top=await anchor();
 await p.evaluate(()=>{
  window.moves=[];
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(frames,timing){
   if(this.matches('.standing'))window.moves.push([frames,timing]);
   return animate.apply(this,arguments)
  }
 });
 const fresh=[...rows,make('Первый','S','other')];
 // A new leader above the fold must not move any of the visible rows.
 await pulse(p,fresh,start+1);
 await p.waitForSelector('[data-item="первый"]',{state:'attached'});
 assert.ok(Math.abs((await anchor())-top)<1.1);
 assert.equal(await p.evaluate(()=>document.activeElement.dataset.index),'тест115');
 assert.equal(await p.evaluate(()=>window.moves.length),0);
 const updated=fresh.map(r=>r.name==='Тест 116'?{...r,grade:'F'}:r);
 await pulse(p,updated,start+2);
 await p.waitForFunction(()=>document.querySelector('[data-item="тест116"] .medal').textContent==='29');
 const moves=await p.evaluate(()=>window.moves);
 if(width===390){
  assert(moves.length>0&&moves.every(([frames,t])=>t.duration<300&&frames.every(f=>Object.keys(f).join()==='transform')))
 }else assert.equal(moves.length,0);
 await pulse(p,fresh,start+3);
 await p.waitForFunction(()=>document.querySelector('[data-item="тест116"] .medal').textContent==='2');
 await p.waitForTimeout(300);
 assert.ok(Math.abs((await anchor())-top)<1.1);
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'stable scroll, focus, ties, quick reordering and motion preference')
}
(async()=>{
 const browser=process.env.NARROW?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await retained(browser);for(const width of [320,390]){await ranking(browser,width);await movement(browser,width)}}
 finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
