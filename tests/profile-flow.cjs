// Real staging gallery, real CSS. Sample the live animations without relying on wall-clock frames.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const {createStage}=require('../tools/staging.cjs');
require('../experience.js');

(async()=>{
 const small=process.env.NARROW==='1',stage=await createStage();
 stage.listen(0,'127.0.0.1');await once(stage,'listening');
 const host='http://127.0.0.1:'+stage.address().port;
 const browser=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const width=small?320:393,height=small?605:852;
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale:'ru-RU',serviceWorkers:'block',
   colorScheme:'dark',reducedMotion:'no-preference'});
  const faults=[];
  p.setDefaultTimeout(10000);
  p.on('pageerror',err=>faults.push(err.message));
  await p.route(/^https?:/,route=>{
   if(new URL(route.request().url()).origin!==host){faults.push('external request');return route.abort()}
   return route.continue()
  });
  const clean=()=>p.waitForFunction(()=>!document.querySelector('.flow190'));
  const scrub=ms=>p.evaluate(async ms=>{
   seek(ms);
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  },ms);
  const check=async n=>{
   assert.equal(await p.getAttribute('#shell','data-cup-finish'),String(n));
   assert.equal(await p.innerText('nav [aria-pressed=true]'),String(n));
   assert.equal(await p.innerText('.row small'),'Уровень '+n);
   assert(await p.evaluate(n=>document.getElementById('badge').src===cupBadges.image(n),n));
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
  };
  const capture=async name=>{
   if(process.env.CAPTURE)await p.screenshot({path:path.join(process.env.CAPTURE,'switch-'+width+'-'+name+'.png')})
  };
  await p.goto(host+'/_profile/levels.html?level=1');
  await p.waitForSelector('nav button:nth-child(20)');
  await check(1);
  assert.equal(await p.locator('.flow190').count(),0);
  await p.evaluate(()=>{
   window.switchTo=n=>document.querySelector('nav button:nth-child('+n+')').dispatchEvent(new MouseEvent('click',{detail:1}));
   window.seek=ms=>document.querySelectorAll('.flow190').forEach(el=>{
    for(const a of el.getAnimations({subtree:true})){a.pause();a.currentTime=ms}
   });
  });
  await capture('before');
  const data=await p.evaluate(()=>{
   switchTo(13);seek(0);
   return [...document.querySelectorAll('.flow190')].map(el=>[el.classList[1],
    el.inert&&el.getAttribute('aria-hidden')==='true'&&getComputedStyle(el).pointerEvents==='none',
    el.getAnimations()[0].effect.getTiming().duration])
  });
  assert.deepEqual(data.sort(),['flow-cup','flow-rim','flow-sky'].map(k=>[k,true,1960]));
  await check(13);await capture('start');
  assert.equal(await p.locator('#badge.in-flight190').count(),1);
  const center=()=>p.locator('canvas.flow-cup').evaluate(c=>{
   const ctx=c.getContext('2d');
   return Array.from(ctx.getImageData(c.width/2-9,c.height*.35-9,18,18).data)
  });
  assert((await center()).every(n=>!n));
  await scrub(840);await capture('middle');
  const midway=await center();
  assert(midway.some(n=>n>0));
  assert(await p.locator('.flow190').evaluateAll(nodes=>nodes.every(el=>{
   const style=getComputedStyle(el);
   return +style.opacity>0&&(el.matches('canvas')||+style.opacity<1)&&!el.querySelector('input,button,[id]')
  })));
  // When interrupted the current illustration carries over, including its material.
  await p.evaluate(()=>{switchTo(17);seek(0)});
  await scrub(0);
  assert.equal(await p.locator('canvas.flow-cup').count(),1);
  assert.deepEqual(await center(),midway);
  await scrub(1300);
  assert.notDeepEqual(await center(),midway);
  const burst=await p.evaluate(()=>{
   for(const a of document.getAnimations())if(a.playState==='paused')a.play();
   return [20,11,15,2,4,10,7,9,13,1,16,19,17].map(n=>{
    switchTo(n);
    return [document.querySelectorAll('.flow190').length,document.querySelectorAll('canvas.flow-cup').length]
   })
  });
  assert(burst.every(([layers,canvases])=>layers<=5&&canvases===1));
  await check(17);
  await clean();await capture('end');
  assert.equal(await p.locator('#badge').evaluate(el=>getComputedStyle(el).opacity),'1');
  await p.click('nav button:nth-child(17)');
  assert.equal(await p.locator('.flow190').count(),0);
  await p.keyboard.press('ArrowLeft');await check(16);
  assert.equal(await p.locator('.flow190').count(),0);
  await p.evaluate(()=>{switchTo(1);seek(90)});
  await p.emulateMedia({reducedMotion:'reduce'});await clean();
  assert.equal(await p.locator('.in-flight190').count(),0);
  await p.click('nav button:nth-child(13)');await check(13);
  assert.equal(await p.locator('.flow190').count(),0);
  await capture('reduced');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.click('#next');await check(14);await clean();
  // A refresh while viewing a friend must transition to the newly confirmed
  // level, without adding photo XP a second time.
  let friendXP=0;
  await p.route(host+'/_stage/fn',async route=>{
   const {name,args}=route.request().postDataJSON();
   if(name!=='community'||args.op!=='levels')return route.continue();
   return route.fulfill({json:{data:{levels:args.targets.map(id=>({id,xp:friendXP,promotions:[]}))}}})
  });
  await p.goto(host+'/?demo=cup&as=participant#profile');
  await p.locator('#launch').waitFor({state:'detached'});
  const mine=Number(await p.getAttribute('.p19-card button.cup-badge','data-inspect'));
  assert(mine>1&&mine<19);
  await p.locator('#friends-area [data-friend]').first().click();
  await p.waitForSelector('#peer .title-founder');
  const badge=p.locator('#peer .p19-card button.cup-badge');
  const before=await badge.getAttribute('data-inspect');
  await badge.focus();
  await p.evaluate(()=>{
   window.parts=new Set();
   const watcher=new MutationObserver(records=>{
    for(const record of records)for(const el of record.addedNodes)
     if(el.classList?.contains('flow190'))parts.add(el.classList[1])
   });
   watcher.observe(document.querySelector('#shell'),{childList:true,subtree:true})
  });
  friendXP=udtlXP.levelStart(mine);
  await p.locator('#peer').evaluate(peer=>peer.refreshLevel());
  await p.waitForFunction(old=>{
   const level=document.querySelector('#peer .p19-card button.cup-badge')?.dataset.inspect;
   return level&&level!==old
  },before);
  const after=await badge.getAttribute('data-inspect');
  assert.equal(+before,1);assert.equal(+after,mine);
  assert.equal(await p.getAttribute('#p19-wall','data-cup-finish'),after);
  assert.equal(await p.getAttribute('#peer .p19-card','data-cup-finish'),after);
  assert(await badge.evaluate(node=>document.activeElement===node&&node.getAttribute('aria-label').includes(node.dataset.inspect)));
  assert.deepEqual(await p.evaluate(()=>[...parts].sort()),['flow-cup','flow-rim','flow-sky']);
  await clean();
  await capture('friend');
  const inspect=async level=>{
   const views=()=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.includes('cup-view'))));
   const previous=await views();
   await badge.click();await p.waitForSelector('.cup-dialog.p19-guest .cup-art[data-level="'+level+'"]');
   assert.equal(await p.locator('.cup-dialog .cup-view button,.cup-dialog .cup-controls').count(),0);
   await p.click('.cup-dialog .dismiss');await p.locator('.cup-dialog').waitFor({state:'detached'});
   assert.deepEqual(await views(),previous)
  };
  await inspect(mine);
  // A promotion beyond the viewer's level must not reveal the next artwork,
  // even for a frame. Subsequent refreshes must update a sealed badge too.
  for(const level of [19,20]){
   friendXP=udtlXP.levelStart(level);
   await p.locator('#peer').evaluate(peer=>{parts.clear();return peer.refreshLevel()});
   await p.waitForSelector('#peer .cup-badge.sealed[data-cup-level="'+level+'"] .cup-silhouette');
   assert.equal(await p.locator('#peer :is(.cup-chip,[data-inspect],.level-material,.level-cup)').count(),0);
   assert.equal(await p.getAttribute('#p19-wall','data-cup-finish'),String(level));
   assert.equal(await p.getAttribute('#peer .p19-card','data-cup-finish'),String(level));
   await clean();
   assert.equal(await p.evaluate(()=>parts.has('flow-cup')),false)
  }
  friendXP=0;
  await p.locator('#peer').evaluate(peer=>peer.refreshLevel());
  await clean();await inspect(1);
  assert.deepEqual(faults,[]);
  console.log('PASS profile transitions '+width+' synchronized layers, interruption, tap, keyboard, reduced motion and cleanup')
 }finally{await browser.close();stage.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
