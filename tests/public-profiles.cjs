const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {openPage,other}=require('./ratings.cjs');
const member={id:'123456789',name:'Алиса',status:'none',ticket:null};
const mint={...other,author:'alice',nick:member.name,body:'Очень свежий вкус мяты',name:'Мятный чай'};
const peach={...mint,image:'c'.repeat(36),name:'Чай с персиком',grade:'B',body:''};
const twin={...mint,image:'d'.repeat(36),author:'twin',name:'Чужая оценка'};
const photos=[mint.image,peach.image];
function install({member,photos}){
 window.changes=[];window.member=member;window.privateReads=0;
 window.mockComments=[{seq:7,nick:member.name,body:'Класс!',created:12345}];
 window.socialRPC=async(op,id,ticket)=>{
  if(op==='list'||op==='sync')return {id:'987654321',items:member.status==='none'?[]:[{...member}]};
  if(id!==member.id)throw Error('wrong id');
  if(op==='view')return {...member,...(member.status==='friend'?{photos}:{})};
  window.changes.push([op,ticket]);
  if(op==='request'){
   member.status='outgoing';member.ticket='sent';
   if(window.hold)await new Promise(resolve=>window.release=resolve)
  }else if(op==='cancel'){
   member.status='none';member.ticket=null;return {id,status:'none'}
  }else if(op==='accept')member.status='friend';
  return {...member}
 };
 window.communityMock=async({op,photo,reply,target,targets})=>{
  if(op==='author'&&photo===photos[0]&&(!reply||reply===7))return {data:{...member}};
  if(op==='profile'&&target===member.id){
   if(window.fail)return {error:'offline'};
   return {data:{...member,level:window.publicLevel??12,avatar:'k'.repeat(36),photos,style:{title:'taster',badges:[]}}}
  }
  if(op==='levels'&&targets.includes(member.id))window.privateReads++;
  if(op==='feed')return {data:{friends:[]}};
  return {error:'offline'}
 };
 window.styleMock=async({target})=>{
  if(target)window.privateReads++;
  return {data:{style:null}}
 }
}
async function run(browser,width){
 const {page:p,tab,errors}=await openPage(browser,width,[mint,twin,peach]);
 p.setDefaultTimeout(11000);
 await p.addInitScript(install,{member,photos});
 await p.route(/^https:\/\/udtl\.test\/workshop\/(individual\.css|profile-flow\.mjs|cup-story\.mjs|themes\/[a-z-]+\.svg)/,r=>
  r.fulfill({path:__dirname+'/..'+new URL(r.request().url()).pathname}));
 await p.goto('https://udtl.test/index.html');
 await p.locator('#launch').waitFor({state:'detached'});
 const shot=async label=>{
  assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('main,#peer,.member-actions,.member-actions button,dialog')]
   .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className)),[]);
  if(process.env.CAPTURE){
   await p.waitForTimeout(500);
   await p.screenshot({path:process.env.CAPTURE+'/'+width+'-'+label+'.png'})
  }
 };
 const action=op=>p.locator('#peer [data-social='+op+']');
 const jump=()=>p.click('#member-profile .view-account');
 await p.click('[data-cat="Чай"]');await p.click('[title="Мятный чай"]');
 await p.click('.byline .author-link');await p.waitForSelector('#member-profile .view-account');
 await shot('sheet');await jump();
 await action('request').waitFor();
 assert.equal(await action('request').innerText(),'Добавить в друзья');
 assert.equal(await action('request').getAttribute('class'),'primary');
 await p.waitForSelector('#peer .p19-card[data-cup-finish="12"] .frame-level');
 assert.equal(await p.textContent('#peer [data-mini-level]'),'Ур. 12');
 assert.equal(await p.locator('#peer .mine-row').count(),2);
 assert.equal(await p.locator('#peer #taste-open,#unfriend,#peer .level-line').count(),0);
 assert.doesNotMatch(await p.textContent('#peer'),/Чужая оценка| XP/);
 const sealed=p.locator('#peer .cup-badge.sealed[data-cup-level="12"]');
 assert.equal(await sealed.locator('.cup-silhouette').count(),1);
 assert.equal(await p.locator('#peer :is([data-inspect],.level-cup,.level-material,.cup-chip)').count(),0);
 await sealed.click();
 assert.equal(await p.locator('.cup-dialog').count(),0);
 await shot('public');
 await p.click('[data-friend-mode=reviews]');await p.click('[data-peer-grade=S]');
 assert.equal(await p.locator('#peer .mine-row').count(),1);
 await p.click('#peer .mine-row');await p.click('#to-friend');
 await p.waitForSelector('#peer [data-friend-mode=reviews][aria-pressed=true]');
 await p.waitForSelector('#peer [data-peer-grade=S][aria-pressed=true]');
 await p.evaluate(()=>window.hold=true);
 await action('request').evaluate(b=>{b.click();b.click()});
 await p.waitForFunction(()=>window.release!==undefined);
 await p.evaluate(()=>window.release());
 await action('cancel').waitFor();
 assert.equal(await p.textContent('#peer .request-label'),'Заявка отправлена');
 await shot('sent');
 await action('cancel').click();await action('request').waitFor();
 assert.deepEqual(await p.evaluate(()=>window.changes),[['request',null],['cancel','sent']]);
 await p.click('#friends-back');await p.click('.chat');await p.click('.comment .author-link');
 await p.evaluate(()=>window.publicLevel=1);
 await jump();await action('request').waitFor();
 await p.waitForSelector('#peer button.cup-badge[data-inspect="1"] .cup-chip');
 assert.equal(await p.locator('#peer .cup-silhouette').count(),0);
 await p.click('#friends-back');await p.evaluate(()=>delete window.publicLevel);
 await p.waitForSelector('.comment .author-link');
 await tab(0);await p.click('[data-rank-view=friends]');
 await p.locator('.feed-card').filter({hasText:mint.name}).first().locator('.feed-person').click();
 await jump();await action('request').waitFor();await p.click('#friends-back');
 await p.waitForSelector('.feed-card');
 await tab(3);await p.click('[data-stat=friends]');await p.click('#find-friends');
 await p.fill('#people-query',member.id);await p.click('.id-search button');
 await p.evaluate(()=>window.fail=true);await p.click('.person-link');
 await p.waitForSelector('#peer .hint');
 assert.equal(await p.locator('#peer [data-social]').count(),0);
 await p.evaluate(()=>window.fail=false);await p.click('#peer .ghost');await action('request').waitFor();
 await p.evaluate(()=>{
  Object.assign(window.member,{status:'incoming',ticket:'received'});
  document.dispatchEvent(new Event('visibilitychange'))
 });
 await action('accept').waitFor();await shot('incoming');
 assert.equal(await p.evaluate(()=>window.privateReads),0);
 await action('accept').click();await p.waitForSelector('#unfriend');
 assert.equal(await p.locator('#peer [data-social]').count(),0);
 assert.deepEqual(await p.evaluate(()=>window.changes.at(-1)),['accept','received']);
 await p.click('#friends-back');await p.waitForSelector('#people-results [data-friend]');
 assert.equal(await p.inputValue('#people-query'),member.id);
 await p.click('#people-results [data-friend]');await p.waitForSelector('#unfriend');
 await p.evaluate(()=>{
  Object.assign(window.member,{status:'none',ticket:null});
  document.dispatchEvent(new Event('visibilitychange'))
 });
 await action('request').waitFor();
 assert.equal(await p.locator('#unfriend,#taste-open').count(),0);
 assert.equal(await p.textContent('#peer [data-mini-level]'),'Ур. 12');
 assert.deepEqual(errors,[]);
 console.log('PASS',width,'public profile, level, same name, review, comment, feed, search, retry and request transitions');
 await p.close()
}
(async()=>{
 const b=process.env.NARROW?await webkit.launch({executablePath:webkit.executablePath()}):await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{for(const width of (process.env.NARROW?[320]:[402,390]))await run(b,width)}finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
