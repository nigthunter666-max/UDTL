// These use the application with intercepted reads and writes only.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {openPage,xpTea:tea,other}=require('./ratings.cjs');

async function promotion(browser){
 const {page,tab,errors}=await openPage(browser,390,[other]);
 page.setDefaultTimeout(23000);
 await page.route('**/workshop/groove.mp3',r=>r.fulfill({path:path.join(__dirname,'..','workshop/groove.mp3')}));
 await tab(3);
 assert.equal(await page.getAttribute('.level-cup','data-level'),'1');
 assert.equal(await page.locator('#achievements canvas').count(),0);
 await page.click('#achievements .cup-badge');
 assert.equal(await page.textContent('#cup-name'),'Еле живой');
 assert.match(await page.textContent('.cup-change'),/Ну куда это годится\?/);
 assert(await page.isDisabled('.cup-view button:last-child'));
 assert.equal(await page.locator('.cup-auto').count(),0);
 const firstIcon=await page.getAttribute('#achievements .level-cup img','src');
 const history=()=>page.evaluate(()=>localStorage.getItem('udtl-cup-view-v2:account-1:2'));
 // Viewing a cup before the reset must not skip the new reward.
 await page.evaluate(()=>localStorage.setItem('udtl-cup-view-v1:account-1:2','seen'));
 const view=page.locator('.cup-art>canvas');
 await page.waitForSelector('.cup-art[data-playback="still"]');
 const before=await view.screenshot();
 const bounds=await view.boundingBox();
 const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+72,y,{steps:4});await page.mouse.up();
 const rotated=await view.screenshot();
 assert(!before.equals(rotated));
 await page.emulateMedia({colorScheme:'light'});
 assert(!rotated.equals(await view.screenshot()));
 await page.click('.dismiss');await page.locator('.cup-dialog').waitFor({state:'detached'});
 await tab(0);await page.click('[data-cat]');await page.locator('article:has-text("Зелёный чай") .tile').click();
 await require('./scan.cjs').edit(page);await page.click('[data-grade=C]');await page.click('#send');
 await page.waitForSelector('#xp-notice.promoted');
 assert.equal(await page.textContent('.watch-label'),'Смотреть анимацию');
 assert.equal(await page.locator('#xp-notice canvas,.cup-dialog').count(),0);
 assert.equal(await page.getAttribute('#xp-notice img','src'),firstIcon);
 assert.equal(await history(),'new');
 await page.click('.cup-watch');
 assert.equal(await page.textContent('#cup-name'),'Заплатки');
 assert(await page.isDisabled('.cup-view button:last-child'));
 await page.waitForSelector('.cup-art[data-playback="playing"]>canvas');
 await page.keyboard.press('Escape');
 await page.locator('.cup-dialog').waitFor({state:'detached'});
 assert.equal(await history(),'new');
 await tab(3);
 assert.equal(await page.locator('#achievements canvas,.cup-dialog').count(),0);
 assert.equal(await page.getAttribute('#achievements .awaiting img','src'),firstIcon);
 await page.click('#achievements .cup-badge');
 await page.waitForSelector('.cup-art[data-playback="playing"]');
 assert.equal(await history(),'new');
 await page.waitForSelector('.cup-art[data-playback="still"]');
 // Even while inspecting the finished model the profile still shows the old rim.
 await page.waitForTimeout(720);
 assert.equal(await page.locator('.cup-art canvas').count(),1);
 assert.equal(await page.locator('.upgrading,.cup-return').count(),0);
 assert.equal(await history(),'badge');
 assert.equal(await page.getAttribute('#achievements .awaiting img','src'),firstIcon);
 // Hold image decoding past the animation. Even on this slow path the old
 // level must never reappear between the last pose and the static image.
 await page.evaluate(()=>{
  const img=document.querySelector('#achievements .awaiting img');
  const decode=img.decode.bind(img);
  const gate=new Promise(resolve=>window.releaseCupImage=resolve);
  img.decode=()=>Promise.all([decode(),gate])
 });
 await page.click('.dismiss');
 await page.locator('.cup-dialog').waitFor({state:'detached'});
 const badge=page.locator('#achievements .upgrading canvas[data-upgrade="2"]');
 await badge.waitFor();
 const first=await badge.evaluate(el=>el.toDataURL());
 await page.waitForTimeout(700);
 assert.notEqual(await badge.evaluate(el=>el.toDataURL()),first);
 await page.waitForFunction(()=>{
  const icon=document.querySelector('#achievements .upgrading');
  if(!icon)return false;
  const canvas=icon.querySelector('canvas'),img=icon.querySelector('img');
  return canvas.style.transform==='none'&&img.currentSrc===canvas.toDataURL()
 });
 await page.evaluate(()=>window.releaseCupImage());
 await badge.waitFor({state:'detached'});
 assert(await page.locator('#achievements .level-cup img').evaluate(img=>img.complete&&img.currentSrc===cupBadges.image(2)));
 assert.equal(await history(),'seen');
 assert.notEqual(await page.getAttribute('#achievements .level-cup img','src'),firstIcon);
 assert.equal(await page.locator('#achievements .awaiting').count(),0);
 const replayEffects=()=>page.locator('.upgrading,[data-upgrade],.cup-return,#xp-notice').count();
 await page.click('#achievements .cup-badge');
 assert.equal(await page.getAttribute('.cup-art','data-playback'),'still');
 await page.click('.cup-replay');
 assert.equal(await page.getAttribute('.cup-art','data-playback'),'playing');
 await page.waitForSelector('.cup-art[data-playback="still"]');
 await page.click('.dismiss');
 await page.locator('.cup-dialog').waitFor({state:'detached'});
 assert.equal(await replayEffects(),0);
 assert.equal(await history(),'seen');
 await page.click('#achievements .cup-badge');
 await page.click('.cup-auto');
 await page.waitForFunction(()=>document.querySelector('.cup-auto').getAttribute('aria-pressed')==='false');
 assert.equal(await page.textContent('#cup-name'),'Заплатки');
 await page.click('.cup-view button:first-child');
 assert.equal(await page.textContent('#cup-name'),'Еле живой');
 await page.click('.cup-audio');
 assert.equal(await page.getAttribute('.cup-audio','aria-pressed'),'false');
 await page.keyboard.press('Escape');
 await page.locator('.cup-dialog').waitFor({state:'detached'});
 assert.equal(await replayEffects(),0);
 await tab(3);
 assert.equal(await page.locator('#achievements canvas').count(),0);
 assert.equal(await page.getAttribute('#achievements .level-cup','data-level'),'2');
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.locator('#achievements canvas').waitFor({state:'detached'});
 await page.click('.level-link');await page.click('#levels-open');
 assert.equal(await page.locator('.cup-grid .locked').count(),13);
 assert.equal(await page.locator('.cup-grid img').count(),2);
 assert.equal(await page.locator('.cup-tile.locked [data-level]').count(),0);
 assert(!(await page.innerHTML('#cup-shelf')).includes('Снова целый'));
 assert.deepEqual(errors,[]);await page.close();
 console.log('PASS profile, 3D rotation, theme, badge morph, notification, earned playback and motion preference')
}

