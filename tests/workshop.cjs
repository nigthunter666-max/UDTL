// These use the application with intercepted reads and writes only.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {openPage,xpTea:tea,other}=require('./ratings.cjs');

// Level 2 advances by at most 90 ms per rendered frame to keep the patch
// sounds in sync. Software WebGL may need longer to draw all 32 frames.
const waitForPatches=page=>page.waitForSelector('.cup-art[data-level="2"][data-playback="still"]',{timeout:60000});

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
 await waitForPatches(page);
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
 // Check the actual decoded badge and the last animation pose. Separate
 // canvases in WebKit can encode slightly different PNGs at antialiased
 // edges, even when getImageData on both poses is identical.
 await page.waitForFunction(()=>{
  const icon=document.querySelector('#achievements .upgrading');
  if(!icon)return false;
  const canvas=icon.querySelector('canvas'),img=icon.querySelector('img');
  return canvas.style.transform==='none'&&img.complete&&img.naturalWidth===cupBadges.size&&img.currentSrc===cupBadges.image(2)
 });
 assert.deepEqual(await badge.evaluate(canvas=>{
  const reference=document.createElement('canvas'),size=cupBadges.size;
  reference.width=reference.height=size;
  cupBadges.paint(reference,2,1);
  const pixels=el=>el.getContext('2d').getImageData(0,0,size,size).data;
  const final=pixels(canvas),expected=pixels(reference);
  const exact=final.every((v,i)=>v===expected[i]);
  // Check decoded pixels against the pose as well. Premultiplication
  // rounds RGB at translucent edges, so compare on an opaque background.
  const ctx=reference.getContext('2d');
  const opaque=image=>{
   ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);ctx.drawImage(image,0,0);
   return pixels(reference)
  };
  const display=opaque(canvas),still=opaque(canvas.parentNode.querySelector('img'));
  const mean=display.reduce((sum,v,i)=>sum+Math.abs(v-still[i]),0)/display.length;
  return {exact,matched:mean<.01}
 }),{exact:true,matched:true});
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
 await waitForPatches(page);
 await page.click('.dismiss');
 await page.locator('.cup-dialog').waitFor({state:'detached'});
 assert.equal(await replayEffects(),0);
 assert.equal(await history(),'seen');
 await page.click('#achievements .cup-badge');
 await page.click('.cup-auto');
 await waitForPatches(page);
 assert.equal(await page.getAttribute('.cup-auto','aria-pressed'),'false');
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
 assert.equal(await page.locator('.cup-grid .locked').count(),18);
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
 const playback=async()=>{
  await page.waitForSelector('.cup-art[data-playback]');
  return page.getAttribute('.cup-art','data-playback')
 };
 const key='udtl-cup-view-v2:account-1:2';
 await page.evaluate(k=>localStorage.setItem(k,'new'),key);
 await page.reload();await openGallery();
 assert.equal(await playback(),'playing');
 await waitForPatches(page);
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

