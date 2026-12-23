// Test-only browser CI. Real Playwright DOM/IndexedDB, synthetic loopback wire.
// No production network, account, writes or enabled application build.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const {once}=require('node:events');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),shots=process.env.UDTL_RECOVERY_ARTIFACTS;
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(fs.readFileSync(path.join(root,'index.html'))),'67a044901d9a870182df6895b81d32c26d8b227c6efb2f743aec7559fb822bf0');
if(shots)fs.mkdirSync(shots,{recursive:true});
const actor='staging-user',cap='c'.repeat(64),dbName='udtl-drafts-v1:'+actor,cat='Энергетики',key=cat+':adrenalinerush',zeroKey=key+'zerosugar';
const pack='04600494223013',alt='04600494694202',zero='04600494699481';
const entry='12345678-1234-4234-8234-123456789012',zeroEntry='12345678-1234-4234-8234-123456789013',publicEntry='12345678-1234-4234-8234-123456789014';
const first=Date.parse('2026-12-14T12:00:00Z'),zeroFirst=first+1000,now=first+86400000;
const draftId='drink:'+key;
const file=raw=>path.join(__dirname,'fixtures',raw+'.png');
const gate=()=>({entered:Promise.withResolvers(),release:Promise.withResolvers()});
async function waitGate(g,label){let timer;try{await Promise.race([g.entered.promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('gate timeout '+label)),15000)})])}finally{clearTimeout(timer)}}
function exactReplace(s,from,to){assert.equal(s.split(from).length,2,'hook must occur once: '+from);return s.replace(from,to)}
const adapter=`const mappedReviews=mappedWireTransport({
 actor:'staging-user',currentActor:()=>sessionUser,currentSession:()=>String(sessionVersion),
 send:async payload=>{const r=await fetch('/_journal/wire',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store'});return {status:r.status,body:await r.json()}},
 read:async()=>{const r=await fetch('/_journal/read',{cache:'no-store'});if(!r.ok)throw Error('fixture_read');return r.json()}
});`;
// Explicit TEST adapter only; this does not model a deployed seal endpoint.
// The standard constructor deliberately has no sealV1. The synthetic port
// consumes its own opaque reply and independently validates the exact old op.
function injectedAdapter(withSeal){
 if(!withSeal)return adapter;
 const begin='const mappedReviews=mappedWireTransport({';
 const end='});';
 assert(adapter.startsWith(begin)&&adapter.endsWith(end));
 const core=adapter.slice(begin.length,-end.length);
 return `const mappedReviews=(()=>{
  const standard=mappedWireTransport({`+core+`});
  const replies=new WeakMap();
  return {...standard,
   async sealV1(change){
    const session=sessionVersion,actor=sessionUser;
    if(actor!=='staging-user'||await standard.ensureProtocol()!==1||sessionUser!==actor||sessionVersion!==session)throw Error('test_seal_session');
    const exact=structuredClone(change),deadline=Date.now()+15000;
    const r=await fetch('/_journal/test-seal-v1',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({testOnly:true,change:exact}),cache:'no-store'});
    if(sessionUser!==actor||sessionVersion!==session||Date.now()>=deadline)throw Error('test_seal_session');
    const token=Object.freeze({});
    replies.set(token,{status:r.status,body:await r.json(),exact,session,actor,deadline});
    return token
   },
   async verifyReceipt(op,token){
    const response=replies.get(token);
    if(!response)return standard.verifyReceipt(op,token);
    replies.delete(token);
    const {status,body:j,exact,session,actor,deadline}=response;
    const alive=()=>sessionUser===actor&&sessionVersion===session&&Date.now()<deadline;
    if(!alive()||op.base.account!==actor||JSON.stringify(exact)!==JSON.stringify({request:op.request,...op.fields}))return null;
    const fingerprint=await standard.fingerprint(op);
    if(!alive()||status!==409||j?.actor!==actor||j.request!==op.request||j.fingerprint!==fingerprint||
       j.state!=='final-rejected'||j.error!=='review_hold'||j.reason!=='cancelled')return null;
    return {kind:'terminal',reason:'cancelled',account:actor,request:op.request,fingerprint,fields:structuredClone(op.fields)}
   }}
 })();`
}
async function database(p,action={op:'read'}){
 return p.evaluate(({name,action})=>new Promise((resolve,reject)=>{
  const req=indexedDB.open(name,1);
  req.onupgradeneeded=()=>{req.transaction.abort();reject(Error('expected existing account database'))};
  req.onerror=()=>reject(req.error);req.onsuccess=()=>{
   const db=req.result;let tx,read,result;
   try{tx=db.transaction('drafts',action.op==='read'?'readonly':'readwrite');const store=tx.objectStore('drafts');
    if(action.op==='read'){read=store.getAll();read.onsuccess=()=>{result=read.result}}
    else if(action.op==='put'){store.put(action.row)}
    else if(action.op==='delete'){store.delete(action.id)}
    else if(action.op==='deleteDraft'){store.delete(action.id);store.delete('photo:'+action.id)}
    else throw Error('bad test action');
    tx.oncomplete=()=>{db.close();if(action.op==='deleteDraft')localStorage.removeItem('udtl-rescue-141:staging-user');resolve(result)};
    tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error('transaction failed'))}
   }catch(e){db.close();reject(e)}
  }
 }),{name:dbName,action})
}
async function poll(p,fn,label){let value;const stop=Date.now()+15000;
 while(Date.now()<stop){value=fn(await database(p));if(value)return value;await new Promise(r=>setTimeout(r,80))}
 throw Error('IDB timeout '+label)
}
function operation(rows){const ops=rows.filter(r=>r.id.startsWith('operation74:'));assert(ops.length<=1);return ops[0]?.data}
const row=(id,author,name,grade,body,at,earned)=>({cat,name,grade,author,body,nick:'Тестовый автор',image:id,at,...(earned?{xpMeta:{first:earned,own:false,added:false,shared:false}}:{})});
function fixture(hasOwn){
 let rows=[row(publicEntry,'fixture-other','Adrenaline Rush','B','Общая карточка',first-1000,null),row(zeroEntry,'self','Adrenaline Rush Zero Sugar','B','Zero исходный',zeroFirst,zeroFirst)];
 if(hasOwn)rows.push(row(entry,'self','Adrenaline Rush','B','Исходный отзыв',first,first));
 let version=1,bodyVersion=hasOwn?1:0,own=hasOwn?entry:null;
 const decisions=new Map(),calls=[],errors=[],snapshots=[];
 const s={rows,calls,errors,snapshots,decisions,putMode:hasOwn?'commit-lost':'drop',receiptHidden:true,cancelGate:null,readGate:null,gateOnRecovery:false,sealCalls:[],loseSeal:false};
 s.setVersion=value=>{version=value};
 s.snapshot=()=>({entries20:structuredClone(rows),archive:[],identity:{nick:'Синтетический автор'},tasteVersion:1,tasteOptional:true,
  xpHistory:[],otherGrants:[],xpBonus:0,xpNow:now+bodyVersion*1000,photoCount:0,medalXP:0,
  reviewMap:{actor,protocol:1,bindings:[
   {key,pack,original:pack,version,revision:1,own,bodyVersion},
   {key,pack:alt,original:own?pack:alt,version,revision:2,own,bodyVersion},
   {key:zeroKey,pack:zero,original:zero,version:1,revision:1,own:zeroEntry,bodyVersion:1}] }});
 s.advance=()=>{assert.equal(own,entry);const r=rows.find(r=>r.image===entry);r.grade='S';r.body='Поздняя правка';r.at=now+5000;version=2;bodyVersion=3};
 const fingerprint=x=>sha(JSON.stringify([1,actor,x.request,x.pack,x.version,x.revision,x.expected,x.bodyVersion,x.grade,x.body,null]));
 s.testSeal=async r=>{
  const payload=r.request().postDataJSON();
  assert.deepEqual(Object.keys(payload).sort(),['change','testOnly']);assert.equal(payload.testOnly,true);
  const x=payload.change,fp=fingerprint(x);
  assert.deepEqual(Object.keys(x).sort(),['body','bodyVersion','expected','grade','pack','request','revision','version']);
  assert.equal(typeof x.body,'string');assert.notEqual(x.body,x.body.trim());assert(x.body.trim());
  const op=operation(await database(r.request().frame().page()));
  assert.equal(op.request,x.request);assert.deepEqual(op.fields,Object.fromEntries(Object.entries(x).filter(([k])=>k!=='request')));
  assert.equal(op.cancelRequested,true);assert.equal(op.cancelFingerprint,fp);
  s.sealCalls.push(structuredClone(x));
  const known=decisions.get(x.request);
  if(known&&known.body.fingerprint!==fp)return r.fulfill({status:409,json:{error:'request_conflict'}});
  if(!known)decisions.set(x.request,{status:409,body:{state:'final-rejected',actor,request:x.request,fingerprint:fp,error:'review_hold',reason:'cancelled'}});
  s.receiptHidden=false;
  if(s.loseSeal){s.loseSeal=false;return r.abort()}
  const settled=decisions.get(x.request);return r.fulfill({status:settled.status,json:settled.body})
 };
 s.wire=async(r)=>{
  const payload=r.request().postDataJSON();calls.push(structuredClone(payload));
  if(payload.op==='capabilities'){
   assert.deepEqual(payload,{op:'capabilities',protocol:1});
   return r.fulfill({json:{protocol:1,capability:cap,until:Date.now()+120000}})
  }
  assert.deepEqual(Object.keys(payload).sort(),['capability','change','op','protocol']);assert.equal(payload.protocol,1);assert.equal(payload.capability,cap);
  const x=payload.change;
  assert.deepEqual(Object.keys(x).sort(),['body','bodyVersion','expected','grade','pack','request','revision','version']);
  assert.match(x.request,/^[a-f0-9]{32}$/);assert([pack,alt,zero].includes(x.pack));
  const fp=fingerprint(x),known=decisions.get(x.request);
  if(known&&known.body.fingerprint!==fp)return r.fulfill({status:409,json:{error:'request_conflict'}});
  if(payload.op==='receipt')return s.receiptHidden||!known?r.fulfill({status:404,json:{error:'missing'}}):r.fulfill({status:known.status,json:known.body});
  if(payload.op==='put'){
   // Inspect the actual browser's durable IndexedDB while its fetch is pending.
   const op=operation(await database(r.request().frame().page()));
   assert.equal(op.request,x.request);assert.deepEqual(op.fields,Object.fromEntries(Object.entries(x).filter(([k])=>k!=='request')));assert.equal(op.status,'pending');
   assert.equal(calls.filter(c=>c.op==='put').length,1,'no repeat write');
   if(s.putMode==='drop'){assert.equal(x.expected,null);assert.equal(x.pack,pack);return r.abort()}
   assert.equal(x.expected,entry);assert.equal(x.pack,alt);assert.equal(x.revision,2);assert.equal(x.bodyVersion,1);
   const item=rows.find(row=>row.image===entry);assert(item);item.grade=x.grade;item.body=x.body;item.at=now+2000;bodyVersion=2;
   decisions.set(x.request,{status:200,body:{state:'confirmed',actor,request:x.request,fingerprint:fp,committed:{request:x.request,entry,code:pack,revision:1,scanRevision:2,first}}});
   return r.abort()
  }
  assert.equal(payload.op,'cancel');const op=operation(await database(r.request().frame().page()));
  assert.equal(op.request,x.request);assert.equal(op.cancelRequested,true);assert.equal(op.cancelFingerprint,fp);
  if(!known)decisions.set(x.request,{status:409,body:{state:'final-rejected',actor,request:x.request,fingerprint:fp,error:'review_hold',reason:'cancelled'}});
  s.receiptHidden=false;
  if(s.cancelGate){const g=s.cancelGate;s.cancelGate=null;g.entered.resolve();await g.release.promise;return r.abort()}
  const settled=decisions.get(x.request);return r.fulfill({status:settled.status,json:settled.body})
 };
 return s
}
// Test fixture diagnostics only. Track finite local stage POST lifecycles;
// never ignore an error or change Origin/CORS headers.
function stageTracker(c,s,url){
 const records=new Map(),pending=new Set(),stream=[],waiters=new Set();
 const notify=()=>{for(const resolve of waiters)resolve();waiters.clear()};
 const remaining=deadline=>Math.max(0,deadline-Date.now());
 async function event(deadline,label){
  const ms=remaining(deadline);if(!ms)throw Error('stage lifecycle timeout '+label);
  let fn,timer;
  try{await Promise.race([new Promise(resolve=>{fn=resolve;waiters.add(resolve)}),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('stage lifecycle timeout '+label)),ms)})])}
  finally{clearTimeout(timer);waiters.delete(fn)}
 }
 function track(req){
  const u=new URL(req.url());
  if(u.origin!==url||!['/_stage/fn','/_stage/rpc','/_journal/read'].includes(u.pathname))return;
  let name,op,frame;
  if(u.pathname==='/_journal/read'){name='projection';op='read'}
  else try{const x=req.postDataJSON();name=x?.name;op=x?.args?.op}catch{}
  try{const f=new URL(req.frame().url());frame=f.origin+f.pathname}catch{}
  const h=req.headers();
  const r={seq:stream.length+1,path:u.pathname,method:req.method(),name,op,origin:h.origin||null,
   fetchSite:h['sec-fetch-site']||null,frame:frame||null,status:null,acao:null,acac:null,ended:null};
  records.set(req,r);pending.add(req);stream.push(r);notify()
 }
 c.on('request',track);
 c.on('response',response=>{
  const r=records.get(response.request());if(!r)return;
  const h=response.headers();r.status=response.status();r.acao=h['access-control-allow-origin']||null;
  r.acac=h['access-control-allow-credentials']||null;
  r.redirect=!!h.location;notify()
 });
 function end(req,kind){const r=records.get(req);if(!r)return;
  r.ended=kind;if(kind==='failed')r.failure=req.failure()?.errorText||'unknown';pending.delete(req);notify()
 }
 c.on('requestfinished',req=>end(req,'finished'));c.on('requestfailed',req=>end(req,'failed'));
 function assertResponse(r,label){
  assert.equal(r.method,r.path==='/_journal/read'?'GET':'POST',label+' method');
  assert(!r.origin||r.origin===url,label+' origin '+r.origin);
  assert(r.fetchSite!=='cross-site',label+' fetch site '+r.fetchSite);
  assert.equal(r.ended,'finished',label+' lifecycle '+JSON.stringify(r));
  assert(r.status>=200&&r.status<300&&!r.redirect,label+' response '+JSON.stringify(r))
 }
 s.stageStream=stream;s.routeErrors=[];s.pageErrors=[];
 s.waitStage=async(name,op,after,label)=>{
  const deadline=Date.now()+15000;
  for(;;){
   const found=stream.find(r=>r.seq>after&&r.name===name&&r.op===op);
   if(found?.ended){assertResponse(found,label);return found}
   await event(deadline,label)
  }
 };
 s.drainStage=async(p,label)=>{
  const deadline=Date.now()+15000;
  let stable=0;
  // Only local stage RPC/function and projection reads are tracked. Two browser task
  // checkpoints with no new request allow chained register/metadata reads
  // to start; this is not networkidle and doesn't wait for periodic timers.
  while(stable<2){
   while(pending.size)await event(deadline,label);
   if(!remaining(deadline))throw Error('stage drain deadline '+label);
   const count=stream.length;
   let timer;
   try{await Promise.race([p.evaluate(()=>new Promise(resolve=>{
    const channel=new MessageChannel();
    channel.port1.onmessage=()=>{channel.port1.close();channel.port2.close();resolve()};
    channel.port2.postMessage(null)
   })),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('stage task checkpoint timeout '+label)),remaining(deadline))})])}
   finally{clearTimeout(timer)}
   stable=!pending.size&&stream.length===count?stable+1:0
  }
  assert.equal(pending.size,0,label+' pending');
 };
 s.assertStageComplete=async(p,label)=>{
  await s.drainStage(p,label);
  for(const r of stream)assertResponse(r,label+' #'+r.seq);
  console.log('VALIDATION_STAGE_COMPLETE',label,stream.length,stream.map(r=>r.name+':'+(r.op||'')).join(','))
 };
}

