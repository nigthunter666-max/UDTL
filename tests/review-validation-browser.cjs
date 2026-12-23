// Test-only actual DOM/IndexedDB checks for v1 validation and historical padded
// operations. Both normal route and opt-in seal route are synthetic loopback.
const {chromium,webkit,createStage,context,openEditor,edit,database,poll,operation,panel,actor,alt,entry,first,draftId,sha}=require('./review-recovery-browser.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {once}=require('node:events');
const shots=process.env.UDTL_VALIDATION_ARTIFACTS;
if(shots)fs.mkdirSync(shots,{recursive:true});
const raw='  е\u0308 🍋\nЯркий вкус\u00a0',corrected=raw.trim(),legacyRequest='a'.repeat(32);
const units=s=>Array.from({length:s.length},(_,i)=>s.charCodeAt(i));
const fp=op=>{const x=op.fields;return sha(JSON.stringify([1,actor,op.request,x.pack,x.version,x.revision,x.expected,x.bodyVersion,x.grade,x.body,null]))};
const wirePut=s=>s.calls.filter(c=>c.op==='put');
const wireCancel=s=>s.calls.filter(c=>c.op==='cancel');
const receipts=s=>s.calls.filter(c=>c.op==='receipt');
async function capture(p,label,width,theme,engine){
 if(!shots)return;
 const name=engine.name()+'-'+width+'-'+theme+'-'+label+'.png',bytes=await p.screenshot({path:path.join(shots,name),animations:'disabled'});
 assert(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')));
 console.log('VALIDATION_CAPTURE',name,bytes.length,sha(bytes))
}
async function diagnose(p,s,label,width,theme,engine,error){
 const ui=p?await p.evaluate(()=>{const b=document.querySelector('#body');return {error:document.querySelector('#error')?.textContent,
  recovery:document.querySelector('[data-mapped-recovery]')?.textContent,bodyUnits:b&&Array.from({length:b.value.length},(_,i)=>b.value.charCodeAt(i)),
  activeTab:document.querySelector('nav [aria-current="page"]')?.dataset.tab,heading:document.querySelector('main h1')?.textContent,
  disabled:document.querySelector('#send')?.disabled}}).catch(()=>null):null;
 const idb=p?await database(p).then(rows=>rows.filter(r=>r.id===draftId||r.id.startsWith('operation74:'))).catch(()=>[]):[];
 console.error('VALIDATION_FAILURE',JSON.stringify({label,engine:engine.name(),width,theme,ui,idb,wireOps:s.calls.map(c=>c.op),sealCalls:s.sealCalls.length,
  fixtureErrors:s.errors,pageErrors:s.pageErrors,routeErrors:s.routeErrors,stageStream:s.stageStream,reason:error.message}))
}
async function validationEditor(p,s,raw){
 await s.drainStage(p,'before editor '+raw);
 const after=s.stageStream.length,already=await p.locator('nav [data-tab="2"][aria-current="page"]').count();
 await openEditor(p,raw);
 if(!already)await s.waitStage('drink-barcode','my_products',after,'scanner account read');
 await s.drainStage(p,'editor opened '+raw)
}
async function heldInput(browser,url,engine,width,theme){
 const {c,s,page}=await context(browser,url,width,theme,false);
 let p;try{
  p=await page();await validationEditor(p,s,'4600494223013');
  await edit(p,raw,'A');await p.click('#send');
  await p.locator('#error').filter({hasText:/Убери пробелы в начале и конце отзыва/}).waitFor();
  assert.equal(await p.locator('#body').inputValue(),raw);
  const padded=await poll(p,rows=>{const r=rows.find(r=>r.id===draftId)?.data;return r?.body===raw&&r},'padded draft');
  assert.equal(padded.grade,'A');assert.equal(operation(await database(p)),undefined);
  assert.equal(s.calls.length,0,'invalid input before protocol negotiation');
  // Set a lone UTF-16 high surrogate using actual textarea DOM, not a
  // Playwright string serialized across transports. Compare code units.
  await p.evaluate(()=>{const e=document.querySelector('#body');e.value='А'+String.fromCharCode(0xd800)+'Б';e.dispatchEvent(new Event('input',{bubbles:true}))});
  assert.deepEqual(await p.locator('#body').evaluate(e=>Array.from({length:e.value.length},(_,i)=>e.value.charCodeAt(i))),[1040,55296,1041]);
  await p.click('#send');await p.locator('#error').filter({hasText:/без повреждённых знаков/}).waitFor();
  const invalid=await poll(p,rows=>{const d=rows.find(r=>r.id===draftId)?.data;return d&&d.body.charCodeAt(1)===55296&&d},'lone surrogate draft');
  assert.deepEqual(units(invalid.body),[1040,55296,1041]);
  assert.deepEqual(await p.locator('#body').evaluate(e=>Array.from({length:e.value.length},(_,i)=>e.value.charCodeAt(i))),[1040,55296,1041]);
  assert.equal(operation(await database(p)),undefined);assert.equal(s.calls.length,0);
  await s.assertStageComplete(p,'input '+engine.name()+' '+width+' '+theme);assert.deepEqual(s.errors,[]);await capture(p,'invalid-input-held',width,theme,engine);
  console.log('VALIDATION_INPUT',engine.name(),width,theme)
 }catch(error){await diagnose(p,s,'heldInput',width,theme,engine,error);throw error}finally{await c.close()}
}
async function heldVersion(browser,url,engine,width,theme){
 const {c,s,page}=await context(browser,url,width,theme,false);
 let p;try{
  s.setVersion(2147483648);
  p=await page();await validationEditor(p,s,'4600494223013');
  await edit(p,corrected,'A');await p.click('#send');
  await p.locator('#error').filter({hasText:/Изменения не подтверждены/}).waitFor();
  const d=await poll(p,rows=>{const v=rows.find(r=>r.id===draftId)?.data;return v?.body===corrected&&v},'invalid version draft');
  // The actual editor accepted the current binding into its draft; the strict
  // wire validator must prevent the later journal/capability attempt.
  assert.equal(d.reviewBase.version,2147483648);assert.equal(operation(await database(p)),undefined);
  assert.equal(await p.locator('#body').inputValue(),corrected);assert.equal(s.calls.length,0);
  await s.assertStageComplete(p,'version '+engine.name()+' '+width+' '+theme);assert.deepEqual(s.errors,[]);await capture(p,'invalid-version-held',width,theme,engine);
  console.log('VALIDATION_VERSION',engine.name(),width,theme)
 }catch(error){await diagnose(p,s,'heldVersion',width,theme,engine,error);throw error}finally{await c.close()}
}
async function seedLegacy(p,s){
 await validationEditor(p,s,'4600494694202');
 await edit(p,raw,'A');await p.click('#send');
 await p.locator('#error').filter({hasText:/Убери пробелы в начале и конце отзыва/}).waitFor();
 const saved=await poll(p,rows=>{const r=rows.find(r=>r.id===draftId)?.data;return r?.body===raw&&r},'legacy raw draft');
 assert.equal(saved.reviewBase.pack,alt);assert.equal(saved.reviewBase.own,entry);
 assert.equal(operation(await database(p)),undefined);assert.equal(s.calls.length,0);
 // Test fixture simulates bytes persisted by the older v1 client. No real
 // account or app operation is modified. Old protocol field was absent.
 const old={request:legacyRequest,base:saved.reviewBase,fields:{pack:saved.reviewBase.pack,version:saved.reviewBase.version,
  revision:saved.reviewBase.revision,expected:saved.reviewBase.own,bodyVersion:saved.reviewBase.bodyVersion,grade:saved.grade,body:saved.body},status:'pending'};
 await database(p,{op:'put',row:{id:'operation74:account',at:Date.now(),data:old}});
 assert.deepEqual(operation(await database(p)),old);
 return {old,saved}
}
async function showPanel(p,s){
 // The active scanner tab intentionally does not replace an editor (visit
 // short-circuits page===2). Enter it from home, not by clicking active tab.
 await s.drainStage(p,'before home transition');
 let after=s.stageStream.length;
 await p.click('nav [data-tab="0"]');
 await p.locator('nav [data-tab="0"][aria-current="page"]').waitFor();
 await s.waitStage('drink-duplicates','links',after,'home catalogue links');
 await s.drainStage(p,'home complete');
 after=s.stageStream.length;
 await p.click('nav [data-tab="2"]');
 await p.locator('h1').filter({hasText:/^Добавить оценку$/}).waitFor();
 await s.waitStage('drink-barcode','my_products',after,'scanner account proposals');
 await panel(p).getByRole('button',{name:'Проверить отправку'}).waitFor();
 await s.drainStage(p,'scanner complete')
}
async function reloadLegacy(p,s,old){
 // A legacy operation pre-exists the new app session. Simulate an actual
 // cold reload after seeding the exact old record, and observe the NEW
 // startup receipt before explicit panel actions. Missing remains unknown.
 assert.deepEqual(operation(await database(p)),old);
 const prior=receipts(s).length;
 await s.drainStage(p,'before cold legacy reload');
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await p.locator('nav [data-tab="0"][aria-current="page"]').waitFor();
 const stop=Date.now()+15000;
 while(receipts(s).length===prior&&Date.now()<stop)await new Promise(r=>setTimeout(r,80));
 assert(receipts(s).length>prior,'cold startup must check exact legacy receipt');
 assertRawReceipt(s,old);
 const stored=await database(p);
 assert.deepEqual(operation(stored),old);
 const d=stored.find(r=>r.id===draftId)?.data;
 assert.equal(d?.body,raw);assert.deepEqual(d.reviewBase,old.base);
 assert.equal(wirePut(s).length,0);assert.equal(wireCancel(s).length,0);assert.equal(s.sealCalls.length,0);
 await showPanel(p,s)
}
function assertRawReceipt(s,old){
 assert(receipts(s).some(c=>c.change.request===old.request&&JSON.stringify(c.change)===JSON.stringify({request:old.request,...old.fields})));
 for(const c of receipts(s).filter(c=>c.change.request===old.request))assert.deepEqual(c.change,{request:old.request,...old.fields})
}
async function legacyHold(browser,url,engine,width,theme){
 const {c,s,page,dialogs}=await context(browser,url,width,theme,true);
 let p;try{
  p=await page();const {old}=await seedLegacy(p,s);await reloadLegacy(p,s,old);
  await panel(p).getByRole('button',{name:'Проверить отправку'}).click();
  await panel(p).getByText(/Результат пока не подтверждён/).waitFor();
  assertRawReceipt(s,old);assert.deepEqual(operation(await database(p)),old);
  await panel(p).getByRole('button',{name:'Отменить предыдущую отправку'}).click();
  await panel(p).getByText(/Для старой отправки нужна отдельная проверка/).waitFor();
  assert(dialogs.some(d=>d.includes('Отменить отправку с кодом')));
  assert.equal(s.sealCalls.length,0);assert.equal(wireCancel(s).length,0);assert.equal(wirePut(s).length,0);
  assert.deepEqual(operation(await database(p)),old);
  await reloadLegacy(p,s,old);
  // A corrected local draft is not permission to replace an unknown old op.
  await validationEditor(p,s,'4600494694202');assert.equal(await p.locator('#body').inputValue(),raw);
  await edit(p,corrected,'A');const before=receipts(s).length;await p.click('#send');
  await p.locator('#error').filter({hasText:/Изменения не подтверждены/}).waitFor();
  assert(receipts(s).length>before,'corrected form must check old exact receipt');
  assertRawReceipt(s,old);assert.deepEqual(operation(await database(p)),old);
  assert.equal((await database(p)).find(r=>r.id===draftId).data.body,corrected);
  assert.equal(wirePut(s).length,0);assert.equal(wireCancel(s).length,0);assert.equal(s.sealCalls.length,0);
  // From a still-open editor, test the actual in-session home→scanner route
  // without a reload. Recovery must remain accessible even after local text
  // was corrected, while the old wire payload remains raw and immutable.
  await showPanel(p,s);
  await panel(p).getByRole('button',{name:'Проверить отправку'}).click();
  await panel(p).getByText(/Результат пока не подтверждён/).waitFor();
  assert.deepEqual(operation(await database(p)),old);assertRawReceipt(s,old);
  assert.equal((await database(p)).find(r=>r.id===draftId).data.body,corrected);
  assert.equal(wirePut(s).length,0);assert.equal(wireCancel(s).length,0);assert.equal(s.sealCalls.length,0);
  console.log('VALIDATION_LEGACY_ROUTE',engine.name(),width,theme,'cold+tab-entry');
  await s.assertStageComplete(p,'legacyHold '+engine.name()+' '+width+' '+theme);assert.deepEqual(s.errors,[]);await capture(p,'legacy-unknown-held',width,theme,engine);
  console.log('VALIDATION_LEGACY_HOLD',engine.name(),width,theme)
 }catch(error){await diagnose(p,s,'legacyHold',width,theme,engine,error);throw error}finally{await c.close()}
}
async function legacySeal(browser,url,engine,width,theme){
 const {c,s,page,dialogs}=await context(browser,url,width,theme,true,{seal:true});
 let p;try{
  p=await page();const {old}=await seedLegacy(p,s);await reloadLegacy(p,s,old);
  await panel(p).getByRole('button',{name:'Проверить отправку'}).click();
  await panel(p).getByText(/Результат пока не подтверждён/).waitFor();
  assert.equal(s.sealCalls.length,0);assertRawReceipt(s,old);
  // Both direct terminal response and lost response (read-only recovery).
  s.loseSeal=theme==='dark';
  await panel(p).getByRole('button',{name:'Отменить предыдущую отправку'}).click();
  await panel(p).getByText(/Предыдущая отправка отменена/).waitFor();
  const terminal=await poll(p,rows=>operation(rows)?.status==='final-rejected'&&operation(rows),'sealed legacy');
  assert.equal(terminal.request,old.request);assert.deepEqual(terminal.fields,old.fields);
  assert.equal(terminal.fingerprint,fp(old));assert.equal(terminal.cancelFingerprint,fp(old));assert.equal(terminal.cancelRequested,true);
  assert.equal(terminal.reason,'cancelled');assert.equal(s.sealCalls.length,1);assert.deepEqual(s.sealCalls[0],{request:old.request,...old.fields});
  assert.equal(wireCancel(s).length,0);assert.equal(wirePut(s).length,0);
  assert(dialogs.some(d=>d.includes('Отменить отправку с кодом')));
  const beforeReload=receipts(s).length;
  await s.drainStage(p,'before terminal reload');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await p.locator('nav [data-tab="0"][aria-current="page"]').waitFor();
  const stop=Date.now()+15000;
  while(receipts(s).length===beforeReload&&Date.now()<stop)await new Promise(r=>setTimeout(r,80));
  assert(receipts(s).length>beforeReload,'cold terminal receipt');assertRawReceipt(s,old);
  await showPanel(p,s);
  const reopened=operation(await database(p));
  assert.equal(reopened.request,old.request);assert.equal(reopened.status,'final-rejected');
  assert.deepEqual(reopened.fields,old.fields);assert.equal(reopened.fingerprint,fp(old));
  assert.equal(s.sealCalls.length,1);assert.equal(wirePut(s).length,0);assert.equal(wireCancel(s).length,0);
  await validationEditor(p,s,'4600494694202');
  assert.equal(await p.locator('#body').inputValue(),raw);await edit(p,corrected,'A');
  await p.click('#send');
  const confirmed=await poll(p,rows=>{const o=operation(rows);return o?.status==='confirmed'&&o.request!==old.request&&o},'new valid request');
  assert.equal(confirmed.protocol,1);assert.equal(confirmed.fields.body,corrected);
  assert.equal(confirmed.historical.entry,entry);assert.equal(confirmed.historical.first,first);
  assert.equal(wirePut(s).length,1);assert.equal(wirePut(s)[0].change.request,confirmed.request);
  assert.equal(wirePut(s)[0].change.body,corrected);
  assert.equal(s.decisions.get(old.request).body.reason,'cancelled');
  assert.equal(s.decisions.get(old.request).body.fingerprint,fp(old));
  assert.equal(s.snapshot().entries20.find(r=>r.image===entry).body,corrected);
  assert.equal(s.snapshot().entries20.find(r=>r.image===entry).xpMeta.first,first);
  assert.equal(s.sealCalls.length,1);assert.equal(wireCancel(s).length,0);
  await p.locator('#toast').filter({hasText:/Отзыв сохранён/}).waitFor();
  await s.assertStageComplete(p,'legacySeal '+engine.name()+' '+width+' '+theme);assert.deepEqual(s.errors,[]);await capture(p,'legacy-new-key-confirmed',width,theme,engine);
  console.log('VALIDATION_LEGACY_SEAL',engine.name(),width,theme,theme==='dark'?'lost-reply':'direct')
 }catch(error){await diagnose(p,s,'legacySeal',width,theme,engine,error);throw error}finally{await c.close()}
}
// createStage has a process-local 30-session cap and an 8-hour idle expiry.
// Four fresh browser contexts per group need four independent test sessions;
// 8 groups on one stage exhaust it. Keep the real cap, and preserve the same
// stage/origin throughout each group's cold reload and two-tab scenarios.
async function withGroupStage(group,run){
 const server=await createStage();
 try{
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const address=server.address();assert.equal(address.address,'127.0.0.1');assert(address.port>0);
  const url='http://127.0.0.1:'+address.port;
  console.log('VALIDATION_STAGE_START',group,address.port);
  await run(url);
 }finally{
  if(server.listening){
   const closed=new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
   server.closeAllConnections();await closed
  }
  assert.equal(server.listening,false);
  assert.equal(server.address(),null);
  console.log('VALIDATION_STAGE_CLOSED',group)
 }
}
(async()=>{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch({executablePath:engine===chromium?process.env.CHROMIUM_PATH:undefined});
  try{
   for(const width of [320,393])for(const theme of ['light','dark']){
    const group=engine.name()+'-'+width+'-'+theme;
    await withGroupStage(group,async url=>{
     await heldInput(browser,url,engine,width,theme);
     await heldVersion(browser,url,engine,width,theme);
     await legacyHold(browser,url,engine,width,theme);
     await legacySeal(browser,url,engine,width,theme)
    });
    console.log('VALIDATION_PASS',engine.name(),width,theme)
   }
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
