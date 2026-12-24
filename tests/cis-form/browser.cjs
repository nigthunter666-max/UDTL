// Browser-only CIS metadata lab, never deploy/enable the app.
const {chromium,webkit}=require('playwright');
const {createStage}=require('../../tools/staging.cjs');
const {once}=require('node:events');
const {createHash}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const root=path.resolve(__dirname,'../..'),shots=process.env.UDTL_CIS_ARTIFACTS;
const sha=x=>createHash('sha256').update(x).digest('hex');
const rows=require('../cis74/drafts.json'),held=['4810014020750','4780051070400','4810093012271','4660128251140','4650069362715','4789999999996'];
const representative=rows.find(r=>r.code==='04780051070127'),key='udtl-proposal-v1:staging-user:'+representative.code;
const source=fs.readFileSync(path.join(root,'index.html'),'utf8'),baseSHA='67a044901d9a870182df6895b81d32c26d8b227c6efb2f743aec7559fb822bf0',enabledSHA='931503b09420e3b059fd3f139b78cc5fa085e238142e6b74d9fd76b6bd2e07f9';
assert.equal(sha(source),baseSHA);assert.equal(sha(fs.readFileSync(path.join(root,'tests/cis74/drafts.json'))),'4081ed1aa4d74fed9ab4d123a18e6123ca21e881b25fe570dbabf7e8b6c99c62');
assert.equal(sha(fs.readFileSync(path.join(root,'supabase/functions/drink-barcode/catalogue.json'))),'6fc3ae2e5b5f5f67eaa22e1f5d02b8bd65bbf4191d0e3b070e71b550ae1f1a14');
if(shots)fs.mkdirSync(shots,{recursive:true});
const exact=(s,a,b)=>{assert.equal(s.split(a).length,2,'hook/hunk not unique: '+a.slice(0,100));return s.replace(a,()=>b)};
function hunks(base,enabled){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cis-overlay-'));
 try{
  const a=path.join(tmp,'base'),b=path.join(tmp,'enabled');fs.writeFileSync(a,base);fs.writeFileSync(b,enabled);
  const x=spawnSync('git',['diff','--no-index','--no-color','--unified=3',a,b],{encoding:'utf8',maxBuffer:2e6});assert.equal(x.status,1,x.stderr);
  const result=[];let h;
  for(const l of x.stdout.split('\n')){
   if(l.startsWith('@@ ')){h={from:[],to:[]};result.push(h);continue}
   if(!h||![' ','+','-'].includes(l[0]))continue;
   if(l[0]!=='+' )h.from.push(l.slice(1));if(l[0]!=='-')h.to.push(l.slice(1))
  }
  const pairs=result.map(h=>[h.from.join('\n')+'\n',h.to.join('\n')+'\n']);assert(pairs.length>0);
  assert.equal(pairs.reduce((s,[a,b])=>exact(s,a,b),base),enabled);
  return pairs
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
function stageTracker(c,s,url){
 const records=new Map(),pending=new Set(),stream=[],workerStream=[],waiters=new Set();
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
  if(u.origin!==url)return;
  const workerAsset=['/scanner/catalogue.mjs','/scanner/labels130.mjs','/supabase/functions/profile-style/brands121.mjs','/supabase/functions/profile-style/energy121.mjs','/supabase/functions/drink-barcode/catalogue.json'].includes(u.pathname);
  if(!workerAsset&&!['/_stage/fn','/_stage/rpc','/_journal/read'].includes(u.pathname))return;
  let name,op,frame;
  if(workerAsset){name='catalogue-worker';op='asset'}
  else if(u.pathname==='/_journal/read'){name='projection';op='read'}
  else try{const x=req.postDataJSON();name=x?.name;op=x?.args?.op}catch{}
  try{const f=new URL(req.frame().url());frame=f.origin+f.pathname}catch{}
  const h=req.headers();
  const target=workerAsset?workerStream:stream;
  const r={seq:target.length+1,path:u.pathname,method:req.method(),name,op,origin:h.origin||null,
   fetchSite:h['sec-fetch-site']||null,frame:frame||null,status:null,acao:null,acac:null,ended:null};
  records.set(req,r);pending.add(req);target.push(r);notify()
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
  assert.equal(r.method,r.path==='/_journal/read'||r.name==='catalogue-worker'?'GET':'POST',label+' method');
  assert(!r.origin||r.origin===url,label+' origin '+r.origin);
  assert(r.fetchSite!=='cross-site',label+' fetch site '+r.fetchSite);
  assert.equal(r.ended,'finished',label+' lifecycle '+JSON.stringify(r));
  assert(r.status>=200&&r.status<300&&!r.redirect,label+' response '+JSON.stringify(r))
 }
 s.stageStream=stream;s.workerStream=workerStream;s.routeErrors=[];s.pageErrors=[];s.comparisons=[];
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
   const count=stream.length+workerStream.length;
   let timer;
   try{await Promise.race([p.evaluate(()=>new Promise(resolve=>{
    const channel=new MessageChannel();
    channel.port1.onmessage=()=>{channel.port1.close();channel.port2.close();resolve()};
    channel.port2.postMessage(null)
   })),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('stage task checkpoint timeout '+label)),remaining(deadline))})])}
   finally{clearTimeout(timer)}
   stable=!pending.size&&stream.length+workerStream.length===count?stable+1:0
  }
  assert.equal(pending.size,0,label+' pending');
 };
 s.assertStageComplete=async(p,label)=>{
  await s.drainStage(p,label);
  for(const r of stream)assertResponse(r,label+' #'+r.seq);
  for(const r of workerStream)assertResponse(r,label+' worker #'+r.seq);
  console.log('CIS_WORKER_STREAM',label,workerStream.length,workerStream.map(r=>r.path+':'+r.status+':'+r.ended).join(','));
  console.log('CIS_STAGE_COMPLETE',label,stream.length,stream.map(r=>r.name+':'+(r.op||'')).join(','))
 };
}


