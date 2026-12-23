// Synthetic account and real EAN pixels. Never contact the live service.
const {openPage,tea,other}=require('./ratings.cjs');
const assert=require('node:assert/strict'),path=require('node:path'),pw=require('playwright');
const cat='Энергетики',name='Adrenaline Rush',A='4600494223013',B='4600494694202';
const current={...tea,cat,name,body:'Мой отзыв'},old={...current,name:name+' Оригинальный.'},en={...old,name:name+' Original'};
const shared={...other,cat,name},sharedOld={...other,cat,name:old.name};
const fixture=code=>path.join(__dirname,'fixtures',code+'.png');
async function check(browser,width,c){
 if(c.registry){
  const {resolveCode,gtin}=await import('../supabase/functions/drink-barcode/registry.mjs');
  const {seededProduct}=await import('../supabase/functions/drink-barcode/seed.mjs');
  const code=c.code||A;
  c.lookup=await resolveCode({op:'lookup',code},{read:async key=>{
   assert.equal(key,'codes/'+gtin(code)+'.json');return seededProduct(gtin(code))
  }},{offline:true})
 }
 const {page:p,tab,errors}=await openPage(browser,width,[tea,...c.local]);
 try{
 p.setDefaultTimeout(15000);
 await p.evaluate(({c,tea,cat,name})=>{
  window.optionalTaste=true;
  window.calls=[];window.reads=0;window.uploads=0;
  window.photoUpload=()=>{uploads++;throw Error('upload prohibited')};
  window.mockXPHistory=c.ledger||[];
  window.mockRows=[tea,...(c.remote||c.local)];
  // ratings.cjs checks mockMod once per successful GET.
  Object.defineProperty(window,'mockMod',{get(){reads++;return false}});
  if(c.stale)window.mockLedger={xpNow:1};
  window.onRatingSave=(args,rpc,state)=>{
   window.saved=structuredClone(args);window.prior=structuredClone(state.xpHistory);
   window.mockRows=null
  };
  const jpeg=document.createElement('canvas').toDataURL('image/jpeg').split(',')[1];
  window.barcodeMock=(fn,{op,code})=>{
   if(op==='my_products')return {data:{items:[]}};
   if(fn!=='drink-barcode'||!['lookup','product'].includes(op))throw Error('unexpected service');
   calls.push([op,code]);if(c.fail)window.failReads=9;
   if(op==='lookup'&&c.lookup)return {data:c.lookup};
   if(op==='lookup'&&c.miss)return {data:{drink:null}};
   const drink={cat,name:op==='product'&&c.changed?'Adrenaline Rush Zero Sugar':c.name||name,udtl:(c.wrong||code).padStart(14,'0')};
   return {data:{drink,image:c.refetch&&op==='lookup'?undefined:jpeg}}
  }
 },{c,tea,cat,name});
 await tab(2);await p.click('.scan-start button');
 await p.evaluate(()=>{window.reads=0});
 await p.setInputFiles('#scan-photo',fixture(c.code||A));
 await p.waitForFunction(()=>document.querySelector('.drink #edit,.product-card')||
   document.querySelector('#scan-action:not([hidden])')&&window.calls.length&&
   !document.querySelector('#scan-status[data-working]'));
 const info=await p.evaluate(()=>({calls,reads,writes,uploads,hold:document.querySelector('#scan-status')?.innerText,
   heading:document.querySelector('main h1')?.innerText,form:!!document.querySelector('.product-card'),card:!!document.querySelector('.drink #edit')}));
 console.log(width,c.tag,JSON.stringify(info));
 assert.equal(info.writes+info.uploads,0);
 if(process.env.CAPTURE)await p.screenshot({path:path.join(process.env.CAPTURE,width+'-'+c.tag+'.png')});
 assert.equal(info.calls[0][1],c.code||A);
 if(c.count!==undefined)assert.equal(info.reads,c.count);
 if(c.refetch)assert.equal(info.calls[1][0],'product');
 if(c.race){
  if(info.card)await p.click('#edit');
  await p.evaluate(({old,c})=>{
   if(c.race==='ledger')window.mockXPHistory=[old];
   else window.mockRows.push(old)
  },{old,c});
  await p.click('[data-grade=B]');await p.click('#send');
  await p.locator('#error').filter({hasText:/сверить/}).waitFor().catch(async e=>{
   console.log(await p.evaluate(()=>[document.querySelector('main').innerText.slice(-650),calls,writes,uploads,reads]));
   throw e
  });
  assert.deepEqual(await p.evaluate(()=>[writes,uploads]),[0,0]);
  console.log('PASS fresh preflight stopped',c.race)
 }else if(c.hold){assert(!info.form&&!info.card);assert.match(info.hold,new RegExp(c.hold))}
 else if(c.first){
  assert(info.form);if(c.repeat)await p.getByText(/Повторная публикация · 0 XP/).waitFor();
 }else{
  assert(info.card&&!info.form);
  const expected=(c.remote||c.local).find(r=>r.author==='self');
  assert.equal(info.heading,expected.name.replace(/[.]$/,''));
  assert.equal(await p.locator('#my-review').count(),1);
  if(c.edit){
   await p.click('#edit');assert.equal(await p.inputValue('#body'),old.body);
   await p.fill('#body','Уточнение вкуса');await p.click('#taste100');
   assert.equal(await p.locator('.taste-fields input:checked').count(),0);
   await p.click('#send');
   await p.waitForFunction(()=>writes===1);assert.equal(await p.evaluate(()=>lastName),old.name);
   await p.waitForSelector('.drink #edit,.tile,#to-library');
   const saved=await p.evaluate(()=>({saved,uploads,writes,prior}));
   assert.equal(saved.uploads,0);assert.equal(saved.writes,1);
   assert.equal(saved.saved.body,'Уточнение вкуса');assert.equal(saved.saved.cat,cat);
   assert(!saved.saved.taste&&!saved.saved.code);assert.deepEqual(saved.prior,c.ledger||[]);
   assert.equal(await p.locator('#xp-notice').count(),0);
   if(process.env.CAPTURE)await p.screenshot({path:path.join(process.env.CAPTURE,width+'-saved.png')});
   console.log('PASS optional edit',saved.saved.name,'no barcode, no new XP notice')
  }
 }
 assert.deepEqual(errors,[])
 }finally{await p.close()}
}
const cases=[
 {tag:'legacy',local:[old],edit:true},
 {tag:'stale',local:[],remote:[current],count:1},
 {tag:'sameOld',code:B,local:[old],registry:true},
 {tag:'freshImage',local:[],remote:[old],miss:true,refetch:true,count:1},
 {tag:'validRefetch',local:[],refetch:true,first:true,count:1},
 {tag:'lateReceipt',local:[shared],race:'ledger'},
 {tag:'lateCard',local:[],first:true,race:'row'},
 {tag:'wrong',local:[old],wrong:B,hold:'недоступен'},
 {tag:'legacy2',code:B,local:[en]},
 {tag:'freshOld',code:B,local:[],remote:[old],count:1},
 {tag:'canonical',local:[current]},
 {tag:'community',local:[shared],remote:[shared,current],count:1},
 {tag:'first',local:[],first:true,count:1},
 {tag:'deleted',local:[old],remote:[],ledger:[old],hold:'сверить'},
 {tag:'retained',local:[],ledger:[current],first:true,repeat:true},
 {tag:'sharedReceipt',local:[shared],ledger:[old],hold:'сверить'},
 {tag:'both',local:[old,current],hold:'сверить'},
 {tag:'multi',local:[en,old],hold:'сверить'},
 {tag:'otherOld',local:[sharedOld],hold:'сверить'},
 {tag:'failed',local:[],fail:true,hold:'обновить'},
 {tag:'incomplete',local:[],stale:true,hold:'обновить'},
 {tag:'changed',local:[],changed:true,refetch:true,hold:'изменилась'},
 {tag:'zero',local:[old],code:'4600494666612',name:name+' Zero Sugar',first:true}
];
(async()=>{
 for(const width of process.env.NARROW?[320]:[390]){
  const browser=width===320?await pw.webkit.launch():await pw.chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{for(const c of cases.filter(c=>!process.env.RESCAN_CASES||process.env.RESCAN_CASES.split(',').includes(c.tag)))await check(browser,width,c)}
  finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