async function context(browser,url,width,theme,hasOwn,options={}){
 const c=await browser.newContext({viewport:{width,height:width===393?852:760},hasTouch:true,isMobile:true,colorScheme:theme,serviceWorkers:'block',reducedMotion:'reduce'});
 const s=fixture(hasOwn),dialogs=[];
 stageTracker(c,s,url);
 await c.route(/^https?:/,async r=>{
  const req=r.request(),u=new URL(req.url());
  try{
   if(u.origin!==url||/\.onnx$|\/ocr\//.test(u.pathname)){s.errors.push('external or OCR '+u.pathname);return r.abort()}
   if(u.pathname==='/_journal/probe')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Synthetic IDB peer</title>'});
   if(u.pathname==='/_journal/read'){
    assert.equal(req.method(),'GET');
    if(s.readGate){const g=s.readGate;s.readGate=null;g.entered.resolve();await g.release.promise}
    return r.fulfill({json:s.snapshot()})
   }
   if(u.pathname==='/_journal/wire')return await s.wire(r);
   if(u.pathname==='/_journal/test-seal-v1'){
    if(options.seal!==true){s.errors.push('unexpected synthetic seal route');return r.abort()}
    return await s.testSeal(r)
   }
   if(req.resourceType()==='document'&&u.pathname==='/'){
    const response=await r.fetch(),text=await response.text();
    const body=exactReplace(exactReplace(text,'const mappedReviews=null;',injectedAdapter(options.seal===true)),'onAuthStateChange(){}','onAuthStateChange(fn){window.testAuth=fn}');
    return r.fulfill({response,body})
   }
   if(u.pathname==='/_stage/fn'||u.pathname==='/_stage/rpc'){
    const {name,args}=req.postDataJSON();
    if(['save','suggest_review','verify','delete_review','delete','hide','submit_cover','replace_cover','contribute','correct','pin','publish','edit_existing'].includes(args?.op)||
       ['publish-rating','udtl_delete_review'].includes(name)){s.errors.push('write '+name+':'+args?.op);return r.abort()}
    if(name==='drink-barcode'&&['lookup','product'].includes(args?.op)){
     const code=String(args.code).padStart(14,'0');assert([pack,alt,zero].includes(code));
     return r.fulfill({json:{data:{drink:{name:code===zero?'Adrenaline Rush Zero Sugar':'Adrenaline Rush',cat,udtl:code}}}})
    }
    if(name==='drink-barcode'&&!['my_products'].includes(args?.op)){s.errors.push('unknown barcode operation '+args?.op);return r.abort()}
    if(args?.op==='photo'&&[entry,publicEntry,zeroEntry].includes(args.id||args.args?.id)){
     const jpg=fs.readFileSync(path.join(root,'art/catalogue/4600494223013.jpg')).toString('base64');
     return r.fulfill({json:{data:jpg}})
    }
   }
   return r.continue()
  }catch(e){
   let name,op;try{const x=req.postDataJSON();name=x?.name;op=x?.args?.op}catch{}
   s.routeErrors.push({path:u.pathname,method:req.method(),name,op,message:e.message,stack:e.stack});
   s.errors.push(e.message);await r.abort().catch(()=>{})
  }
 });
 async function page(probe=false){
  const p=await c.newPage();p.setDefaultTimeout(15000);
  p.on('pageerror',e=>{s.pageErrors.push({message:e.message,stack:e.stack});s.errors.push(e.message)});
  p.on('dialog',async d=>{
   dialogs.push(d.message());
   if(s.gateOnRecovery&&d.message().startsWith('Проверить предыдущую отправку')){s.gateOnRecovery=false;s.readGate=s.plannedReadGate}
   await d.accept()
  });
  await p.goto(url+(probe?'/_journal/probe':''));
  if(!probe){await p.locator('#launch').waitFor({state:'detached'});assert.equal(await p.locator('html').getAttribute('data-theme'),theme)}
  return p
 }
 return {c,s,page,dialogs}
}
async function openEditor(p,raw){
 await p.click('nav [data-tab="2"]');await p.click('.scan-start .scan-button');
 await p.setInputFiles('#scan-photo',file(raw));
 await p.locator('#edit').waitFor();await p.click('#edit');await p.locator('.editor textarea#body').waitFor()
}
async function edit(p,body,grade){
 await p.locator('#body').fill(body);
 await p.locator('[data-grade="'+grade+'"]').click();
}
async function capture(p,label,width,theme,engine){
 if(!shots)return;
 const name=engine.name()+'-'+width+'-'+theme+'-'+label+'.png',bytes=await p.screenshot({path:path.join(shots,name),animations:'disabled'});
 assert(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')));
 console.log('RECOVERY_CAPTURE',name,bytes.length,sha(bytes))
}
const panel=p=>p.locator('[data-mapped-recovery]');
async function cancelBefore(browser,url,engine,width,theme){
 const {c,s,page,dialogs}=await context(browser,url,width,theme,false);
 try{
  const p=await page();await openEditor(p,'4600494223013');
  assert.equal(await p.locator('#body').inputValue(),'');
  await edit(p,'Первый черновик','A');await p.click('#send');
  await panel(p).getByRole('button',{name:'Отменить предыдущую отправку'}).waitFor();
  const pending=await poll(p,rows=>operation(rows)?.status==='pending'&&operation(rows),'first pending');
  assert.equal(pending.base.own,null);assert.equal(pending.fields.body,'Первый черновик');assert.equal(pending.fields.pack,pack);
  await capture(p,'first-unknown',width,theme,engine);
  // A second actual page/context tab has a different card but same account DB.
  const second=await page();await openEditor(second,'4600494699481');await edit(second,'Другой напиток','C');
  const beforeSecond=s.calls.filter(c=>c.op==='receipt').length;await second.click('#send');
  await second.locator('#error').filter({hasText:/Изменения не подтверждены/}).waitFor();
  assert(s.calls.filter(c=>c.op==='receipt').length>beforeSecond,'second tab must reach journal receipt check');
  assert.equal(operation(await database(second)).request,pending.request);
  assert.equal(s.calls.filter(c=>c.op==='put').length,1);
  // Explicit discard while unknown must not erase the first draft.
  await p.locator('.draft-tools summary').click();await p.click('#clear-form');
  await p.locator('#error').filter({hasText:/Сначала проверь или отмени/}).waitFor();
  assert.equal((await database(p)).find(r=>r.id===draftId).data.body,'Первый черновик');
  // Simulate storage loss only in this test: journal remains after draft is gone.
  await p.click('nav [data-tab="2"]');await database(p,{op:'deleteDraft',id:draftId});await p.reload();
  await p.locator('#launch').waitFor({state:'detached'});await p.click('nav [data-tab="2"]');
  await panel(p).getByRole('button',{name:'Отменить предыдущую отправку'}).waitFor();
  assert.equal((await database(p)).some(r=>r.id===draftId),false);
  // Hold cancellation response after server fixture seals terminal; switch actor
  // before the response is lost. No old actor settlement may be written.
  const g=gate();s.cancelGate=g;
  await panel(p).getByRole('button',{name:'Отменить предыдущую отправку'}).click();
  try{
   await waitGate(g,'cancel actor switch');
   const inFlight=operation(await database(second));assert.equal(inFlight.request,pending.request);assert.equal(inFlight.cancelRequested,true);
   await p.evaluate(()=>window.testAuth('SIGNED_IN',{user:{id:'staging-participant'}}));
   await p.getByText('Аккаунт изменился. Обнови страницу.',{exact:true}).waitFor()
  }finally{g.release.resolve()}
  await second.reload();await second.locator('#launch').waitFor({state:'detached'});
  const settled=await poll(second,rows=>operation(rows)?.status==='final-rejected'&&operation(rows),'reload cancelled');
  assert.equal(settled.request,pending.request);assert.equal(settled.reason,'cancelled');
  await second.click('nav [data-tab="2"]');await panel(second).getByRole('button',{name:'Проверить отправку'}).click();
  await panel(second).getByText(/Предыдущая отправка отменена/).waitFor();
  assert.equal(s.calls.filter(c=>c.op==='put').length,1);assert.equal(s.calls.filter(c=>c.op==='cancel').length,1);
  assert(dialogs.some(t=>t.includes('Отменить отправку с кодом')));
  await capture(second,'cancelled-reload',width,theme,engine);
  assert.deepEqual(s.errors,[]);console.log('RECOVERY_CANCEL_BEFORE',engine.name(),width,theme)
 }finally{await c.close()}
}
async function committedAfter(browser,url,engine,width,theme){
 const {c,s,page,dialogs}=await context(browser,url,width,theme,true);
 try{
  const p=await page();await openEditor(p,'4600494694202');
  assert.equal(await p.locator('#body').inputValue(),'Исходный отзыв');
  await edit(p,'Мой черновик после записи','A');await p.click('#send');
  await panel(p).getByRole('button',{name:'Отменить предыдущую отправку'}).waitFor();
  const pending=await poll(p,rows=>operation(rows)?.status==='pending'&&operation(rows),'edit pending');
  assert.equal(pending.base.own,entry);assert.equal(pending.fields.pack,alt);assert.equal(pending.fields.expected,entry);
  s.advance();
  await panel(p).getByRole('button',{name:'Отменить предыдущую отправку'}).click();
  await panel(p).getByText(/Отзыв был сохранён/).waitFor();
  const committed=await poll(p,rows=>operation(rows)?.status==='confirmed'&&operation(rows),'historical receipt');
  assert.equal(committed.historical.entry,entry);assert.equal(committed.historical.first,first);assert.equal(committed.historical.scanRevision,2);
  await capture(p,'historical-confirmed',width,theme,engine);
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await openEditor(p,'4600494694202');
  assert.equal(await p.locator('#body').inputValue(),'Мой черновик после записи');
  const peer=await page(true);
  // Every recovery starts with an old error still visible. Its text is NOT
  // a barrier: wait for this attempt's new read, comparison and disabled
  // control cycle before restoring the independent tab's actual IDB record.
  const comparisonCount=()=>dialogs.filter(t=>t.startsWith('Сейчас в карточке')).length;
  async function diagnostic(label,error){
   const ui=await p.evaluate(()=>{
    const send=document.querySelector('#send'),draft=document.querySelector('.editor');
    return {error:document.querySelector('#error')?.textContent,disabled:send?.disabled,ariaBusy:send?.getAttribute('aria-busy'),
     draft:draft?.dataset.draft,body:document.querySelector('#body')?.value}
   }).catch(()=>({unavailable:true}));
   const idb=await database(peer).then(rows=>rows.filter(r=>r.id===draftId||r.id==='photo:'+draftId||r.id.startsWith('operation74:'))).catch(()=>[]);
   console.error('RECOVERY_ATTEMPT_FAILURE',JSON.stringify({engine:engine.name(),width,theme,label,ui,idb,
    dialogs:dialogs.slice(-6),wireOps:s.calls.map(c=>c.op),fixtureErrors:s.errors,reason:error.message}))
  }
  async function recoveryAttempt(label,mutate,expectation){
   const g=gate(),beforeDialogs=dialogs.length,beforeCompare=comparisonCount();
   const beforePut=s.calls.filter(c=>c.op==='put').length;
   s.plannedReadGate=g;s.gateOnRecovery=true;
   try{
    assert.equal(await p.locator('#send').isDisabled(),false,'previous attempt must finish');
    await p.click('#send');
    try{
     await waitGate(g,'draft comparison '+label);
     assert.equal(await p.locator('#send').isDisabled(),true,'this attempt is waiting for its own read');
     assert.equal(dialogs.length,beforeDialogs+1,'exact new receipt-check confirmation');
     assert.match(dialogs.at(-1),/^Проверить предыдущую отправку/);
     await mutate()
    }finally{g.release.resolve()}
    // The test observed this attempt's disabled state above. Re-enabled (or
    // newly rendered) send means its own finally ran; old error text cannot
    // satisfy the barrier. No extra timeout, retries or sleeps.
    await p.waitForFunction(()=>{const send=document.querySelector('#send');return send&&!send.disabled&&!send.hasAttribute('aria-busy')});
    assert.equal(comparisonCount(),beforeCompare+1,'this attempt must show the fresh comparison');
    assert.equal(dialogs.length,beforeDialogs+2,'exact receipt check and comparison');
    assert.match(dialogs.at(-1),/Поздняя правка/);assert.match(dialogs.at(-1),/Мой черновик после записи/);
    const error=await p.locator('#error').textContent();assert.match(error,expectation,label+' result');
    assert.equal(s.calls.filter(c=>c.op==='put').length,beforePut,label+' must not submit');
    console.log('RECOVERY_ATTEMPT',engine.name(),width,theme,label,'COMPLETE')
   }catch(error){g.release.resolve();await diagnostic(label,error);throw error}
  }
  for(const kind of ['draft','photo']){
   let old;
   await recoveryAttempt(kind,async()=>{
    old=(await database(peer)).find(r=>r.id===draftId);assert(old);
    assert.equal(old.data.reviewBase.bodyVersion,1);
    if(kind==='draft')await database(peer,{op:'put',row:{...old,data:{...old.data,body:'Другой черновик во второй вкладке'}}});
    else await database(peer,{op:'put',row:{id:'photo:'+draftId,at:Date.now(),data:publicEntry}})
   },/Предыдущая отправка подтверждена\. Не удалось сверить/);
   const current=await database(peer),held=current.find(r=>r.id===draftId);
   assert.equal(held.data.reviewBase.bodyVersion,1,'held rebase must not advance draft');
   assert.equal(operation(current).historical.entry,entry);
   if(kind==='draft'){
    assert.equal(held.data.body,'Другой черновик во второй вкладке');
    await database(peer,{op:'put',row:old});
    assert.deepEqual((await database(peer)).find(r=>r.id===draftId),old)
   }else{
    assert.deepEqual(held,old,'photo conflict must not rewrite draft metadata');
    assert.equal(current.find(r=>r.id==='photo:'+draftId).data,publicEntry);
    await database(peer,{op:'delete',id:'photo:'+draftId});
    assert.equal((await database(peer)).some(r=>r.id==='photo:'+draftId),false)
   }
  }
  // Final, separately gated attempt with uncontested persisted draft. No
  // blind retry if it holds; log the actual result and fail immediately.
  await recoveryAttempt('uncontested',async()=>{
   const rows=await database(peer),old=rows.find(r=>r.id===draftId);assert(old);
   assert.equal(old.data.body,'Мой черновик после записи');assert.equal(old.data.reviewBase.bodyVersion,1);
   assert.equal(rows.some(r=>r.id==='photo:'+draftId),false)
  },/Черновик сохранён\. Проверь текст и оценку; ничего не отправлено/);
  const rebased=await poll(peer,rows=>{const d=rows.find(r=>r.id===draftId)?.data;return d?.reviewBase?.bodyVersion===3&&d},'rebase saved');
  assert.equal(rebased.body,'Мой черновик после записи');assert.equal(rebased.reviewBase.version,2);
  assert.equal((await database(peer)).some(r=>r.id==='photo:'+draftId),false);
  assert.equal(operation(await database(peer)).historical.entry,entry);
  assert.equal(s.snapshot().entries20.find(r=>r.image===entry).body,'Поздняя правка');
  assert.equal(s.snapshot().entries20.find(r=>r.image===entry).xpMeta.first,first);
  assert.equal(s.calls.filter(c=>c.op==='put').length,1);assert.equal(s.calls.filter(c=>c.op==='cancel').length,1);
  assert(dialogs.some(t=>t.includes('Сейчас в карточке')&&t.includes('Поздняя правка')&&t.includes('Мой черновик после записи')));
  await capture(p,'rebased-draft',width,theme,engine);
  assert.deepEqual(s.errors,[]);console.log('RECOVERY_COMMITTED',engine.name(),width,theme)
 }finally{await c.close()}
}
module.exports={chromium,webkit,createStage,context,openEditor,edit,database,poll,operation,panel,actor,pack,alt,entry,first,draftId,sha};
if(require.main===module)(async()=>{
 const server=await createStage();server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  const url='http://127.0.0.1:'+server.address().port;
  for(const engine of [chromium,webkit]){
   const browser=await engine.launch({executablePath:engine===chromium?process.env.CHROMIUM_PATH:undefined});
   try{
    for(const width of [320,393])for(const theme of ['light','dark']){
     await cancelBefore(browser,url,engine,width,theme);
     await committedAfter(browser,url,engine,width,theme);
     console.log('RECOVERY_PASS',engine.name(),width,theme)
    }
   }finally{await browser.close()}
  }
 }finally{server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
