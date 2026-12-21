// Exercise the real collection layout with isolated data on both mobile engines.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {openPage,tea}=require('./ratings.cjs');

async function centered(page,selector){
 // Measure the text, not just the container. A title rule used to put the
 // letter 9px too high even though the square itself was correctly placed.
 const grades=await page.locator(selector).evaluateAll(nodes=>nodes.map(el=>{
  const box=el.getBoundingClientRect(),range=document.createRange();
  range.selectNodeContents(el);
  const text=range.getBoundingClientRect();
  const dx=(text.left+text.right-box.left-box.right)/2;
  const dy=(text.top+text.bottom-box.top-box.bottom)/2;
  return {grade:el.textContent,dx,dy,width:box.width,height:box.height}
 }));
 assert(grades.length,selector);
 for(const g of grades){
  assert.match(g.grade,/^[SABCDF]$/);
  assert(g.width>0&&g.height>0&&Math.abs(g.dx)<=1.5&&Math.abs(g.dy)<=1.5,
   selector+' '+JSON.stringify(g))
 }
}

// The grade is readable text over a separate, local illustration.
async function checkArtwork(page,selector){
 const images=await page.locator(selector).evaluateAll(async nodes=>{
  const unique=new Set(nodes.map(el=>getComputedStyle(el,'::before').backgroundImage));
  return Promise.all([...unique].map(async url=>{
   const img=new Image();
   const src=url.match(/^url\(["']?(data:image\/svg\+xml,[^"']+)["']?\)$/);
   if(!src)return false;
   img.src=src[1];
   await img.decode();
   return img.naturalWidth>0
  }))
 });
 assert.equal(images.length,6,selector);
 assert(images.every(Boolean),selector)
}

async function check(browser,width){
 const rows=[...'SABCDF'+'C'.repeat(21)].map((grade,i)=>({...tea,grade,name:'Чай «Лесные ягоды» '+i,
  image:String(i).padStart(36,'0'),at:100-i,body:i<6?'Длинный отзыв о напитке. '.repeat(5):''}));
 const {page:p,tab,errors}=await openPage(browser,width,rows);
 await p.goto('https://udtl.test/index.html');
 await p.locator('#launch').waitFor({state:'detached'});
 await tab(3);await p.waitForSelector('.p19-shot .tier');
 await centered(p,'.p19-shot .tier');
 await p.click('[data-pane=collection]');
 for(const mode of ['ratings','reviews']){
  await p.click('[data-read190='+mode+']');
  await p.waitForSelector('[data-read190='+mode+'][aria-pressed=true]');
  const grades=await p.locator('.p19-item .tier').allTextContents();
  assert.deepEqual(grades.slice(0,6),[...'SABCDF']);
  await centered(p,'.p19-item .tier');
  await checkArtwork(p,'.p19-item .tier')
 }
 await tab(1);
 await centered(p,'#tiers button:not(:first-child)');
 await p.click('#tiers [data-tier=A]');
 await p.waitForSelector('#matches .tier');
 await centered(p,'#matches .tier');
 await p.click('#tiers [data-tier=A]');
 await p.click('.collection');
 await p.waitForSelector('#tier-board .letter');
 await centered(p,'.tier-side .letter');
 await checkArtwork(p,'.tier-side .letter');
 assert.deepEqual(await p.locator('.tier-count').allTextContents(),['1','1','1','22','1','1']);
 const long=p.locator('.tier-row').filter({has:p.locator('.tier-count',{hasText:'22'})});
 for(const index of [1,19]){
  await long.locator('.tile').nth(index).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const box=await long.locator('.tier-marker').boundingBox();
  assert(box.y>=0&&box.y+box.height<=(await p.locator('nav').boundingBox()).y,'Grade and count stay on screen')
 }
 assert(await p.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'centered profile grades, tier filters and long board')
}
(async()=>{
 const small=process.env.NARROW==='1',engine=small?webkit:chromium;
 const browser=await engine.launch({executablePath:small?engine.executablePath():process.env.CHROMIUM_PATH});
 try{for(const width of small?[320]:[390,320])await check(browser,width)}
 finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
