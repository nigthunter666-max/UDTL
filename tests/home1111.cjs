'use strict';
// Run with WEBKIT=1 for the compact, light, reduced-motion comparison.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {createStage}=require('../tools/staging.cjs');

// Exercise the exact inline ranking code and artwork table delivered by Pages.
const html=require('node:fs').readFileSync(require.resolve('../index.html'),'utf8');
const artwork=JSON.parse(html.match(/const art1111=new Map\(Object.entries\((\{[^]*?\})\)\);/)[1]);
const categoryPicks=Function('return '+html.match(/function categoryPicks1111\([^]*?\n\}/)[0])();

function checkCategories(){
 const names=require('../supabase/functions/drink-barcode/catalogue.json').categories;
 assert.equal(names.length,37);
 assert.deepEqual(Object.keys(artwork).filter(n=>n!=='*').sort(),names.slice().sort());
 assert.equal(new Set(Object.values(artwork).map(([id])=>id)).size,38);
 const rows=['А','Б','А','В','Г'].map((cat,id)=>({d:{cat,id}}));
 const ratings=(cat,...points)=>points.map((grade,id)=>({cat,d:{id},r:{grade}}));
 const rank=own=>categoryPicks(rows,own,x=>x);
 assert.deepEqual(rank([]).map(g=>g.name),['А','Б','В','Г']);
 assert.deepEqual(rank([])[0].rows,[rows[0],rows[2]]);
 assert.ok(!rank([...ratings('А',100),...ratings('А',100),...ratings('Б',0,20)])[0].favorite);
 const groups=rank([...ratings('А',100),...ratings('Б',80,80,80),...ratings('В',80,80),
   ...ratings('Г',40,20,20,40,40,60,40),...ratings('Д',100,100,100)]);
 assert.equal(groups[0].name,'Б');
 assert.equal(groups.filter(g=>g.favorite).length,1);
 assert.equal(groups.length,4);
 assert.equal(rank([...ratings('А',60,80),...ratings('Б',100,100)])[0].name,'Б');
 assert.deepEqual(categoryPicks([],ratings('Г',100,100),x=>x),[])
}
checkCategories();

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
  async function visit(path){
   await p.goto(host+path);
   await p.locator('#launch').waitFor({state:'detached'});
   await ready('#home100');
   assert.equal(await p.getAttribute('meta[name=udtl-version]','content'),'1.10.12');
   assert.equal(await p.locator('#home-design,#home-glass,[data-finalist]').count(),0);
   assert.equal(await p.locator('nav>button').count(),4);
   assert.equal(await p.locator('nav [data-tab="0"] .h11-house .h11-drop').count(),1);
   assert.equal(await p.locator('nav [data-tab="0"] span').textContent(),'Главная');
   const spill=await p.evaluate(()=>Array.from(document.querySelectorAll('main,.h11,.h11-header,.h11-title,.h11-daily,.h11-level,.h11-ranking'))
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
  await visit('/');
  await ready('.h11-slide.is-current .pictured');
  assert.equal(await p.locator('.h11-slide').count(),4);
  assert.equal(await p.locator('.h11-kicker').filter({hasText:'любимая'}).count(),0);
  await click('#open-picks');await ready('.h11-gallery');
  assert.equal(await p.locator('[data-tile11]').count(),4);
  await click('#from-gallery');await ready('#home100');
  await visit('/?home=1');
  const xp=await p.textContent('.h11-level span:last-child');
  assert.match(xp,/XP/);
  const rail='.h11-scenes';
  const slides=p.locator('.h11-slide');
  const ids=await slides.evaluateAll(items=>items.map(x=>x.dataset.categoryId));
  assert.equal(new Set(ids).size,7);
  assert.equal(ids[0],'energy');
  const current='.h11-slide.is-current:has(.pictured)';
  await ready(current);
  assert.equal(await p.textContent(current+' .h11-kicker'),'Твоя любимая категория');
  assert.equal(await p.textContent(current+' small'),'4 напитка в подборке');
  // Hold a swipe at known fractions, then reverse it. Sample the painted
  // indicator, not elapsed time or a browser-specific scroll animation.
  const samples=await p.locator(rail).evaluate(el=>{
   const drop=el.parentNode.querySelector('.h11-drop-marker'),row=drop.parentNode;
   const step=el.scrollWidth/el.children.length;
   el.style.scrollSnapType='none';
   const result=[0,.25,.5,.75,1,.75,.25,0].map(position=>{
    el.scrollLeft=position*step;
    el.dispatchEvent(new Event('scroll'));
    const r=drop.getBoundingClientRect(),box=row.getBoundingClientRect();
    return {position,x:r.left+r.width/2-box.left,width:r.width,track:box.width}
   });
   el.style.scrollSnapType='';
   return result
  });
  const origin=samples[0],distance=samples[4].x-origin.x;
  assert.ok(distance>0);
  for(const sample of samples){
   assert.equal(sample.track,origin.track);
   if(small){
    assert.equal(sample.width,origin.width);
    assert.ok([origin.x,samples[4].x].includes(sample.x))
   }else{
    const progress=sample.position;
    assert.ok(Math.abs(sample.x-origin.x-distance*progress)<.2);
    if(progress>0&&progress<1)assert.ok(sample.width>origin.width);
    else assert.equal(sample.width,origin.width)
   }
  }
  console.log('PASS',width,'liquid marker, reversal, stable track and motion preference');
  for(let i=0;i<ids.length;i++){
   await p.locator(rail).evaluate((el,n)=>el.scrollTo({left:el.clientWidth*n,behavior:'instant'}),i);
   await ready(current+'[data-shelf="'+i+'"]');
   const card=await slides.nth(i).evaluate(el=>{
    const img=el.querySelector('img'),asset=el.querySelector('.h11-asset');
    return {image:img.naturalWidth,fit:getComputedStyle(img).objectFit,
     title:el.querySelector('strong').innerText,url:img.getAttribute('src'),
     motion:getComputedStyle(asset).transitionProperty}
   });
   assert.ok(card.image>0&&card.title);
   assert.equal(card.url,'./art/categories/'+artwork[card.title][0]+'.webp');
   assert.equal(card.fit,'contain');
   if(small)assert.ok(!card.motion.includes('transform'))
  }
  await click('#home-next');await ready(current+'[data-shelf="0"]');
  if(!small){
   // Interrupt the penultimate -> last scroll with another tap.
   await p.locator(rail).evaluate(el=>el.scrollLeft=el.scrollWidth*5/7);
   await ready(current+'[data-shelf="5"]');
   await click('#home-next');
   await p.waitForFunction(()=>{
    const el=document.querySelector('.h11-scenes');return el.scrollLeft>5.1*el.clientWidth
   });
   await click('#home-next');await ready(current+'[data-shelf="0"]');
   await p.waitForFunction(()=>{
    const drop=document.querySelector('.h11-drop-marker');
    return !drop.getAnimations().length&&document.querySelector('.h11-scenes').scrollLeft<1&&
     Math.abs(drop.getBoundingClientRect().left-drop.parentNode.getBoundingClientRect().left)<.2
   })
  }
  await p.locator(current).press('ArrowLeft');await ready(current+'[data-shelf="6"]');
  await p.locator(current).press('ArrowRight');await ready(current+'[data-shelf="0"]');
  console.log('PASS',width,'seven categories, natural proportions, wraparound, arrows, home icon');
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
  const title=await p.innerText(current+' strong');
  await click('[data-shelf="'+index+'"]');await ready('.h11-products');
  assert.equal(await p.innerText('.h11-banner h1'),title);
  const drink=await p.locator('[data-pick11] b').first().innerText();
  await click('[data-pick11]');await ready('.drink');
  assert.ok((await p.innerText('main')).includes(drink));
  await click('#to-picks');await ready('.h11-products');
  await click('#back-shelf');await ready(rail);
  assert.equal(await p.locator(rail).evaluate(el=>Math.round(el.scrollLeft/el.clientWidth)),index);
  await click('#open-picks');await ready('.h11-gallery');
  const tiles=p.locator('[data-tile11]');
  assert.equal(await tiles.count(),37);
  await tiles.evaluateAll(list=>Promise.all(list.map(async tile=>{
   const el=tile.querySelector('img');el.loading='eager';await el.decode()
  })));
  const art=await tiles.evaluateAll(list=>list.map(tile=>[tile.dataset.tile11,tile.querySelector('img').getAttribute('src')]));
  for(const [name,url] of art)assert.equal(url,'./art/categories/'+artwork[name][0]+'.webp');
  await click('[data-tile11="Саке"]');await ready('.h11-products');
  assert.equal(await p.innerText('.h11-banner h1'),'Саке');
  await click('#back-shelf');await ready('.h11-gallery');
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.tile11),'Саке');
  await click('#taste11');await click('#from-picks');await ready('.h11-gallery');
  await click('#from-gallery');await ready(rail);
  assert.equal(await p.innerText(current+' strong'),title);
  console.log('PASS',width,'all 37 illustrations, product, gallery, taste filters, return');
  await click('.h11-daily');await ready('#daily-body');await click('#daily-back');
  await click('[data-scope="1"]');await ready('[data-scope="1"][aria-pressed=true]');
  await click('[data-scope="0"]');await ready('.h11');
  await click('[data-rank-view=friends]');await ready('#activity');
  await click('[data-rank-view=categories]');await ready('.h11');
  await checkLayout();
  console.log('PASS',width,'carousel, return, recommendations, activity, personal rating, feed');
  await click('#home-profile');await ready('.p19-card .cup-badge');
  await click('nav [data-tab="0"]');await ready('#home100');
  await click('[data-route100=passport]');await ready('#book100');await click('#back100');
  await p.reload();await ready('#home100');
  assert.equal(await p.textContent('.h11-level span:last-child'),xp);
  await p.goto(host+'/?home=1&category=mocktail');
  await p.locator('#launch').waitFor({state:'detached'});
  await ready(current+'[data-category-id="mocktail"]');
  await p.evaluate(()=>{for(let i=0;i<3;i++)document.querySelector('#home-next').click()});
  await ready(current+'[data-shelf="2"]');
  await p.goto(host+'/?home=1#categories');
  await p.locator('#launch').waitFor({state:'detached'});
  await ready('.h11-gallery');
  assert.equal(await tiles.count(),37);
  await click('#from-gallery');await ready(rail);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'profile, passport, layout, deep links, rapid changes, reload, local requests');
 }finally{await browser.close()}
}
(async()=>{
 const server=await createStage();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{await run('http://127.0.0.1:'+server.address().port)}
 finally{server.close()}
})().catch(err=>{console.error(err);process.exit(1)})
