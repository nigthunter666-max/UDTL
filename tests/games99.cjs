const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const {once}=require('node:events');
const {createStage}=require('../tools/staging.cjs');
(async()=>{
 const small=process.env.NARROW==='1',stage=await createStage();
 stage.listen(0,'127.0.0.1');await once(stage,'listening');
 const host='http://127.0.0.1:'+stage.address().port;
 const b=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const context=await b.newContext({viewport:small?{width:320,height:640}:{width:390,height:844},deviceScaleFactor:1,
   locale:'ru-RU',hasTouch:true,isMobile:true,serviceWorkers:'block',colorScheme:small?'light':'dark',
   reducedMotion:small?'reduce':'no-preference'});
  const errors=[];
  context.setDefaultTimeout(13000);
  context.on('page',p=>p.on('pageerror',err=>{errors.push(err.message);console.error(err.message)}));
  let offline=false;
  await context.route(/^https?:/,r=>{
   const url=new URL(r.request().url());
   if(url.origin!==host){errors.push(url.origin);return r.abort()}
   if(offline&&url.pathname==='/_stage/rpc'&&r.request().postDataJSON().name==='udtl_play99')return r.fulfill({status:503,body:''});
   return r.continue()
  });
  const a=await context.newPage();
  const tap=(s,page=a)=>page.locator(s).first().click(),ready=(s,page=a)=>page.waitForSelector(s);
  await a.goto(host+'/?demo=passport#games');
  await a.locator('#launch').waitFor({state:'detached'});
  await tap('[data-pane=awards]');await ready('#activity-link');
  const progress=()=>a.locator('.account .p19-stats,.account .p19-goal,.level-link').allTextContents();
  const before=await progress();
  assert.match(before.join(' '),/XP/);
  const old=['season','archive','tasting','duels','duel-result/aaaa0000-0000-0000-0000-000000000003',
   'league','replay','season160','social','collectors','together'];
  for(const hash of old){
   await tap('nav [data-tab="1"]');await ready('[data-open160=boards]');
   await a.evaluate(hash=>location.hash=hash,hash);
   await tap('[data-pane=awards]');await ready('#activity-link');
   assert.equal(await a.locator('#play99,#club160,.duel-score,#book100').count(),0);
   assert.deepEqual(await progress(),before)
  }
  const check=await a.evaluate(async()=>{
   const client=window.supabase.createClient(),out={};
   const call=async(name,op)=>(await client.rpc('udtl_'+name,{op,payload:{}})).data;
   const snapshot=async()=>Promise.all([call('play99','list'),call('club160','archive'),
     call('compass100','brief'),call('records98','list')]);
   out.before=await snapshot();
   for(const [name,ops] of Object.entries({
    club160:['league','nominate','vote','season','replay','publish','feed','comment','follow','pin'],
    play99:['quiz','guess','invite','taste'],duels97:['challenge','accept'],collector110:['board','alerts'],
    compass100:['want','send','remove'],alerts99:['finish']
   })){
    for(const op of ops)out[name+' '+op]=(await call(name,op))?.error
   }
   out.after=await snapshot();return out
  });
  const {before:stored,after,...operations}=check;
  assert.deepEqual(after,stored);
  assert(stored[0].league.awards.some(a=>a.wins>=6));
  assert.equal(stored[1].medals.length,1);assert.equal(stored[2].serial,1);
  assert(Number.isInteger(stored[3].bestRun));
  for(const [key,value] of Object.entries(operations))assert.equal(value,'closed',key);
  offline=true;await tap('.level-link');await ready('#special-awards [data-retry]');
  assert(await a.locator('[data-award]').count());
  offline=false;await tap('[data-retry]');await ready('[data-receipt=season6]');
  await tap('[data-receipt=season6]');await ready('.award-stage canvas');
  await tap('.award-dialog .dismiss');await tap('#achievements-back');
  assert.deepEqual(await progress(),before);assert.deepEqual(errors,[]);
  console.log('PASS retired links, requests, receipt isolation, progress and retry')
 }finally{await b.close();stage.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
