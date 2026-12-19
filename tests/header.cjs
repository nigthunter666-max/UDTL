// Intercepted catalogue, version and account requests only. Optional WEBKIT_PATH.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {openPage,tea}=require('./ratings.cjs');
const rows=['Вода','Газированные напитки','Кофе','Квас','Чай','Соки','Морсы','Соджу','Энергетики','Молоко']
 .map((cat,i)=>({...tea,cat,name:cat+' №1',image:String(i).repeat(36)}));

// Seek the actual animations so even a busy runner checks the handoff mid-frame.
async function checkMotion(main,reduced){
 const frames=await main.evaluate(el=>{
  const bar=el.querySelector('header'),large=el.querySelector('h1'),small=bar.firstElementChild;
  const rect=node=>{
   const {left,top,width,height}=node.getBoundingClientRect();
   return {x:left+width/2,y:top+height/2,width}
  };
  const change=y=>{
   el.scrollTop=y;
   el.dispatchEvent(new Event('scroll'))
  };
  const sample=(node,progress)=>{
   const motion=node.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
   if(!motion)return null;
   motion.pause();motion.currentTime=motion.effect.getTiming().duration*progress;
   const box=rect(node);
   if(progress===1)motion.finish();
   return box
  };
  el.scrollTop=41;
  const start=rect(large),end=rect(small);
  change(41);
  const enter=sample(small,0),mid=sample(small,.34);
  const hidden=getComputedStyle(large).opacity;
  change(20);
  const reverse=sample(large,0),back=sample(large,.5);
  sample(large,1);
  const finish=rect(large);
  change(0);
  return {start,end,enter,mid,hidden,reverse,back,finish}
 });
 const {start,end,enter,mid,hidden,reverse,back,finish}=frames;
 assert.equal(hidden,'0','only one title is painted');
 if(reduced){
  assert.equal(enter,null);assert.equal(reverse,null);
  return
 }
 const samePosition=(a,b)=>['x','y','width'].every(key=>Math.abs(a[key]-b[key])<1);
 assert.ok(enter&&mid&&reverse&&back,'both directions should animate');
 assert.ok(samePosition(start,enter),'collapse begins at the large title');
 assert.ok(start.x<mid.x&&mid.x<end.x&&start.width>mid.width&&mid.width>end.width);
 assert.ok(samePosition(mid,reverse),'interrupted scroll resumes at the visible position');
 assert.ok(mid.x>back.x&&back.x>finish.x&&mid.width<back.width&&back.width<finish.width)
}

async function check(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,rows);
 p.setDefaultTimeout(7500);
 await p.setViewportSize({width,height:665});
 if(width>390)await p.emulateMedia({reducedMotion:'no-preference'});
 await p.addStyleTag({content:':root{--safe-top:59px!important}'});
 const main=p.locator('main'),bar=main.locator('header'),title=main.locator('h1');
 const scroll=y=>main.evaluate((el,y)=>el.scrollTop=y,y);
 const settled=compact=>p.waitForFunction(compact=>{
  const bar=document.querySelector('main>header');
  if(!bar)return false;
  const small=bar.firstElementChild,large=document.querySelector('main h1');
  return getComputedStyle(bar,'::before').opacity===(compact?'1':'0') &&
   getComputedStyle(small).opacity===(compact?'1':'0') &&
   getComputedStyle(large).opacity===(compact?'0':'1') &&
   getComputedStyle(compact?small:large).transform==='none'
 },compact);
 const expanded=async name=>{
  await settled(false);
  assert.equal(await bar.getAttribute('aria-hidden'),'true');
  assert.equal(await bar.textContent(),name);
  assert.equal(await title.textContent(),name);
  assert.equal(await p.getByRole('heading',{level:1}).count(),1);
  assert((await title.boundingBox()).y>=59+50);
  assert(await main.evaluate(m=>[m,m.firstElementChild.nextElementSibling].every(el=>el.scrollWidth<=el.clientWidth+1)))
 };
 await expanded('Рейтинг');
 await checkMotion(main,width===320);
 await expanded('Рейтинг');
 const dock=await p.locator('nav').boundingBox();
 const before=await main.evaluate(m=>m.scrollHeight);
 await scroll(120);await settled(true);
 const pos=await bar.boundingBox(),text=await bar.locator('span').boundingBox();
 assert.equal(pos.y,59);
 assert(Math.abs(text.x+text.width/2-width/2)<1);
 assert.equal(await main.evaluate(m=>m.scrollHeight),before);
 assert.deepEqual(await p.locator('nav').boundingBox(),dock);
 assert.equal(await bar.evaluate(b=>getComputedStyle(b).position),'sticky');
 await scroll(30);await settled(true);
 await scroll(0);await expanded('Рейтинг');
 await scroll(30);await settled(false);
 await scroll(150);await settled(true);
 await p.focus('[data-scope="1"]');await expanded('Рейтинг');
 await p.click('[data-cat="Чай"]');
 assert.equal(await bar.count(),0,'nested pages keep their back button');
 await tab(1);await expanded('Тир-листы');
 await tab(2);await expanded('Добавить оценку');
 await tab(3);await expanded('Профиль');
 const menu=p.locator('main .profile-rows').first().locator('button');
 assert.deepEqual(await menu.evaluateAll(items=>items.map(el=>el.id)),
  ['pass-entry100','open-insights']);
 assert(await menu.evaluateAll(items=>items.every(el=>el.offsetHeight>=44&&el.scrollWidth<=el.clientWidth+1)));
 assert.deepEqual(await p.locator('.library171 button').evaluateAll(items=>items.map(b=>b.dataset.library||b.dataset.open160)),
  ['favorites','wishlist','history','cards']);
 assert(await p.locator('.library171 button').evaluateAll(items=>items.every(b=>b.offsetHeight>=44&&b.scrollWidth<=b.clientWidth+1)));
 assert.equal(await p.textContent('#buildTag'),'Версия '+await p.getAttribute('meta[name=udtl-version]','content'));
 await scroll(1000);await settled(true);
 await tab(0);await expanded('Рейтинг');
 if(width===320){
  await p.route('**/manifest.webmanifest?check=*',r=>r.fulfill({json:{start_url:'./index.html?v=9.9.9'}}));
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await p.waitForSelector('#update-app');
  assert.equal(await p.textContent('#update-app'),'Обновить · 9.9.9');
  await p.context().setOffline(true);await p.waitForSelector('#transfer-status');
  const top=(await main.boundingBox()).y;
  for(const name of ['#transfer-status','#update-app']){
   const rect=await p.locator(name).boundingBox();
   assert(rect.x>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=top)
  }
  await p.context().setOffline(false)
 }
 assert.deepEqual(errors,[]);await p.close();
 console.log('PASS',width,'section titles, scroll, focus, back navigation, dock and version')
}
(async()=>{
 const browser=process.env.WEBKIT_PATH?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):
  await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{for(const width of [320,390,900])await check(browser,width)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
