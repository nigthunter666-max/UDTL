'use strict';
// Delay either the profile or its independent header reads until friendship is revoked.
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {openPage,other}=require('./ratings.cjs');
const member={id:'123456789',name:'Алиса',status:'none',ticket:null};
const mint={...other,author:'alice',nick:member.name,body:'Очень свежий вкус мяты',name:'Мятный чай'};
const peach={...mint,image:'c'.repeat(36),name:'Чай с персиком',grade:'B',body:''};
const twin={...mint,image:'d'.repeat(36),author:'twin',name:'Чужая оценка'};
const photos=[mint.image,peach.image];
const forbidden='#unfriend,#taste-open,#peer .level-line,#peer .level-card,#peer .p19-shared,#peer .p19-goal,#peer .p19-gear,#peer [data-stat],#peer .p19-stats,#peer [data-inspect],#peer .level-cup,#peer .level-material,#peer .cup-chip,#peer [data-retry-level],#peer .p19-pass,#p19-tools,#settings,#style-open,#style-save,#style-preview,#name,#own-code,#xp-profile,#activity-link,#profile-level,#achievements,[data-rack],.cup-dialog,.editor';
function fixture({member,photos,race}){
 window.member=member;window.willRelease=[];window.held=[];window.done=[];window.reads=[];window.changes=[];
 window.mockLedger={otherGrants:[],xpHistory:[],xpBonus:0};
 const hold=async key=>{window.held.push(key);await new Promise(r=>window.willRelease.push(r));window.done.push(key)};
 window.socialRPC=async(op,id,ticket)=>{
  if(op==='list'||op==='sync')return {id:'987654321',items:member.status==='none'?[]:[{...member}]};
  if(id!==member.id)throw Error('wrong id');
  if(op==='view'){
   const old={...member,...(member.status==='friend'?{photos:[...photos,'d'.repeat(36)]}:{})};
   if(old.status==='friend'&&race==='view')await hold('view');
   return old
  }
  window.changes.push([op,ticket]);
  if(op==='accept')member.status='friend';return {...member}
 };
 window.communityMock=async({op,photo,reply,target,targets})=>{
  if(op==='author'&&photo===photos[0]&&(!reply||reply===7))return {data:{...member}};
  if(op==='profile'&&target===member.id)return {data:{...member,level:12,avatar:'k'.repeat(36),photos,style:{title:'taster',badges:[]}}};
  if(op==='levels'&&targets.includes(member.id)){
   window.reads.push([op,member.status]);
   if(member.status==='friend')await hold('levels');
   return {data:{levels:[{id:member.id,xp:2110,promotions:[]}]}}
  }
  if(op==='feed')return {data:{friends:[]}};return {error:'offline'}
 };
 window.styleMock=async({target})=>{
  if(target){window.reads.push(['style',member.status]);await hold('style');return {data:{style:{title:'legend',badges:[]}}}}
  return {data:{style:null}}
 }
}
async function run(b,width,race){
 const {page:p,tab,errors}=await openPage(b,width,[mint,twin,peach]);
 p.setDefaultTimeout(13000);
 try{
  await p.addInitScript(fixture,{member,photos,race});
  await p.route(/^https:\/\/udtl\.test\/workshop\/(individual\.css|profile-flow\.mjs|cup-story\.mjs|themes\/[a-z-]+\.svg)/,r=>r.fulfill({path:__dirname+'/..'+new URL(r.request().url()).pathname}));
  await p.goto('https://udtl.test/index.html');await p.locator('#launch').waitFor({state:'detached'});
  const action=op=>p.locator('#peer [data-social='+op+']');
  async function publicOnly(){
   await action('request').waitFor();
   await p.waitForSelector('#peer .p19-card[data-cup-finish="12"] .frame-level');
   assert.equal(await p.textContent('#peer [data-mini-level]'),'Ур. 12');
   assert.equal(await p.locator('#peer .mine-row').count(),2);
   assert.doesNotMatch(await p.textContent('#peer'),/Чужая оценка| XP|Легенда UDTL/);
   assert.deepEqual(await p.locator(forbidden).evaluateAll(els=>els.map(e=>e.id||e.className)),[]);
   assert.equal(await p.locator('#peer .cup-badge.sealed[data-cup-level="12"] .cup-silhouette').count(),1);
   await p.click('#peer .cup-badge.sealed');assert.equal(await p.locator('.cup-dialog').count(),0)
  }
  await tab(3);await p.click('[data-stat=friends]');await p.click('#find-friends');
  await p.fill('#people-query',member.id);await p.click('.id-search button');await p.click('.person-link');await publicOnly();
  assert.deepEqual(await p.evaluate(()=>window.reads),[]);
  await p.evaluate(()=>{Object.assign(window.member,{status:'incoming',ticket:'received'});document.dispatchEvent(new Event('visibilitychange'))});
  await action('accept').click();await p.waitForFunction(r=>r==='view'?window.held.includes('view'):['style','levels'].every(k=>window.held.includes(k)),race);
  if(race!=='view'){await p.waitForSelector('#unfriend');await p.waitForSelector('#taste-open');assert.equal(await p.locator('#peer .mine-row').count(),3)}
  await p.evaluate(()=>{Object.assign(window.member,{status:'none',ticket:null});document.dispatchEvent(new Event('visibilitychange'))});
  await publicOnly();
  const reads=await p.evaluate(()=>window.reads.length);
  await p.evaluate(sel=>{window.flashes=[];new MutationObserver(rs=>{for(const r of rs)for(const e of r.addedNodes)if(e.nodeType===1&&(e.matches(sel)||e.querySelector(sel)||/2110 XP|Чужая оценка|Легенда UDTL/.test(e.textContent)))window.flashes.push(e.id||e.className)}).observe(document.querySelector('main'),{childList:true,subtree:true});window.willRelease.splice(0).forEach(f=>f())},forbidden);
  await p.waitForFunction(()=>window.done.length===window.held.length);await p.waitForTimeout(600);await publicOnly();
  const metrics=await p.evaluate(()=>({held:window.held,done:window.done,changes:window.changes,reads:window.reads,flashes:window.flashes,writes:window.writes}));
  assert.deepEqual(metrics.flashes,[]);assert.equal(metrics.reads.length,reads);assert.equal(metrics.writes,0);assert.deepEqual(metrics.changes,[['accept','received']]);assert.deepEqual(errors,[]);
  console.log('PASS',width,race,JSON.stringify(metrics))
 }finally{await p.close()}
}
(async()=>{
 const narrow=process.env.NARROW==='1';
 const browser=narrow?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  for(const race of ['header','view'])await run(browser,narrow?320:390,race)
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