// The prepared-scene boundary lets us observe every requested buffer size
// without timing shader compilation. Real WebGL and reversal run separately.
async function density(browser){
 for(const dpr of [1,2,3]){
  const page=await browser.newPage({deviceScaleFactor:dpr});
  try{
   await page.addScriptTag({path:path.join(__dirname,'..','workshop/studio.js')});
   for(const limited of [false,true]){
    const result=await page.evaluate(limited=>{
     Object.defineProperty(navigator,'hardwareConcurrency',{value:limited?2:8,configurable:true});
     Object.defineProperty(navigator,'deviceMemory',{value:limited?2:8,configurable:true});
     let now=0,id=0,size,last,liquid;
     const frames=new Map();
     window.requestAnimationFrame=f=>{frames.set(++id,f);return id};
     window.cancelAnimationFrame=i=>frames.delete(i);
     Object.defineProperty(performance,'now',{value:()=>now,configurable:true});
     function tick(ms){
      now+=ms;
      const queue=[...frames.values()];frames.clear();
      for(const f of queue)f(now)
     }
     const canvas=document.body.appendChild(document.createElement('canvas'));
     canvas.style.width='326px';
     const scene={fit(n){size=n},set(){},render(t,a,quick,fill){last=quick||size;liquid=fill},lost:()=>false};
     const pool={take:()=>({scene,canvas,ratio:1,pressed:true}),put(){}};
     const player=cupStudio.attach(canvas,{pool,quiet:true});
     player.preview(.2);player.play(14,false);
     const cold=last;player.play(14,false);
     const rest=last;
     player.preview(.8);tick(16);
     const start=last;
     tick(120);tick(45);const two=last;
     tick(45);const three=last;
     tick(700);const poured=last;
     player.play(13,true,true);
     // First pose, animation start, then the first moving sample.
     tick(16);tick(16);tick(16);const transition=last;
     for(let i=0;i<47;i++)tick(16);
     const beforeRecovery=last;tick(16);const recovered=last;
     player.play(14,false);
     const resize=width=>{
      canvas.style.width=width+'px';
      window.dispatchEvent(new Event('resize'));return last
     };
     const widths=[320,390,900,326].map(resize);
     player.destroy();
     const detached=resize(1024);
     const meter=cupStudio.attach(canvas,{pool,quiet:true,progress:{level:11,start:1080,next:1280,xp:1100}});
     meter.play(11,false);const current=liquid;
     meter.play(10,false);const previous=liquid;
     meter.destroy();
     canvas.remove();
     return {current,previous,dpr:devicePixelRatio,cold,rest,start,two,three,poured,transition,beforeRecovery,recovered,widths,detached}
    },limited);
    const {cold,rest,start,two,three,poured,transition,beforeRecovery,recovered,widths,detached}=result;
    console.log('Cup DPR',dpr,limited?'limited':'normal',JSON.stringify(result));
    assert.equal(result.dpr,dpr);
    assert(Math.abs(result.current-.1)<1e-6);
    assert.equal(result.previous,1);
    const native=326*dpr;
    assert(cold>=native&&cold<=rest);
    assert(rest>=640&&rest<=(limited?1080:1440));
    assert.equal(two,start);
    assert(three>=native);
    if(rest>native)assert(three<start);else assert.equal(three,start);
    assert.equal(poured,rest);
    assert.equal(transition,three);
    assert.equal(beforeRecovery,three);
    assert.equal(recovered,start);
    assert(widths[0]<=widths[1]&&widths[1]<=widths[2]&&widths[2]<=(limited?1080:1440));
    assert.equal(widths[3],rest);
    assert.equal(detached,rest);
    if(dpr===3)assert([cold,start,three,transition,recovered,rest].every(n=>n===978)&&widths[0]<widths[1])
   }
  }finally{await page.close()}
 }
 console.log('PASS cup resolution, fill, hysteresis, resize and teardown')
}

