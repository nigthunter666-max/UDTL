'use strict';
// Run with WEBKIT=1 for the compact, light, reduced-motion comparison.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {createStage}=require('../tools/staging.cjs');

async function run(host){
 const small=process.env.WEBKIT==='1',engine=small?webkit:chromium;
 const browser=await engine.launch(small?{}:{executablePath:process.env.CHROMIUM_PATH});
 try{
  const width=small?320:390;
  const p=await browser.newPage({viewport:{width,height:small?568:844},hasTouch:true,isMobile:true,
   colorScheme:small?'light':'dark',locale:'ru-RU',serviceWorkers:'block',reducedMotion:small?'reduce':'no-preference'});
  const errors=[];
  p.setDefaultTimeout(13000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])});
  await p.route('**/*',r=>{
   if(new URL(r.request().url()).origin===host)return r.continue();
   errors.push('Unexpected request outside the staging server');return r.abort()
  });
  const click=s=>p.locator(s).first().tap();
  const ready=s=>p.waitForSelector(s);
  async function visit(n){
   await p.goto(host+'/?home='+n);
   await p.locator('#launch').waitFor({state:'detached'});
   await ready('.h11-v'+n);
   assert.equal(await p.getAttribute('meta[name=udtl-version]','content'),'1.10.11');
   assert.equal(await p.inputValue('#home-design'),String(n));
   assert.equal(await p.locator('#home-glass').count(),n===3?1:0);
   assert.equal(await p.locator('nav>button').count(),4);
   assert.equal(await p.locator('nav [data-tab="0"] .h11-house .h11-drop').count(),1);
   assert.equal(await p.locator('nav [data-tab="0"] span').textContent(),'Главная');
   const spill=await p.evaluate(()=>Array.from(document.querySelectorAll('main,.h11,.h11-header,.h11-title,.h11-daily,.h11-level,.h11-ranking,.h11-podium,.h11-glass-info'))
    .filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>[x.className,x.scrollWidth,x.clientWidth]));
   assert.deepEqual(spill,[]);
   // Keep level and XP readable even when the daily fixture crosses 1,000 XP.
   const singleLine=await p.locator('.h11-level > span:not(.h11-bar)').evaluateAll(labels=>labels.every(label=>{
    const text=document.createRange();
    text.selectNodeContents(label);
    return text.getClientRects().length===1
   }));
   assert.ok(singleLine,'Level and XP should each fit on one line');
   assert.deepEqual(errors,[])
  }
  async function checkLayout(){
   const items=()=>p.locator('.sort100 [data-shift="1"]').evaluateAll(list=>list.map(b=>b.dataset.id));
   await click('#layout100');await ready('[data-do=reset]');
   const before=await items();
   await click('.sort100:first-of-type [data-shift="1"]');
   assert.notDeepEqual(await items(),before);
   await click('[data-do=reset]');
   assert.deepEqual(await items(),before);
   await click('[data-do=save]');await ready('.h11')
  }
  await visit(1);
  const xp=await p.textContent('.h11-level span:last-child');
  assert.match(xp,/XP/);
  const rail='.h11-scenes';
  const slides=p.locator('.h11-slide');
  const shapes=await slides.evaluateAll(items=>items.map(x=>x.dataset.kind));
  assert.deepEqual(shapes,['bottle','pouch','carton','dairy','can','bottle','cup']);
  const current='.h11-slide.is-current.pictured';
  await ready(current);
  const colours=new Set();
  for(let i=0;i<shapes.length;i++){
   await p.locator(rail).evaluate((el,n)=>el.scrollTo({left:el.clientWidth*n,behavior:'instant'}),i);
   await ready(current+'[data-product="'+i+'"]');
   const card=await slides.nth(i).evaluate(el=>{
    const img=el.querySelector('img'),asset=el.querySelector('.h11-asset');
    return {image:img.naturalWidth,fit:getComputedStyle(img).objectFit,
     colour:el.style.getPropertyValue('--lit'),title:el.querySelector('strong').innerText,
     motion:getComputedStyle(asset).transitionProperty}
   });
   assert.ok(card.image>0&&card.title);
   if(shapes[i]!=='can')assert.equal(card.fit,'contain');
   if(small)assert.ok(!card.motion.includes('transform'));
   colours.add(card.colour)
  }
  assert.ok(colours.size>=5);
  await click('#home-next');await ready(current+'[data-product="0"]');
  // An opaque phone photo of apple juice has a hand and a brown table at
  // the edges. Its central green label should set the hue of the shelf.
  const photo=p.locator(current+' .h11-source');
  const original=await photo.getAttribute('src');
  await photo.evaluate(el=>{el.src='./art/catalogue/4607042434877.jpg'});
  await ready(current+' .h11-photo-frame');
  const hue=await p.locator(current).evaluate(el=>parseFloat(el.style.getPropertyValue('--lit').slice(4)));
  assert.ok(hue>=60&&hue<=150,'expected a green accent, got '+hue);
  await photo.evaluate((el,src)=>{el.src=src},original);
  await ready(current+' .h11-source:not(.h11-photo-frame)');
  console.log('PASS',width,'seven covers, natural proportions, adaptive colours, wraparound, home icon');
  if(!small){
   const cdp=await p.context().newCDPSession(p);
   const {x,y,width,height}=await p.locator(rail).boundingBox();
   for(let i=0;i<10;i++){
    await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:x+width*(.85-i*.08),y:y+height*.45}]});
    await p.waitForTimeout(22)
   }
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }else await click('#home-next');
  await p.waitForFunction(()=>document.querySelector('.h11-scenes')?.scrollLeft>90);
  await p.waitForFunction(()=>{const el=document.querySelector('.h11-scenes');return el&&Math.abs(el.scrollLeft/el.clientWidth-Math.round(el.scrollLeft/el.clientWidth))<.01});
  const index=await p.locator(rail).evaluate(el=>Math.round(el.scrollLeft/el.clientWidth));
  await click('[data-product="'+index+'"]');await ready('.drink');await click('#to-picks');
  await ready(rail);
  assert.equal(await p.locator(rail).evaluate(el=>Math.round(el.scrollLeft/el.clientWidth)),index);
  await click('#open-picks');await click('#from-picks');await ready(rail);
  await click('.h11-daily');await ready('#daily-body');await click('#daily-back');
  await click('[data-scope="1"]');await ready('[data-scope="1"][aria-pressed=true]');
  await click('[data-scope="0"]');await ready('.h11');
  await click('[data-rank-view=friends]');await ready('#activity');
  await click('[data-rank-view=categories]');await ready('.h11');
  await checkLayout();
  console.log('PASS',width,'carousel, return, recommendations, activity, personal rating, feed');
  await visit(2);
  await checkLayout();
  assert.equal(await p.locator('[data-finalist]').count(),3);
  await click('[data-finalist="0"]');await ready('.drink');await click('#to-picks');
  await p.selectOption('#home-group','Вода');
  await ready('.h11-v2');assert.equal(await p.locator('[data-finalist]').count(),3);
  await click('#home-top');await ready('#drink-sort');assert.equal(await p.inputValue('#drink-category'),'Вода');
  await click('[data-rank-view=categories]');
  await ready('.h11-v2');await click('#home-profile');await ready('.p19-card .cup-badge');
  await click('nav [data-tab="0"]');await ready('.h11-v2');
  console.log('PASS',width,'podium, category, full ranking, profile cup');
  await visit(3);
  const level=await p.getAttribute('.h11','data-cup-finish');
  assert.equal(await p.textContent('.h11-level span:last-child'),xp);
  await click('#home-glass');await ready('.cup-dialog[open] .cup-art');
  assert.equal(await p.getAttribute('.cup-dialog .cup-art','data-level'),level);
  await click('.cup-dialog .dismiss');await p.locator('.cup-dialog').waitFor({state:'detached'});
  await click('[data-route100=passport]');await ready('#book100');await click('#back100');
  await checkLayout();
  for(const n of [1,3,2,1]){
   await p.selectOption('#home-design',String(n));
   await ready('.h11-v'+n);
   assert.equal(new URL(p.url()).searchParams.get('home'),String(n));
   assert.equal(await p.locator('#home-glass').count(),n===3?1:0);
   assert.equal(await p.textContent('.h11-level span:last-child'),xp)
  }
  await p.reload();await ready('.h11-v1');
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'cup, passport, layout, rapid changes, reload, local requests');
 }finally{await browser.close()}
}
(async()=>{
 const server=await createStage();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{await run('http://127.0.0.1:'+server.address().port)}
 finally{server.close()}
})().catch(err=>{console.error(err);process.exit(1)})
