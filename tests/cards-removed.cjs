'use strict';
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const {once}=require('node:events');

(async()=>{
 const server=await createStage();
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const host='http://127.0.0.1:'+server.address().port;
 const small=process.env.NARROW==='1',engine=small?webkit:chromium;
 const b=await engine.launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const width=small?320:390,errors=[];
  const p=await b.newPage({viewport:{width,height:small?640:844},hasTouch:true,isMobile:true,locale:'ru-RU',
   colorScheme:small?'light':'dark',reducedMotion:small?'reduce':'no-preference'});
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(15000);
  await p.route(/^https?:/,r=>{
   const url=new URL(r.request().url());
   if(url.origin!==host||url.pathname==='/workshop/cards.mjs'){errors.push(url.pathname);return r.abort()}
   return r.continue()
  });
  const click=s=>p.locator(s).first().tap();
  const go=async route=>{await p.goto(host+'/?demo='+route);await p.locator('#launch').waitFor({state:'detached'})};
  const clean=async()=>{
   assert.equal(await p.locator('#cards170,#my-cards,.open170,[data-open160=cards]').count(),0);
   assert.doesNotMatch(await p.locator('main').innerText(),/Коллекционная карточка/);
   assert.deepEqual(errors,[])
  };
  await go('rating#cards');
  await p.waitForSelector('[data-section=history] [data-library-item]');await clean();
  await click('#library-back');
  const library=p.locator('.library171 button');
  await library.waitFor();
  assert.equal(await library.getAttribute('data-library'),'history');
  assert.equal(await library.evaluate(el=>el.offsetHeight>=44&&el.scrollWidth<=el.clientWidth+1&&el===document.activeElement),true);
  await clean();
  if(process.env.CAPTURE){
   await library.evaluate(el=>el.scrollIntoView({block:'center'}));
   await p.waitForTimeout(380);
   await p.screenshot({path:process.env.CAPTURE+'/library'+width+'.png'})
  }
  await click('.library171 button');await click('[data-library-item]');
  await p.waitForSelector('.drink');await clean();
  await go('passport#collections');await p.waitForSelector('#peer100');await clean();
  await go('passport#burn');await p.waitForSelector('.drink');await clean();
  await go('catalogue#scans');await click('.scan-start .scan-button');
  await p.setInputFiles('#scan-photo','tests/fixtures/4600494223013.png');
  await p.waitForSelector('.product-card [data-action120=nutrition]');await p.waitForSelector('#send');await clean();
  console.log('PASS library fallback, profile, drink details, awards and scan at',width)
 }finally{await b.close();server.close()}
})().catch(err=>{console.error(err);process.exit(1)});