async function firstView(browser){
 const {page,tab,errors}=await openPage(browser,390,[tea,{...tea,name:'Ассам'}]);
 page.setDefaultTimeout(23000);
 const openGallery=async()=>{
  await page.waitForSelector('[data-overview]');
  await page.locator('#launch').waitFor({state:'detached'});
  await tab(3);await page.click('.level-link');await page.click('#levels-open');
  await page.click('[data-cup="2"]')
 };
 const playback=()=>page.getAttribute('.cup-art','data-playback');
 const key='udtl-cup-view-v2:account-1:2';
 await page.evaluate(k=>localStorage.setItem(k,'new'),key);
 await page.reload();await openGallery();
 assert.equal(await playback(),'playing');
 await page.waitForSelector('.cup-art[data-playback="still"]');
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),'badge');
 assert.equal(await page.locator('.upgrading').count(),0);
 await page.reload();await openGallery();
 assert.equal(await page.locator('.cup-dialog').count(),0);
 const badge=page.locator('.cup-grid [data-cup="2"] canvas[data-upgrade="2"]');
 await badge.waitFor();
 await badge.waitFor({state:'detached'});
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),'seen');
 await page.reload();await openGallery();
 assert.equal(await playback(),'still');
 await page.addInitScript(()=>window.mockAccount='account-2');
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.reload();await openGallery();
 assert.equal(await playback(),'still');
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.reload();await openGallery();
 assert.equal(await playback(),'playing');
 assert.deepEqual(errors,[]);await page.close();
 console.log('PASS first viewing survives reload, is per account and respects reduced motion')
}

