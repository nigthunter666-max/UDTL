// The same isolated fixture and rendering code as the owner preview. No remote services or real sensors.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');

async function run(browser,host){
 const errors=[];
 const page=await browser.newPage({isMobile:true,hasTouch:true,locale:'ru-RU',colorScheme:'dark',
  serviceWorkers:'block',viewport:{width:390,height:844},reducedMotion:'no-preference'});
 page.setDefaultTimeout(18000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
  const url=new URL(r.request().url());
  if(url.origin===host&&url.pathname!=='/art/condensation.svg')return r.continue();
  errors.push(r.request().url());return r.abort()
 });
 // Exercise the non-limited path even on a two-core CI worker.
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'hardwareConcurrency',{value:location.search.includes('category=water')?2:4,configurable:true});
  Object.defineProperty(navigator,'deviceMemory',{value:location.search.includes('category=water')?2:4,configurable:true});
  window.tilt=(gamma,beta)=>window.dispatchEvent(Object.assign(new Event('deviceorientation'),{gamma,beta}))
 });
 const visit=async query=>{
  await page.goto(host+'/?'+query);
  await page.locator('#launch').waitFor({state:'detached'});
  await page.waitForSelector('#shell:not([inert])')
 };
 const view='.is-current .at-bottle';
 await visit('home=1&sky=dusk');
 await page.waitForSelector('.is-current.at-rest .pictured .at-bottle');
 await page.waitForSelector('.is-current .at-cold');
 // A fractional swipe followed by a reversal must never hide the beads.
 const visible=await page.evaluate(()=>{
  const rail=document.querySelector('.h11-scenes'),first=rail.firstElementChild;
  const skin=first.querySelector('.at-skin'),dew=first.querySelector('.at-cold');
  rail.style.scrollSnapType='none';
  const samples=[0,.34,.62,.34,0].map(x=>{
   rail.scrollLeft=x*rail.clientWidth;rail.dispatchEvent(new Event('scroll'));
   return getComputedStyle(skin).display!=='none'&&getComputedStyle(skin).opacity==='1'&&
    getComputedStyle(dew).backgroundImage.includes('data:image/svg+xml')
  });
  rail.style.scrollSnapType='';
  return samples.every(Boolean)&&first.classList.contains('at-rest')
 });
 assert(visible,'Condensation must be ready on the first frame and throughout the swipe');
 assert.equal(await page.locator('.h11-showcase .at-view').count(),1);
 assert.equal(await page.getAttribute('html','data-atmosphere'),'dusk');
 assert.equal(await page.textContent('.h11-greeting'),'Добрый вечер,');
 await page.waitForFunction(()=>!document.querySelector('#shell').classList.contains('at-paused'));
 await page.evaluate(()=>{tilt(0,0);tilt(18,9)});
 await page.waitForFunction(sel=>document.querySelector(sel).style.transform.includes('rotateY'),view);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForFunction(sel=>!document.querySelector(sel).style.transform,view);
 await page.evaluate(()=>{tilt(0,0);tilt(-24,17)});
 assert.equal(await page.locator(view).evaluate(el=>el.style.transform),'');
 assert.equal(await page.locator('.at-trail').first().evaluate(el=>el.getAnimations().length),0);
 await page.tap('#home-next');
 await page.waitForSelector('.is-current.at-rest[data-shelf="1"]');
 await visit('home=1&category=coffee');
 await page.waitForSelector('[data-category-id="coffee"].is-current .pictured');
 assert.equal(await page.locator('.is-current .at-cold').count(),0);
 await visit('demo=rating&sky=night#card');
 await page.waitForSelector('.drink.at-lit');
 assert.equal(await page.getAttribute('html','data-atmosphere'),'night');
 assert.equal(await page.textContent('#raw-score b'),'86 из 100');
 const color=sel=>page.locator(sel).evaluate(el=>el.style.getPropertyValue('--bottle-light'));
 const original=await color('.drink');
 assert(original);
 await page.locator('.flavour113').first().tap();
 await page.waitForSelector('.peek-main.at-lit');
 assert(await color('.peek-main'));
 await page.tap('#package-peek .dismiss');
 assert.equal(await color('.drink'),original);
 await page.emulateMedia({reducedMotion:'no-preference',colorScheme:'light'});
 await page.setViewportSize({width:320,height:640});
 await visit('home=1&sky=day&category=water');
 await page.waitForSelector('#shell.lean-motion .is-current .pictured');
 await page.evaluate(()=>{tilt(0,0);tilt(10,8)});
 assert.equal(await page.locator(view).evaluate(el=>el.style.transform),'');
 assert.equal(await page.locator(view+' .at-reflection').evaluate(el=>getComputedStyle(el).display),'none');
 assert.equal(await page.locator('main').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
 assert.deepEqual(errors,[]);
 await page.close()
}

function localTime(){
 const source=fs.readFileSync(require.resolve('../index.html'),'utf8');
 const dew=fs.readFileSync(require.resolve('../art/condensation.svg'),'utf8').trim();
 assert(source.includes(dew.replaceAll('"',"'").replaceAll('#','%23').replaceAll('\n','\\\n')),'Inline condensation must match its source');
 const code=source.slice(source.indexOf('const atmosphereClock='),source.indexOf('// Resolve the palette'));
 assert(!code.includes('location.search'));
 const root={dataset:{},style:{setProperty(key,value){this[key]=value}}};
 let minutes=0,refresh;
 const listeners={addEventListener(key,fn){if(key==='pageshow')refresh=fn}};
 const date=class{getHours(){return Math.floor(minutes/60)} getMinutes(){return minutes%60} static now(){return minutes*60000}};
 const clock=Function('document','window','Date','setTimeout',code+';return atmosphereClock')(
  {documentElement:root,querySelector:()=>null,...listeners},listeners,date,()=>{});
 let prior;
 for(minutes=0;minutes<=1440;minutes++){
  refresh();
  const h=minutes/60%24;
  assert.equal(root.dataset.atmosphere,h<6||h>=21?'night':h<10?'dawn':h<17?'day':'dusk');
  const tones=root.style['--at-horizon'].slice(1).match(/../g).map(s=>parseInt(s,16));
  if(prior)tones.forEach((v,i)=>assert(Math.abs(prior[i]-v)<5));
  prior=tones
 }
 assert.equal(clock.greeting(),'Доброй ночи')
}
(async()=>{
 localTime();
 const server=await createStage();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  await run(browser,'http://127.0.0.1:'+server.address().port);
  console.log('PASS Atmosphere · 24h, tilt, reduced motion, drink and catalogue lighting, limited hardware')
 }finally{await browser?.close();server.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
