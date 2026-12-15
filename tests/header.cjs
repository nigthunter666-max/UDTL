// Intercepted catalogue, version and account requests only. Optional WEBKIT_PATH.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {openPage,tea}=require('./ratings.cjs');
const rows=['Вода','Газированные напитки','Кофе','Квас','Чай','Соки','Морсы','Соджу','Энергетики','Молоко']
 .map((cat,i)=>({...tea,cat,name:cat+' №1',image:String(i).repeat(36)}));

async function check(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,rows);
 p.setDefaultTimeout(7500);
 await p.setViewportSize({width,height:665});
 await p.addStyleTag({content:':root{--safe-top:59px!important}'});
 const main=p.locator('main'),bar=main.locator('header'),title=main.locator('h1');
 const scroll=y=>main.evaluate((el,y)=>el.scrollTop=y,y);
 const settled=compact=>p.waitForFunction(compact=>{
  const bar=document.querySelector('main>header');
  return bar && getComputedStyle(bar).opacity===(compact?'1':'0') &&
   getComputedStyle(bar.nextElementSibling).opacity===(compact?'0':'1')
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
 try{for(const width of [320,390])await check(browser,width)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