async function models(browser){
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
 for(const name of ['cup-levels.js','workshop/badges.js','workshop/three.min.js','workshop/studio.js']){
  await page.addScriptTag({path:path.join(__dirname,'..',name)})
 }
 assert.equal(await page.evaluate(()=>cupLevels.max),15);
 assert.deepEqual(await page.evaluate(()=>Array.from({length:cupLevels.max},(_,i)=>cupLevels.info(i+1).step[0])),
  ['Еле живой','Заплатки','Снова целый','Крышка','Изогнутая трубочка','Знак UDTL',
   'Фирменный синий','Больше объёма','Радужный хром','Гранёное стекло',
   'Бирюзовое стекло','Синее стекло','Морская глубина','Обсидиан','Хроматический блеск']);
  const seams=await page.evaluate(()=>{
   const image=document.createElement('canvas'),s=cupStudio.create(image,142);
   const preview=document.createElement('canvas');
   preview.width=preview.height=96;
   const ctx=preview.getContext('2d',{willReadFrequently:true});
   const sample=(t,angle=0)=>{
    s.render(t,angle);ctx.clearRect(0,0,96,96);ctx.drawImage(image,0,0,96,96);
    return ctx.getImageData(0,0,96,96).data
   };
   const errors=[];
   const delta=(a,b)=>a.reduce((acc,v,i)=>acc+Math.abs(v-b[i]),0)/a.length;
   s.set(1);
   const first=sample(1);
   let end=first;
   for(let level=2;level<=cupLevels.max;level++){
    s.set(level);
    const start=sample(0),to=sample(1);
    if(delta(end,start)>.25||delta(start,to)<.1)errors.push(level);
    // Check where the finish changes in the fixed frontal view. Compare
    // horizontal strips away from the contact edges of the individual parts.
    if(level===14||level===15){
     const change=(y,h)=>{
      const range=p=>p.subarray(96*4*y,96*4*(y+h));
      return delta(range(start),range(to))
     };
     const straw=change(16,10),lid=change(32,5),emblem=change(54,9);
     const letters=change(66,4),plate=change(86,5);
     if(emblem>.25)errors.push('etched cup '+level);
     if(level===14&&(straw>.25||lid<1||letters>.25||plate<1))errors.push('obsidian lid and coaster');
     if(level===15&&(straw<.1||lid>.25||letters<.1||plate>.25))errors.push('iridescent straw and letters')
    }
    end=to
   }
   if(delta(end,sample(1,.51))<1)errors.push('glass rotation');
   for(let level=15;level>=11;level--){
    s.set(level);
    const start=sample(0);
    if(delta(start,sample(.5))<.1)errors.push('motion '+level);
    s.set(level-1);
    if(delta(start,sample(1))>.25)errors.push('reverse '+level)
   }
   s.set(2);if(delta(first,sample(0))>.25)errors.push('reverse');
   s.destroy();
   return errors
  });
  assert.deepEqual(seams,[]);
 const shapes=await page.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
  const poses=new Set();
  for(let i=1;i<=cupLevels.max;i+=.5){
   cupBadges.draw(canvas,i);poses.add(canvas.toDataURL())
  }
  return poses.size
 });
 assert.equal(shapes,29);
 const tests=await page.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=120;
  const draw=(n,t)=>{cupBadges.paint(canvas,n,t);return canvas.toDataURL()};
  const errors=[],frames=new Set(),rims=new Set();
  for(let n=1;n<=cupLevels.max;n++){
   const start=draw(n,0),end=draw(n,1);
   const full=document.createElement('canvas');full.width=full.height=cupBadges.size;
   cupBadges.paint(full,n,1);
   if(full.toDataURL()!==cupBadges.image(n))errors.push('last frame '+n);
   // The moving reveal must cover the whole old rim before the last frame.
   const pixels=()=>full.getContext('2d').getImageData(0,0,full.width,full.height).data;
   const still=pixels();
   cupBadges.paint(full,n,.99999);
   const delta=pixels().reduce((sum,value,i)=>sum+Math.abs(value-still[i]),0);
   if(delta/still.length>.01)errors.push('unfinished rim '+n);
   if(n>1&&start!==draw(n-1,1))errors.push(n);
   if(draw(n,.42)===start||draw(n,.58)===end)errors.push('motion '+n);
   frames.add(draw(n,.5));draw(n,1);
   const c=canvas.getContext('2d');c.clearRect(14,14,92,92);rims.add(canvas.toDataURL());
  }
  return {errors,frames:frames.size,rims:rims.size}
 });
 assert.deepEqual(tests,{errors:[],frames:15,rims:15});
 assert.deepEqual(errors,[]);await page.close();
 console.log('PASS 15 models, 14 matching transitions and 15 individual badge motions with matching frames')
}

async function lockedRoute(browser){
 const {page,errors}=await openPage(browser,320,[other]);
 await page.route('**/evolution-preview.html*',r=>r.fulfill({path:path.join(__dirname,'..','evolution-preview.html')}));
 await page.route('**/workshop/studio.js*',r=>r.fulfill({contentType:'text/javascript',body:'const cupStudio={attach(){throw Error()}};'}));
 await page.goto('https://udtl.test/evolution-preview.html?level=10');
 await page.waitForSelector('#cup-shelf');
 assert.equal(await page.locator('.cup-grid [data-cup]').count(),1);
 assert.equal(await page.locator('.cup-grid .locked').count(),14);
 await page.click('[data-cup="1"]');
 assert.equal(await page.locator('.cup-art img').count(),1);
 assert.equal(await page.locator('.cup-controls').count(),0);
 assert(await page.isDisabled('.cup-view button:last-child'));
 assert.deepEqual(errors,[]);await page.close();
 console.log('PASS old deep link cannot reveal locked content and no-WebGL fallback is 2D')
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await promotion(browser);await firstView(browser);await models(browser);await lockedRoute(browser)}
 finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