const knownEntry='12345678-1234-4234-8234-123456789012',first=Date.parse('2026-12-14T12:00:00Z');
const knownSnapshot={entries20:[{cat:'Вода',name:'Источник',grade:'A',author:'self',body:'Исходный отзыв',nick:'Тестовый автор',image:knownEntry,at:first,xpMeta:{first,own:false,added:false,shared:false}}],archive:[],identity:{nick:'Тестовый автор'},tasteVersion:1,tasteOptional:true,xpHistory:[],otherGrants:[],xpBonus:0,xpNow:first+86400000,photoCount:0,medalXP:0};
const isMetadata=code=>rows.some(r=>r.code===String(code).padStart(14,'0'));
const panel=p=>p.locator('#package-request'),name=p=>panel(p).locator('[name=suggestion]'),cat=p=>panel(p).locator('select'),send=p=>panel(p).locator('button.primary');
const apply=p=>panel(p).getByRole('button',{name:'Совпадает с упаковкой — подставить'}),verify=p=>panel(p).getByRole('button',{name:'Название и категория сверены'});
const rawDraft=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const allDrafts=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('udtl-proposal-v1:')).sort().map(k=>[k,localStorage.getItem(k)])));
async function ready(p,state){await p.waitForFunction(flag=>document.querySelector('#package-request button.primary')?.disabled===flag,state)}
async function capture(p,label,group){
 if(!shots)return;
 const n=group+'-'+label+'.png',bytes=await p.screenshot({path:path.join(shots,n),animations:'disabled'});
 assert(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')));console.log('CIS_CAPTURE',n,bytes.length,sha(bytes))
}
async function createContext(browser,url,width,theme,pairs,{enabled=true,known=false}={}){
 const c=await browser.newContext({viewport:{width,height:width===393?852:760},hasTouch:true,isMobile:true,colorScheme:theme,serviceWorkers:'block',reducedMotion:'reduce'});
 const s={errors:[],operations:[],submits:[],allowSubmit:null};stageTracker(c,s,url);
 await c.route(/^https?:/,async route=>{
  const req=route.request(),u=new URL(req.url());
  try{
   assert.equal(u.origin,url,'external origin');assert(!/\.onnx$|\/ocr\//.test(u.pathname),'unexpected OCR');
   if(req.resourceType()==='document'&&u.pathname==='/'){
    const response=await route.fetch();let html=await response.text();
    assert(html.includes('const mappedReviews=null;'));
    if(enabled)for(const [a,b] of pairs)html=exact(html,a,b);
    else assert(!html.includes('function metadata74(code)'));
    html=exact(html,'onAuthStateChange(){}','onAuthStateChange(fn){window.testAuth=fn}');
    const hook='function openScanner({proposal,expected,selection,origin,draftId,lookupCode,category,catalogue,onLabel,resume}={}){';
    html=exact(html,hook,'window.testCisScan=code=>openScanner({lookupCode:code});\nwindow.testCisResume=code=>openScanner({resume:proposalDrafts.get(proposalCode(code))});\nwindow.testCisProjection=()=>({entries:state.entries20.map(({name,cat,grade,body,at,image,xpMeta})=>({name,cat,grade,body,at,image,xpMeta})),xpHistory:state.xpHistory});\n'+hook);
    // Observe the *actual* deferred name/category comparison in the fixture.
    // These hooks only record state; they do not start, finish, delay, or
    // alter the worker, its requests, fallback, result, or error.
    html=exact(html,'let matchTimer,matchWorker,matchId=0,pendingCheck,finishCheck;',
     'let matchTimer,matchWorker,matchId=0,pendingCheck,finishCheck;\n let testCisComparisonResult=null;\n window.testCisComparison=()=>({id:matchId,pending:!!finishCheck,promise:pendingCheck,result:testCisComparisonResult,active:current()});');
    html=exact(html,"const id=++matchId,query=packageName(suggestion.value.trim()),cat=category.value;",
     "const id=++matchId,query=packageName(suggestion.value.trim()),cat=category.value;\n  testCisComparisonResult={id,state:key(query).length<3?'idle':'scheduled'};");
    html=exact(html,'function failed(){\n    if(id!==matchId)return;\n    stopMatching();',
     "function failed(){\n    if(id!==matchId)return;\n    testCisComparisonResult={id,state:'error'};\n    stopMatching();");
    html=exact(html,'if(data.error){failed();return}\n     show(data.items);finishCheck?.();finishCheck=null',
     "if(data.error){failed();return}\n     testCisComparisonResult={id,state:'message',count:data.items?.length};\n     show(data.items);finishCheck?.();finishCheck=null");
    assert(html.includes('const mappedReviews=null;'));return route.fulfill({response,body:html})
   }
   if(u.pathname==='/_stage/fn'||u.pathname==='/_stage/rpc'){
    const {name:n,args}=req.postDataJSON();
    if(n==='drink-barcode'){
     s.operations.push({op:args.op,code:args.code??null});
     if(args.op==='suggest_review'){
      assert(s.allowSubmit,'unauthorized submission');const expected=s.allowSubmit;s.allowSubmit=null;
      const snapshot=await rawDraft(req.frame().page());
      assert.equal(snapshot.queued,true);assert.equal(snapshot.clientId,args.clientId);
      assert.deepEqual(Object.keys(args).sort(),['body','cat','clientId','code','consent','grade','image','name','op']);
      assert.deepEqual(args,{...expected,op:'suggest_review',clientId:snapshot.clientId,consent:true});
      s.submits.push({code:args.code,clientId:args.clientId,photo:sha(args.image)});
      return route.fulfill({json:{data:{status:'sent'}}})
     }
     if(['lookup','product'].includes(args.op)){
      assert(isMetadata(args.code)||held.includes(args.code),'unexpected test code');
      if(known&&isMetadata(args.code))return route.fulfill({json:{data:{drink:{name:'Источник',cat:'Вода',udtl:representative.code}}}});
      return route.fulfill({json:{data:args.op==='lookup'?{drink:null}:{error:'not_found'}}})
     }
     assert.equal(args.op,'my_products','unexpected barcode op')
    }
    if(known&&['udtl_xp57','udtl_tiers21'].includes(n)&&args.op==='get')return route.fulfill({json:{data:knownSnapshot}});
    if(known&&args.op==='photo'&&args.args?.id===knownEntry)return route.fulfill({json:{data:fs.readFileSync(path.join(root,'art/catalogue/4600494223013.jpg')).toString('base64')}});
    assert(!['save','verify','delete_review','delete','hide','submit_cover','replace_cover','contribute','correct','pin','publish','edit_existing','merge','edit_card','resolve_issue','suggest_review'].includes(args?.op)&&!['publish-rating','udtl_delete_review'].includes(n),'write blocked '+n+':'+args?.op)
   }
   return route.continue()
  }catch(e){s.errors.push(e.message);s.routeErrors.push({path:u.pathname,method:req.method(),message:e.message});await route.abort().catch(()=>{})}
 });
 const p=await c.newPage();p.setDefaultTimeout(15000);
 p.on('pageerror',e=>{s.errors.push(e.message);s.pageErrors.push({message:e.message,stack:e.stack})});
 p.on('dialog',async d=>{s.errors.push('unexpected dialog '+d.type());await d.dismiss()});
 await p.goto(url);await p.locator('#launch').waitFor({state:'detached'});
 assert.equal(await p.locator('html').getAttribute('data-theme'),theme);
 await p.waitForFunction(()=>typeof window.testCisScan==='function');
 return {c,p,s}
}
async function open(p,s,code,known=false){
 await s.drainStage(p,'before open '+code);
 const at=s.operations.length;
 await p.evaluate(code=>window.testCisScan(code),code);
 if(known){await p.locator('#edit').waitFor();await p.locator('#scanner').waitFor({state:'detached'});assert.deepEqual(s.operations.slice(at),[{op:'lookup',code}]);return}
 await p.locator('#suggest-product').waitFor();await p.locator('#suggest-product').click();
 await panel(p).waitFor();
 assert.equal(await name(p).inputValue(),'');assert.equal(await cat(p).inputValue(),'');
 assert.deepEqual(s.operations.slice(at),[{op:'lookup',code},{op:'product',code}]);
}
// The scanner comparison is started by a 230ms source timer and may not
// have reached the network when stage requests are already drained. Observe
// the exact latest pendingCheck, then require a real matching worker message.
// No artificial delay, retry, error suppression, or page-wide networkidle.
async function settleComparison(p,s,label){
 let timer;
 const observed=await Promise.race([p.evaluate(async()=>{
  const read=window.testCisComparison;if(!read)return null;
  const before=read();
  if(!before.active||!before.result||before.result.state==='idle')return null;
  if(before.result.state==='error')return {before:before.result.id,after:before.id,pending:before.pending,active:before.active,result:before.result};
  if(before.result.id!==before.id)return null;
  if(before.pending)await before.promise;
  const after=read();
  return {before:before.id,after:after.id,pending:after.pending,active:after.active,result:after.result}
 }),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('comparison completion timeout '+label)),15000)})]).finally(()=>clearTimeout(timer));
 if(!observed)return;
 s.comparisons.push({label,...observed});
 assert.equal(observed.result?.state,'message',label+' actual worker message required');
 assert.equal(observed.before,observed.after,label+' latest comparison changed');
 assert.equal(observed.pending,false,label+' comparison still pending');
 assert.equal(observed.active,true,label+' comparison not active');
 assert.equal(observed.result?.id,observed.before,label+' wrong result');
 assert(Number.isInteger(observed.result.count)&&observed.result.count>=0,label+' malformed comparison result');
 console.log('CIS_COMPARISON_MESSAGE',label,observed.before,observed.result.count)
}
async function closeScanner(p,s){
 await settleComparison(p,s,'before close');
 await s.drainStage(p,'close scanner');
 await p.locator('#scanner .dismiss').click();await p.locator('#scanner').waitFor({state:'detached'})
}
async function reopen(p,s,code){
 await settleComparison(p,s,'before reload');
 await s.drainStage(p,'pre reload');
 await p.reload();await p.locator('#launch').waitFor({state:'detached'});
 await p.waitForFunction(()=>typeof window.testCisResume==='function');
 await p.evaluate(code=>window.testCisResume(code),code);
 await panel(p).waitFor();await verify(p).waitFor();
 await p.waitForFunction(()=>document.querySelector('#package-request img')?.src.startsWith('data:image/jpeg'));
 await s.drainStage(p,'reopen')
}
// Deterministic synthetic EAN13 photo, actual browser canvas/decoder/re-encode.
// No camera access or network needed; 5px modules and wide white quiet zones.
async function barcodePhoto(p,code){
 const raw=code.slice(-13);
 const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
 const G=['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
 const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
 const R=L.map(x=>x.replace(/[01]/g,y=>y==='0'?'1':'0'));
 assert.equal(raw.length,13);
 const bits='101'+[...raw.slice(1,7)].map((d,i)=>(parity[Number(raw[0])][i]==='L'?L:G)[Number(d)]).join('')+'01010'+[...raw.slice(7)].map(d=>R[Number(d)]).join('')+'101';assert.equal(bits.length,95);
 const b64=await p.evaluate(bits=>{const c=document.createElement('canvas');c.width=600;c.height=588;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,600,588);x.fillStyle='#000';for(let i=0;i<bits.length;i++)if(bits[i]==='1')x.fillRect(62+i*5,94,5,320);return c.toDataURL('image/png').split(',')[1]},bits);
 return {name:'synthetic-'+raw+'.png',mimeType:'image/png',buffer:Buffer.from(b64,'base64')}
}
async function group(browser,url,engine,width,theme,pairs,full){
 const id=engine.name()+'-'+width+'-'+theme;
 let ctx;
 try{
  // Exactly one synthetic existing own review, same code on the lookup path.
  ctx=await createContext(browser,url,width,theme,pairs,{known:true});
  await open(ctx.p,ctx.s,representative.code.slice(1),true);
  assert.equal(await ctx.p.locator('#package-request').count(),0);
  assert.deepEqual(await allDrafts(ctx.p),{});assert.equal(ctx.s.submits.length,0);
  const projection=await ctx.p.evaluate(()=>window.testCisProjection());
  assert(projection.entries.some(r=>r.image===knownEntry&&r.body==='Исходный отзыв'&&r.xpMeta.first===first));
  await ctx.s.assertStageComplete(ctx.p,id+' known');assert.deepEqual(ctx.s.errors,[]);await ctx.c.close();ctx=null;
  console.log('CIS_KNOWN',id);
  ctx=await createContext(browser,url,width,theme,pairs,{enabled:false});
  await open(ctx.p,ctx.s,representative.code.slice(1));assert.equal(await apply(ctx.p).count(),0);
  assert.deepEqual(await allDrafts(ctx.p),{});assert.equal(ctx.s.submits.length,0);
  await ctx.s.assertStageComplete(ctx.p,id+' off');assert.deepEqual(ctx.s.errors,[]);await ctx.c.close();ctx=null;
  console.log('CIS_OFF',id);
  ctx=await createContext(browser,url,width,theme,pairs);const {p,s}=ctx;
  const before=await p.evaluate(()=>window.testCisProjection());
  for(const row of full?rows:[representative]){
   for(const code of [row.code.slice(1),row.code]){
    await open(p,s,code);await apply(p).waitFor();
    assert.match(await panel(p).locator('.proposal-source').textContent(),/Не подтверждено/);
    const text=await panel(p).locator('.proposal-source').textContent();
    assert(text.includes(row.name)&&text.includes(row.cat)&&text.includes(row.size.replace('.',',')));
    assert.equal(await panel(p).locator('img').isHidden(),true);
    assert.deepEqual(await allDrafts(p),{});
    await closeScanner(p,s);console.log('CIS_CODE',id,code)
   }
  }
  for(const code of held){
   await open(p,s,code);assert.equal(await apply(p).count(),0);
   assert.deepEqual(await allDrafts(p),{});await closeScanner(p,s);console.log('CIS_HELD',id,code)
  }
  // Start without any metadata confirmation. Native storage persists body,
  // grade and original JPEG only, never automatic submit.
  const ean=representative.code.slice(1);
  await open(p,s,ean);await apply(p).waitFor();await capture(p,'unconfirmed',id);
  await panel(p).locator('textarea').fill('Мой черновик');
  await panel(p).getByRole('radio',{name:'Оценка A'}).check({force:true});
  await panel(p).locator('input[type=file]:not([capture])').setInputFiles(await barcodePhoto(p,ean));
  await panel(p).getByText('Считанный код совпадает, упаковку проверит модератор.',{exact:true}).waitFor();
  await ready(p,true);const raw=await rawDraft(p);
  assert.equal(raw.name,'');assert.equal(raw.cat,'');assert.equal(raw.body,'Мой черновик');assert.equal(raw.grade,'A');assert(raw.image.startsWith('/9j/'));
  assert.deepEqual(raw.metadata74Hold,{code:representative.code,account:'staging-user',revision:'ec66406aee2b1b966f096123d4c0072f1a2b0587f390e9490bfa2c4c2f8c42e4'});
  const photo=raw.image;
  await panel(p).locator('input[type=file]:not([capture])').setInputFiles(path.join(root,'tests/fixtures/4600494699481.png'));
  await panel(p).getByText(/На фото другой код/).waitFor();assert.deepEqual(await rawDraft(p),raw);
  assert.equal(await panel(p).locator('img').getAttribute('src'),'data:image/jpeg;base64,'+photo);
  await send(p).evaluate(b=>b.click());assert.equal(s.submits.length,0);
  await reopen(p,s,ean);assert.deepEqual(await rawDraft(p),raw);assert.equal(await name(p).inputValue(),'');assert.equal(await cat(p).inputValue(),'');
  await ready(p,true);await verify(p).evaluate(b=>b.click());assert.equal(s.submits.length,0);
  await name(p).fill('Моя ручная правка');await cat(p).selectOption('Вода');await ready(p,true);
  await capture(p,'resumed-incomplete',id);await verify(p).click();await ready(p,false);
  await name(p).fill('Моя подтвержденная правка');await ready(p,true);await verify(p).click();await ready(p,false);
  const filled=await rawDraft(p);assert.equal(filled.name,'Моя подтвержденная правка');assert.equal(filled.image,photo);assert.equal(filled.body,raw.body);
  await reopen(p,s,ean);await ready(p,true);assert.deepEqual(await rawDraft(p),filled);
  assert.equal(await name(p).inputValue(),filled.name);assert.equal(await cat(p).inputValue(),filled.cat);
  await capture(p,'resumed-filled',id);
  // A stale marker is only a restriction, never authority.
  const valid=await rawDraft(p);await closeScanner(p,s);
  const different=rows[0].code.slice(1);await open(p,s,different);await apply(p).waitFor();
  assert.deepEqual(await rawDraft(p),valid);assert.equal(s.submits.length,0);
  await closeScanner(p,s);
  const wrong={...valid,metadata74Hold:{...valid.metadata74Hold,code:rows[0].code}};
  await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,wrong]);
  await reopen(p,s,ean);await ready(p,true);await verify(p).evaluate(b=>b.click());await send(p).evaluate(b=>b.click());
  assert.equal(s.submits.length,0);assert.deepEqual(await rawDraft(p),wrong);
  await closeScanner(p,s);
  await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,valid]);
  await reopen(p,s,ean);await ready(p,true);await verify(p).click();await ready(p,false);
  await capture(p,'confirmed',id);
  await settleComparison(p,s,'before explicit submit');await s.drainStage(p,'before explicit submit');
  s.allowSubmit={code:ean,image:photo,grade:'A',body:raw.body,name:valid.name,cat:valid.cat};
  await send(p).click();await p.getByText(/Заявка отправлена/).waitFor();
  assert.equal(s.submits.length,1);assert.equal(s.allowSubmit,null);assert.equal(await rawDraft(p),null);
  assert.deepEqual(await p.evaluate(()=>window.testCisProjection()),before,'no rating/XP mutation');
  // New draft and account switch: late old actor click cannot write either account.
  await closeScanner(p,s);await open(p,s,ean);await apply(p).waitFor();await apply(p).click();
  await panel(p).locator('textarea').fill('Отдельный сохранённый черновик');
  await panel(p).getByRole('radio',{name:'Оценка A'}).check({force:true});
  await panel(p).locator('input[type=file]:not([capture])').setInputFiles(await barcodePhoto(p,ean));
  await panel(p).getByText('Считанный код совпадает, упаковку проверит модератор.',{exact:true}).waitFor();await ready(p,false);
  const saved=await rawDraft(p);assert.equal(saved.name,representative.name);assert.equal(saved.cat,representative.cat);
  await reopen(p,s,ean);await ready(p,true);assert.deepEqual(await rawDraft(p),saved);
  await verify(p).click();await ready(p,false);
  const prior=await allDrafts(p);await settleComparison(p,s,'before actor switch');await s.drainStage(p,'before actor switch');
  await p.evaluate(()=>window.testAuth('SIGNED_IN',{user:{id:'staging-participant'}}));
  await p.getByText('Аккаунт изменился. Обнови страницу.',{exact:true}).waitFor();
  assert.deepEqual(await allDrafts(p),prior);assert.equal(s.submits.length,1);
  await s.assertStageComplete(p,id+' enabled');assert.deepEqual(s.errors,[]);
  assert(s.comparisons.length>=4,'expected actual worker comparison completions');
  console.log('CIS_COMPARISON_COMPLETE',id,s.comparisons.length);
  console.log('CIS_RESUME',id,'blank+filled+manual+wrong-code+actor+photo');console.log('CIS_SEND',id,'one synthetic proposal; no XP');
  console.log('CIS_PASS',id)
 }catch(e){
  console.error('CIS_FAILURE',JSON.stringify({id,reason:e.message,errors:ctx?.s.errors,stageStream:ctx?.s.stageStream,workerStream:ctx?.s.workerStream,comparisons:ctx?.s.comparisons,operations:ctx?.s.operations,routeErrors:ctx?.s.routeErrors,pageErrors:ctx?.s.pageErrors,ui:ctx?await ctx.p.evaluate(()=>({status:document.querySelector('#scan-status')?.textContent,source:document.querySelector('.proposal-source')?.textContent,body:document.querySelector('#package-request textarea')?.value,disabled:document.querySelector('#package-request button.primary')?.disabled})).catch(()=>null):null}));throw e
 }finally{if(ctx)await ctx.c.close()}
}
(async()=>{
 const {overlay}=await import('./overlay.mjs');assert.equal(overlay(source),source);const enabled=overlay(source,true);assert.equal(sha(enabled),enabledSHA);
 const pairs=hunks(source,enabled);
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch({executablePath:engine===chromium?process.env.CHROMIUM_PATH:undefined});
  try{for(const width of [320,393])for(const theme of ['light','dark']){
   const server=await createStage();const id=engine.name()+'-'+width+'-'+theme;
   try{server.listen(0,'127.0.0.1');await once(server,'listening');const addr=server.address();assert.equal(addr.address,'127.0.0.1');
    console.log('CIS_STAGE_START',id,addr.port);
    await group(browser,'http://127.0.0.1:'+addr.port,engine,width,theme,pairs,engine===chromium&&width===320&&theme==='light')
   }finally{
    if(server.listening){const closed=new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));server.closeAllConnections();await closed}
    assert.equal(server.address(),null);console.log('CIS_STAGE_CLOSED',id)
   }
  }}finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