async function models(browser){
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
 for(const name of ['cup-levels.js','workshop/badges.js','workshop/three.min.js','workshop/studio.js']){
  await page.addScriptTag({path:path.join(__dirname,'..',name)})
 }
 assert.equal(await page.evaluate(()=>THREE.REVISION),'186');
 assert.equal(await page.evaluate(()=>cupLevels.max),20);
 assert.deepEqual(await page.evaluate(()=>Array.from({length:cupLevels.max},(_,i)=>cupLevels.info(i+1).step[0])),
  ['Еле живой','Заплатки','Снова целый','Крышка','Изогнутая трубочка','Знак UDTL',
   'Фирменный синий','Больше объёма','Радужный хром','Гранёное стекло',
   'Стеклянная трубочка','Гранёный хайбол','Гравировка','Аметист','Графит','Серебряное сияние','Рубиновое пламя','Платиновая филигрань','Сапфировый витраж','Корона UDTL']);
 // Render the actual Web Audio graphs, including the mirrored timings and
 // short badge scores. No autoplay permission or speaker is required.
 const sound=await page.evaluate(async()=>{
  const results=[];
  for(let n=1;n<=cupLevels.max;n++){
   for(const mode of ['model','reverse','badge']){
    const badge=mode==='badge'?cupBadges.duration(n):0;
    const duration=badge||cupStudio.seconds(n);
    const rate=22050;
    const ctx=new OfflineAudioContext(1,Math.ceil(duration*rate),rate);
    const noise=ctx.createBuffer(1,rate*2,rate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.sin(i*i)*.8;
    cupStudio.score(ctx,noise,n,mode==='reverse',badge);
    const wave=(await ctx.startRendering()).getChannelData(0);
    let peak=0;
    for(const v of wave)peak=Math.max(peak,Math.abs(v));
    if(!(peak>.005&&peak<1))results.push([n,mode,peak])
   }
  }
  return results
 });
 assert.deepEqual(sound,[]);
 console.log('PASS model, reverse and badge audio across all levels');
 const seams=await page.evaluate(()=>{
   const image=document.createElement('canvas'),s=cupStudio.create(image,142);
   const preview=document.createElement('canvas');
   preview.width=preview.height=96;
   const ctx=preview.getContext('2d',{willReadFrequently:true});
   const sample=(t,angle=0,fill=-1)=>{
    s.render(t,angle,false,fill);ctx.clearRect(0,0,96,96);ctx.drawImage(image,0,0,96,96);
    return ctx.getImageData(0,0,96,96).data
   };
   const errors=[];
   const delta=(a,b)=>a.reduce((acc,v,i)=>acc+Math.abs(v-b[i]),0)/a.length;
   s.set(1);
   // Observe the actual submitted meshes without adding a test API to the player.
   const before=THREE.Scene.prototype.onBeforeRender;
   let scene,wall,sheet,pool,jet,first;
   THREE.Scene.prototype.onBeforeRender=function(...args){scene=this;before.apply(this,args)};
   try{first=sample(1)}finally{THREE.Scene.prototype.onBeforeRender=before}
   scene.traverse(node=>{
    const d=node.material?.defines;
    if(d?.PAPER){wall=node.material.uniforms;sheet=node.geometry.attributes.position.array}
    if(d?.JET)jet=node;
    if(d?.SPILL)pool=node.parent
   });
   function paper(x,fill=1,pour=0){
    const level=Math.ceil(x);
    s.set(level);s.render(x-level+1,.58,false,fill,0,0,0,false,pour);
    return wall.drink.value.x
   }
   // A patch braces its own side at contact. The crease on the far side
   // must remain visible until the second patch, also when seeking back.
   const shape=x=>{paper(x);return sheet.slice()};
   const closed=shape(2),between=shape(1.56),reverse=shape(1.72);
   function gap(a,side){
    let distance=0;
    for(let k=0;k<closed.length;k+=3)if(side*closed[k]>.38)
     distance=Math.max(distance,Math.abs(a[k+1]-closed[k+1]));
    return distance
   }
   if(gap(between,-1)>.001||gap(between,1)<.08||gap(reverse,1)<.08)errors.push('creased side');
   if(gap(shape(1.49),-1)<.005||gap(shape(1.884),1)>.001)errors.push('patch contact');
   if(delta(shape(1.56),between)>1e-6)errors.push('repair seek');
   paper(3);paper(2.5);
   if(!wall.fluidWave.value.y||!wall.drink.value.y||jet.visible||pool.visible)errors.push('paper recoil');
   let remaining=paper(2),radius=0;
   if(remaining!==1||wall.fluidWave.value.y||pool.visible)errors.push('sealed cup');
   paper(1.8);
   if(!jet.visible||pool.visible)errors.push('spill before impact');
   let middle;
   for(const x of [1.7,1.6,1.5,1.4,1.3,1.2]){
    const next=paper(x),v=jet.geometry.attributes.position;
    if(!jet.visible||!pool.visible||!(v.getY(0)<.02&&v.getY(v.count-1)>.4))errors.push('broken jet '+x);
    if(!(next<remaining&&pool.scale.x>radius))errors.push('spill volume '+x);
    if(x===1.5)middle=next;
    remaining=next;radius=pool.scale.x
   }
   if(!(paper(1)>0)||jet.visible||!pool.visible)errors.push('residual liquid');
   const wet=pool.scale.x;
   // During repair the stream must still connect the uncovered tear to
   // the table. The puddle cannot recede until contact with the patch.
   for(const x of [1.2,1.4,1.5,1.7,1.84]){
    const next=paper(x),v=jet.geometry.attributes.position;
    if(!jet.visible||!pool.visible||!(v.getY(0)<.02&&v.getY(v.count-1)>.4))errors.push('repair leak '+x);
    if(pool.scale.x<wet||x===1.5&&next!==middle)errors.push('repair drew liquid upwards '+x)
   }
   paper(1.5);
   if(Math.abs(paper(1.505)-middle)>.02||!jet.visible||pool.scale.x<wet)errors.push('interrupted spill');
   paper(1.65);
   if(!jet.visible)errors.push('interrupted repair lost stream');
   let tailHeight=Infinity;
   for(const x of [1.85,1.875]){
    paper(x);
    const v=jet.geometry.attributes.position,top=v.getY(v.count-1);
    if(!jet.visible||!pool.visible||top>=tailHeight||top>.39||v.getY(0)>.02)errors.push('detached tail '+x);
    tailHeight=top
   }
   paper(1.91);
   if(jet.visible||!pool.visible||pool.scale.x>=wet)errors.push('patch did not seal');
   paper(2);
   if(pool.visible||jet.visible)errors.push('wet after repair');
   paper(1,.05,1);
   if(jet.visible||pool.visible)errors.push('pour below outlet');
   const held=paper(1,.78,1);
   if(!jet.visible||!pool.visible||!(held>0&&held<.78))errors.push('pour through open tear');
   if(paper(1,.78)!==held||jet.visible||!pool.visible)errors.push('pour did not settle');
   paper(2);paper(3);paper(1.5,.05);
   if(jet.visible||pool.visible)errors.push('below outlet');
   s.set(1);
   if(delta(sample(1,0,0),sample(1,0,.5))<.02)errors.push('paper fill');
   if(delta(first,sample(1))>.25)errors.push('paper reset');
   // Invalid emblem samples became flat grey (.79 after tone mapping)
   // along the rim and bottom of the warm paper cup in WebKit.
   let grey=0;
   for(let i=0;i<first.length;i+=4){
    const r=first[i];
    if(r>=200&&r<=202&&first[i+1]===r&&first[i+2]===r)grey++
   }
   if(grey>20)errors.push('grey patches on paper: '+grey);
   const checkStock=level=>{
    let walls=0;
    scene.traverse(node=>{
     const m=node.material;
     if(!m?.defines?.PAPER)return;
     walls++;
     if(!!m.uniforms.kraft.value?.isTexture!==(level<=10))errors.push('wrong wall texture '+level)
    });
    if(walls!==1)errors.push('unexpected wall count '+level)
   };
   checkStock(1);
   let end=first;
   for(let level=2;level<=cupLevels.max;level++){
    s.set(level);
    const start=sample(0),to=sample(1);
    if(level===11||level===20)checkStock(level);
    if(delta(end,start)>.25||delta(start,to)<.1)errors.push(level);
    if(level===14||level===16||level===17||level===20){
     // The gemstones change the lid. Silver affects the straw and the foot.
     const change=(y,h)=>{
      const range=p=>p.subarray(96*4*y,96*4*(y+h));
      return delta(range(start),range(to))
     };
     if(level===16){
      if(change(9,17)<.1||change(75,16)<.1)errors.push('silver fittings')
     }else if(change(23,16)<.1)errors.push('jewelled lid '+level)
    }
    end=to
   }
   if(delta(end,sample(1,.51))<1)errors.push('glass rotation');
   const half=sample(1,0,.5);
   if(delta(half,sample(1,0,0))<.5||delta(half,sample(1,0,1))<.5)errors.push('glass fill');
   for(let level=cupLevels.max;level>=11;level--){
    s.set(level);
    const start=sample(0);
    if(delta(start,sample(.5))<.1)errors.push('motion '+level);
    s.set(level-1);
    if(delta(start,sample(1))>.25)errors.push('reverse '+level)
   }
   checkStock(1);
   s.set(2);if(delta(first,sample(0))>.25)errors.push('reverse');
   // Opening Amethyst directly must produce the same straw and mouthpiece
   // as returning from Silver, even after interrupting the glass animation.
   const amethyst=()=>{
    s.set(14);
    return sample(1,.54).subarray(96*4*12,96*4*27)
   };
   const direct=amethyst();
   s.set(11);sample(.34);
   const interrupted=amethyst();
   s.set(16);sample(1);
   const returned=amethyst();
   if(delta(direct,returned)>.1)errors.push('detached straw on direct open');
   if(delta(interrupted,returned)>.1)errors.push('wrong straw after interrupted glass');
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
 assert.equal(shapes,39);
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
 assert.deepEqual(tests,{errors:[],frames:20,rims:20});
 assert.deepEqual(errors,[]);await page.close();
 console.log('PASS 20 models, 19 matching transitions and 20 individual badge motions with matching frames')
}

async function lazyStudio(browser){
 // Data Saver keeps 3D on demand, including single-file retries after an outage.
 const {page,tab,errors}=await openPage(browser,390,[tea],{saveData:true});
 assert.equal(await page.evaluate(()=>typeof THREE),'undefined');
 let attempts=0,studios=0,release;
 page.on('request',req=>{if(new URL(req.url()).pathname==='/workshop/studio.js')studios++});
 const gate=new Promise(resolve=>release=resolve);
 await page.route('**/workshop/three.min.js*',async route=>{
  if(++attempts>2)return route.fallback();
  await gate;await route.abort()
 });
 await tab(3);
 const open=()=>page.click('#achievements .cup-badge');
 assert.equal(attempts+studios,0);
 // Both requests must start while Three.js is still held by the network.
 await Promise.all([page.waitForRequest('**/workshop/studio.js*'),open()]);
 await page.waitForSelector('.cup-art[aria-busy] img');
 await page.click('.cup-dialog .dismiss');
 await page.locator('.cup-dialog').waitFor({state:'detached'});
 await open();release();
 await page.waitForSelector('.cup-art:not([aria-busy]) img');
 assert.equal(attempts,1);
 assert.equal(await page.locator('.cup-controls,.cup-art canvas').count(),0);
 await page.click('.cup-dialog .dismiss');
 await page.locator('.cup-dialog').waitFor({state:'detached'});
 await open();await page.waitForSelector('.cup-art:not([aria-busy]) img');
 assert.equal(attempts,2);
 await page.click('.cup-dialog .dismiss');
 await page.locator('.cup-dialog').waitFor({state:'detached'});
 await page.emulateMedia({reducedMotion:'reduce'});
 page.setDefaultTimeout(20000);
 const ready='.cup-art[data-playback="still"] canvas';
 await open();await page.waitForSelector(ready);
 assert.equal(attempts,3);assert.equal(studios,1);
 await page.evaluate(()=>{
  window.firstCanvas=document.querySelector('.cup-art canvas');
  window.firstContext=firstCanvas.getContext('webgl2')
 });
 await page.click('.cup-dialog .dismiss');
 await page.locator('.cup-dialog').waitFor({state:'detached'});
 assert(await page.evaluate(()=>!firstCanvas.isConnected&&!firstContext.isContextLost()));
 await open();await page.waitForSelector(ready);
 assert(await page.evaluate(()=>firstCanvas===document.querySelector('.cup-art canvas')));
 await page.click('.cup-dialog .dismiss');
 await page.locator('.cup-dialog').waitFor({state:'detached'});
 await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 await page.waitForFunction(()=>firstContext.isContextLost());
 assert.deepEqual(errors,[]);await page.close();
 console.log('PASS parallel 3D, quick close, fallback, partial retry, warm reopen and GPU cleanup')
}

async function lockedRoute(browser){
 const {page,errors}=await openPage(browser,320,[other]);
 await page.route('**/evolution-preview.html*',r=>r.fulfill({path:path.join(__dirname,'..','evolution-preview.html')}));
 // Leave the actual renderer and workshop loaded. Only WebGL 2 is unavailable.
 await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext;
  window.glRequests=[];
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   if(type.includes('webgl'))window.glRequests.push(type);
   if(type==='webgl2')return null;
   return get.call(this,type,...args)
  }
 });
 await page.goto('https://udtl.test/evolution-preview.html?level=10');
 await page.waitForSelector('#cup-shelf');
 assert.equal(await page.locator('.cup-grid [data-cup]').count(),1);
 assert.equal(await page.locator('.cup-grid .locked').count(),19);
 await page.click('[data-cup="1"]');
 await page.waitForFunction(()=>window.glRequests.length>0);
 assert.deepEqual(await page.evaluate(()=>window.glRequests),['webgl2']);
 assert.equal(await page.locator('.cup-art img').count(),1);
 assert(await page.locator('.cup-art .level-cup[data-level="1"] img').evaluate(async img=>{
  await img.decode();return img.currentSrc===cupBadges.image(1)
 }));
 assert.equal(await page.locator('.cup-controls').count(),0);
 assert(await page.isDisabled('.cup-view button:last-child'));
 assert.deepEqual(errors,[]);await page.close();
 console.log('PASS old deep link cannot reveal locked content and no-WebGL fallback is 2D')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  if(!process.argv.includes('--renderer')){await promotion(browser);await firstView(browser)}
  await density(browser);await lazyStudio(browser);await models(browser);await lockedRoute(browser)
 }
 finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
