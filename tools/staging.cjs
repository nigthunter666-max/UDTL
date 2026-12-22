// Isolated preview server. No service credentials, external connections or production DB.
'use strict';
const fs=require('node:fs');
const http=require('node:http');
const {createHash}=require('node:crypto');
const {gzipSync,brotliCompressSync,constants}=require('node:zlib');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const installDemo=require('./build-demo.cjs');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name));
const types={'.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript',
 '.jpg':'image/jpeg','.webp':'image/webp','.mp3':'audio/mpeg','.png':'image/png','.wasm':'application/wasm','.webmanifest':'application/manifest+json'};

function browserClient(drawLabel,scenario){
 const home=scenario==='home',rating=scenario==='rating',demo=scenario==='moderation',activityDemo=scenario==='activity',cup=scenario==='cup',individual=scenario==='individual'||cup,passport=scenario==='passport'||individual;
 const gamesDemo=scenario==='games',discovery=scenario==='discovery',medallist=scenario==='medals';
 const key='udtl-test-session-1000'+(home?'-home1111':scenario==='review'?'-review':rating?'-rating':cup?'-cup':individual?'-individual':passport?'-passport':gamesDemo?'-games':activityDemo?'-activity':demo?'-moderation':discovery?'-discovery':medallist?'-medals':'');
 // Some embedded browsers disable persistent storage or lack randomUUID.
 // Keep a private test session in memory if neither storage area works.
 function testSession(){
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const fresh=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
   .replace(/^(........)(....)(....)(....)/,'$1-$2-$3-$4-');
  for(const name of ['localStorage','sessionStorage'])try{
   const storage=window[name],current=storage.getItem(key);
   if(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(current||''))return current;
   storage.setItem(key,fresh);return fresh
  }catch{}
  return fresh
 }
 const session=testSession();
 const role=new URLSearchParams(location.search).get('as')==='participant'?'participant':'owner';
 if(demo==='moderation'&&location.hash==='#profile'){
  const start=Date.now(),timer=setInterval(()=>{
   const tab=document.querySelector('#shell:not([inert]) nav [data-tab="3"]');
   if(Date.now()-start>20000){clearInterval(timer);return}
   if(!tab||document.getElementById('launch')||!document.querySelector('#xp-profile'))return;
   clearInterval(timer);
   requestAnimationFrame(()=>document.querySelector(role==='participant'?'#photo-notices':'#mod-center')?.scrollIntoView({block:innerHeight<680?'start':'center'}))
  },100)
 }
 async function request(op,name,args,signal,timeout){
  // The live SDK enforces invoke timeouts. Without them an optional sync
  // or duplicate lookup can hold the rating screen indefinitely.
  const controller=timeout?new AbortController():null;
  const abort=()=>controller.abort();
  let timer;
  if(controller){
   if(signal?.aborted)abort();
   else signal?.addEventListener('abort',abort,{once:true});
   timer=setTimeout(abort,timeout)
  }
  try{
   const res=await fetch('./_stage/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-UDTL-Test':session,'X-UDTL-Test-Role':role,'X-UDTL-Demo':home?'home':rating?'rating':cup?'cup':individual?'individual':passport?'passport':gamesDemo?'games':activityDemo?'activity':demo?'moderation':discovery?'discovery':medallist?'medals':'none'},
    body:JSON.stringify({name,args}),signal:controller?.signal||signal,cache:'no-store'});
   if(!res.ok)throw Error('Стенд временно недоступен');
   return await res.json()
  }finally{
   clearTimeout(timer);
   if(controller)signal?.removeEventListener('abort',abort)
  }
 }
 window.supabase={createClient:()=>({
  auth:{onAuthStateChange(){},getSession:async()=>({data:{session:{user:{id:role==='owner'?'staging-user':'staging-participant'}}}}),
   async signOut(){
    await request('reset');
    try{for(const k of Object.keys(localStorage))if(k.startsWith('udtl-'))localStorage.removeItem(k)}catch{}
    try{sessionStorage.removeItem(key)}catch{}
    for(const id of ['staging-user','staging-participant'])try{indexedDB.deleteDatabase('udtl-drafts-v1:'+id)}catch{}
    return {}
   }},
  functions:{async invoke(name,options){
   let body=options.body;
   if(body instanceof FormData){
    const data=new Uint8Array(await body.get('photo').arrayBuffer());
    let raw='';
    for(let i=0;i<data.length;i+=16384)raw+=String.fromCharCode(...data.subarray(i,i+16384));
    body={entry:JSON.parse(body.get('entry')),image:btoa(raw)}
   }
   const result=await request('fn',name,body,options.signal,options.timeout);
   if(result.data?.image?.label)result.data.image=drawLabel(...result.data.image.label);
   if(result.data?.sample)result.data.image=drawLabel('#136fb6','#98cfee','ТЕСТ');
   return result
  }},
  rpc:async(name,args)=>{
   const response=await request('rpc',name,args,undefined,args.op==='get'?10000:0);
   if(args.op==='photo'&&response.data?.label)response.data=drawLabel(...response.data.label);
   return response
  }
 })};
}
function stageHTML(original,drawLabel,revision,home=false){
 const version=original.match(/name="udtl-version" content="([\d.]+)"/)?.[1];
 if(!version)throw Error('Missing app version');
 // Keep the splash and the code that closes it in the same response.
 // In particular, a stalled script on the preview proxy must not stop
 // the parser before start(). Even deferred scripts compete for bandwidth
 // when the preload scanner sees them halfway through the document.
 const welcome=createHash('sha256').update('udtl:welcome:v1:staging-user').digest('hex');
 // Send the glass before parsing the large, inactive application stylesheet.
 // The preview root must work without a redirect, even in an embedded viewer.
 const fallback=process.env.STAGE_DEMO==='passport'?"'passport'":process.env.STAGE_DEMO==='rating'?"'rating'":"''";
 const html=original
  .replace('const previewHour=null;',`const previewHour=new Map([['dawn',8],['day',13],['dusk',19],['night',23]]).get(new URLSearchParams(location.search).get('sky'))??null;`)
  .replace("'udtl-rank-week-v1:'","('udtl-stage-week-v1:'+(stageScenario||'')+':')")
  .replace('observePlaces(state.xpNow);',`if(stageScenario==='rating'&&state.testPlaces)try{
   const previous=udtlXP.day(state.xpNow)-7,days=JSON.parse(localStorage.getItem(weekKey)||'{}');
   days[previous]??=state.testPlaces;localStorage.setItem(weekKey,JSON.stringify(days))
  }catch{}
  $&`)
  .replace('function openLink(){',"$& if(stageScenario==='rating'&&(!location.hash||location.hash==='#card')){rankView='drinks';drinkCategory='Энергетики';rank();if(location.hash==='#card')main.querySelector('[data-item=adrenalinerush]')?.click();return}")
  .replace('function openLink(){',`$&
   if(stageScenario==='catalogue'&&['#sport','#lit'].includes(location.hash)){
    addPage();return browseDrinks(location.hash==='#sport'?'Powerade':'Lit Energy',
     {category:location.hash==='#sport'?'Спортивные напитки':'Газированные напитки',market:location.hash==='#sport'?'true':'false',constraints:{}})
   }
   if(stageScenario==='catalogue'&&['#catalogue','#import','#archive'].includes(location.hash)){
    const juice=location.hash==='#catalogue',archive=location.hash==='#archive';
    addPage();return browseDrinks(juice?'Добрый':'',{category:juice?'Соки':'',market:'false',
     constraints:juice?{photo:'yes'}:archive?{edition:'discontinued'}:{origin:'import',photo:'yes'}})
   }`)
  .replace('test:null, // Food label fixture on the isolated server only.',
   "test:async code=>code==='4006381333931'?{status:1,product:{code,nutrition_data_per:'100ml',nutriments:{sugars_100g:0,caffeine_100g:.032,'energy-kcal_100g':3}}}:{status:0},")
  // Rehearse a known code without camera permission, only in the isolated catalogue.
  .replace("else if(location.hash==='#scans'&&me!=='preview')addPage();",
    "else if(stageScenario==='review'&&location.hash==='#suggest'){addPage();openScanner({lookupCode:'4690363226269',proposal:'Новая упаковка'})}else if(stageScenario==='review'&&location.hash==='#requests')myRequests();$&")
  .replace("else if(location.hash==='#scans'&&me!=='preview')addPage();",
    "else if(['#sample','#burn'].includes(location.hash)&&me!=='preview'&&stageScenario==='passport'){addPage();openScanner({lookupCode:location.hash==='#burn'?'96385074':'4006381333931'})}$&")
  .replace('if(!lookupCode)rememberScan(product,code);',"if(!lookupCode||location.hash==='#sample')rememberScan(product,code);")
  .replace(/const welcomeDigest='[a-f0-9]{64}'/,
   "const welcomeDigest=stageScenario==='welcome'?'"+welcome+"':''")
  .replace(/<link rel="preload" href="\.\/(?:media|experience|cup-levels|workshop\/badges)\.js[^"]*" as="script">/g,'')
  .replace(/<script src="\.\/((?:media|experience|cup-levels|workshop\/badges)\.js)(?:\?[^"]*)?"><\/script>/g,
   (_,file)=>'<script>'+read(file).toString()+'\n</script>')
  .replace("'udtl-shelf-art-v1:'", "('udtl-stage-shelf-art-1:'+location.pathname+':'+(stageScenario||'')+':')")
  .replace("'udtl-discovery-v1:'", "('udtl-stage-discovery-1:'+location.pathname+':'+(stageScenario||'')+':')")
  .replace("'udtl-photo-medals-1:'", "('udtl-stage-medals-1:'+location.pathname+':'+(stageScenario||'')+':')")
  // Only the activity fixture has a month of simulated history before the live reset.
  .replace("const resetAt=Date.parse(", "const resetAt=new URLSearchParams(location.search).get('demo')==='activity'?0:Date.parse(")
  .replace('<title>UDTL</title>','<title>Тестовый UDTL</title>')
  .replace(/<meta name="udtl-supabase-key"[^>]+>/,'')
  .replace(/<link rel="preload"[^>]+vendor\/supabase-js\/[^>]+>/,'')
  .replace(/<script src="\.\/vendor\/supabase-js\/[^]*?<\/script>/,()=>
   "<script>const stageScenario="+(home?"'home'":"new URLSearchParams(location.search).get('demo')??"+fallback)+";("+
   browserClient.toString()+')('+drawLabel.toString()+',stageScenario)</script>')
  .replace(/const url='https:[^\n]+?,status=/,"const url='',key='',status=")
  .replace(/window\.onTelegramAuth = async [^]*?function mount\(appData\)\{/,
   'function widgetStart(){status.textContent="Перезагрузи тестовую страницу."} function mount(appData){')
  .replace('<template id="design">','<template id="design"><div id="stage-mark" role="region" aria-label="Тестовая среда" title="Тестовые данные · '+revision+'">ТЕСТ</div>')
  .replace('<style id="appStyle" media="not all">',match=>match+`
   #stage-mark{z-index:6;pointer-events:none;align-self:center;flex:none;margin-top:3px;
    background:#ffe5a0;color:#663900;font:750 10px/16px system-ui;letter-spacing:.5px;padding:0 6px;border-radius:10px}
   @media(min-height:501px){
    #shell:not(.typing):has(main>.section-bar):not(:has(#app-actions button:not([hidden]))) #stage-mark{
     position:absolute;top:calc(var(--safe-top) + 4px);right:calc(var(--gutter) + var(--side))}
   }`)
  .replace('id="buildTag">Версия '+version,'id="buildTag">ТЕСТ · '+version)
  .replace('Выйти из аккаунта','Сбросить тестовые данные');
 if(!html.includes('ТЕСТ · '+version)||!html.includes('X-UDTL-Test')||
   /supabase\.co|sb_publishable_|telegram\.org|telegram-auth-v2|vendor\/supabase-js|cdn\.jsdelivr|github\.io/i.test(html))
  throw Error('Refusing to serve a page with unverified connections');
 return html
}

function encoding(header=''){
 const weights={br:0,gzip:0};
 for(const item of header.toLowerCase().split(',')){
  const match=item.trim().match(/^(gzip|br)(?:\s*;\s*q=([\d.]+))?$/);
  if(match)weights[match[1]]=Number(match[2]??1)
 }
 if(weights.br>0&&weights.br>=weights.gzip)return 'br';
 return weights.gzip>0?'gzip':null
}

async function createStage(options){
 const catalogue=await require('./staging-catalogue.cjs')(options);
 const play=require('./staging-play.cjs')();
 const {byLevel,receipts,validStyle,wardrobe,metricsFor,canWear}=await import('../supabase/functions/profile-style/styles.mjs');
 const {community}=await import('../supabase/functions/community/community.mjs');
 const {levelSummaries,publicProfile}=await import('../supabase/functions/community/levels.mjs');
 const {reports}=await import('../supabase/functions/drink-duplicates/reports.mjs');
 const revision=execFileSync('git',['rev-parse','--short=12','HEAD'],{cwd:root,encoding:'utf8'}).trim();
 // Only the final-scan test starts one verified flavour short of a full line.
 const almost=options?.finishSeries?(await import('../supabase/functions/profile-style/energy121.mjs')).series[3]
  .map(([name])=>name).filter(name=>!['Adrenaline Rush','Adrenaline Rush Zero Sugar'].includes(name)):[];
 const samples=new Map(['soda','juice','water','coffee','milk','smoothie'].map(key=>
  [key,read('tools/home1111/samples/'+key+'.webp').toString('base64')]));
 // A small local selection in every category, preferring credited OFF photos.
 // For products without a photo use the scanner's own generic packaging.
 const {seededProduct,illustrationJPEG}=await import('../supabase/functions/drink-barcode/seed.mjs');
 const examples=[],seen=new Map();
 for(const source of ['reviewed','retail']){
  for(const [code,cat,name] of require('./catalogue/'+source+'.json')){
   if(cat==='Энергетики')continue;
   if(!seen.has(cat))seen.set(cat,new Set());
   const names=seen.get(cat);
   if(names.size>=3||names.has(name))continue;
   let photo=catalogue.samplePhoto(code);
   if(!photo){
    const product=await seededProduct(code.padStart(14,'0'));
    if(!product?.art||product.cat!==cat)continue;
    photo=Buffer.from(illustrationJPEG(product)).toString('base64')
   }
   names.add(name);
   examples.push({cat,name,photo})
  }
 }
 const fixture=(queues,role)=>{
  const target={queues,role,almost,publicProfile,samples,examples,ratingStreak:options?.ratingStreak,cardPhoto:code=>{
   const tag=Buffer.from('UDTL59:'+'0'.repeat(64)+':OFF:'+code);
   return Buffer.concat([Buffer.from([255,216,255,254,0,tag.length+2]),tag,read('art/catalogue/'+code+'.jpg').subarray(2)]).toString('base64')
  }};installDemo(reports,false,false,community,target);
  return target
 };
 // Immutable snapshot. A partial edit on disk cannot mix two builds.
 // The historical comparison is opt-in for test runners, never a public URL flag.
 const source=read('index.html').toString();
 const html=stageHTML(options?.legacyProfile?source.replace("const preview190=me!=='preview';",
  "const preview190=me!=='preview'&&new URLSearchParams(location.search).get('layout')!=='classic';"):source,fixture().drawLabel,revision);
 const assets=new Map([['/',html],['/index.html',html]]);
 for(const file of fs.readdirSync(path.join(root,'art/categories'))){
  if(/^[a-z]+\.webp$/.test(file))assets.set('/art/categories/'+file,read('art/categories/'+file))
 }
 // Only the isolated fixture contains the six fictional WebP product photos.
 const homeSource=source.replace("el.src='data:image/jpeg;base64,'+data;",
  "el.src=(data.startsWith('UklGR')?'data:image/webp;base64,':'data:image/jpeg;base64,')+data;");
 const homeHTML=stageHTML(homeSource,fixture().drawLabel,revision,true)
  .replace("!data.startsWith('/9j/')||data.length>1000000",
   "(!data.startsWith('/9j/')&&!data.startsWith('UklGR'))||data.length>1000000");
 for(const [,file] of html.matchAll(/xlink:href="\.\/(art\/ratings\/cup-[a-z]+\.[a-f0-9]{10}\.png)"/g)){
  assets.set('/'+file,read(file))
 }
 for(const code of Object.keys(JSON.parse(read('tools/catalogue/fronts130.json')))){
  if(!/^\d{8,14}$/.test(code))throw Error('Invalid catalogue photo');
  const path='art/catalogue/'+code+'.jpg';assets.set('/'+path,read(path))
 }
 for(const code of Object.keys(JSON.parse(read('tools/catalogue/thumbs1107.json')))){
  if(!/^\d{8,14}$/.test(code))throw Error('Invalid thumbnail');
  const path='art/catalogue/thumb/'+code+'.jpg';assets.set('/'+path,read(path))
 }
 assets.set('/_stage/mango.png',read('tests/fixtures/ean13.png'));
 assets.set('/_stage/latte.png',read('tests/fixtures/ean8.png'));
 const manifest=JSON.parse(read('manifest.webmanifest'));
 manifest.name='Тестовый UDTL';manifest.short_name='UDTL Тест';manifest.id='./test';
 assets.set('/manifest.webmanifest',JSON.stringify(manifest));
 assets.set('/_profile/levels.html',read('tools/profile-levels.html'));
 const art=['pour'];
 for(let level=1;level<=20;level++)if(level!==10)art.push('cups/'+level);
 for(const name of ['workshop/individual.css','workshop/profile-flow.mjs','workshop/cup-story.mjs',...art.map(name=>'workshop/themes/'+name+'.svg'),
   'art/condensation.svg','workshop/profile-ice.svg','media.js','experience.js','cup-levels.js','personal-welcome.mjs','icon-192.png','icon-512.png','apple-touch-icon.png',
   'icon-maskable-192.png','icon-maskable-512.png','workshop/studio.js','workshop/badges.js','workshop/three.min.js',
   'workshop/medals.js','workshop/club160.mjs','workshop/collector.mjs','workshop/drink.mjs','supabase/functions/profile-style/collections.mjs',
   'supabase/functions/profile-style/brands121.mjs','supabase/functions/profile-style/energy121.mjs','workshop/energy-other121.mjs','workshop/passport.mjs','workshop/collection-art.mjs','workshop/groove.mp3','scanner/v2/reader.mjs',
   'workshop/card113.mjs','workshop/labels113.mjs',
   'scanner/browser.mjs','workshop/customize.mjs','scanner/catalogue.mjs','scanner/labels130.mjs','supabase/functions/drink-barcode/catalogue.json',
   'scanner/recognize.mjs','scanner/ocr/tesseract.esm.min.js','scanner/ocr/worker.min.js',
   'scanner/ocr/tesseract-core-lstm.wasm.js','scanner/ocr/rus.traineddata.gz','scanner/ocr/eng.traineddata.gz']){
  assets.set('/'+name,read(name))
 }
 assets.set('/_stage/health',JSON.stringify({environment:'staging',revision,catalogue:catalogue.catalogueStats,version:manifest.start_url.split('v=').pop()}));
 // Revalidate the shared shell on every visit. No session data or API
 // responses are part of this snapshot. Encodings share a weak validator.
 const launch=new Map();
 for(const url of ['/','/workshop/three.min.js','/workshop/studio.js']){
  const input=assets.get(url);
  launch.set(url,{
   etag:'W/"'+createHash('sha256').update(input).digest('hex')+'"',
   gzip:gzipSync(input),
   br:brotliCompressSync(input,{params:{[constants.BROTLI_PARAM_QUALITY]:9}})
  })
 }
 launch.set('/index.html',launch.get('/'));
 const homeLaunch={etag:'W/"'+createHash('sha256').update(homeHTML).digest('hex')+'"',
  gzip:gzipSync(homeHTML),br:brotliCompressSync(homeHTML,{params:{[constants.BROTLI_PARAM_QUALITY]:5}})};
 const sessions=new Map();
 return http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; media-src 'self' blob: data:; manifest-src 'self'; base-uri 'none'; form-action 'self'");
  const end=(code,value='',mime='application/json')=>{
   res.writeHead(code,{'Content-Type':mime});res.end(req.method==='HEAD'?'':value)
  };
  try{
   const target=new URL(req.url,'http://staging.invalid'),url=target.pathname;
   if(req.method==='GET'||req.method==='HEAD'){
    if(!assets.has(url))return end(404);
    const home=(url==='/'||url==='/index.html')&&target.searchParams.get('home')==='1';
    let value=home?homeHTML:assets.get(url);
    const asset=home?homeLaunch:launch.get(url);
    if(asset){
     res.setHeader('Vary','Accept-Encoding');
     res.setHeader('Cache-Control','private, no-cache');
     res.setHeader('ETag',asset.etag);
     const tags=(req.headers['if-none-match']||'').split(',').map(tag=>tag.trim().replace(/^W\//,''));
     if(tags.includes('*')||tags.includes(asset.etag.slice(2))){
      res.writeHead(304);return res.end()
     }
     const format=encoding(req.headers['accept-encoding']);
     if(format){
      res.setHeader('Content-Encoding',format);
      value=asset[format]
     }
    }else if(url.startsWith('/art/ratings/')){
     res.setHeader('Cache-Control','private, max-age=31536000, immutable')
    }
    res.setHeader('Content-Length',Buffer.byteLength(value));
    return end(200,value,url==='/'?types['.html']:url==='/_stage/health'?'application/json':types[path.extname(url)]||'application/octet-stream')
   }
   if(req.method!=='POST'||!['/_stage/rpc','/_stage/fn','/_stage/reset'].includes(url))return end(404);
   const id=req.headers['x-udtl-test'];
   if(!/^[a-f0-9-]{36}$/.test(id||'')||req.headers['content-type']!=='application/json'||
      req.headers['sec-fetch-site']==='cross-site')return end(403);
   if(url==='/_stage/reset'){sessions.get(id)?.games?.then(game=>game.close());sessions.delete(id);return end(200,'{}')}
   const chunks=[];let size=0;
   for await(const chunk of req){size+=chunk.length;if(size>1050000)return end(413);chunks.push(chunk)}
   const {name,args}=JSON.parse(Buffer.concat(chunks).toString());
   const now=Date.now();
   for(const [key,item] of sessions)if(now-item.last>8*3600000){item.games?.then(game=>game.close());sessions.delete(key)}
   if(!sessions.has(id)){
    if(sessions.size>=30)return end(429);
    sessions.set(id,{home:req.headers['x-udtl-demo']==='home',rating:req.headers['x-udtl-demo']==='rating',cup:req.headers['x-udtl-demo']==='cup',individual:['individual','cup'].includes(req.headers['x-udtl-demo']),passport:['cup','individual','passport'].includes(req.headers['x-udtl-demo']),activityDemo:['activity','passport','individual','cup'].includes(req.headers['x-udtl-demo']),discovery:['cup','individual','passport','games','discovery'].includes(req.headers['x-udtl-demo']),medallist:['medals','discovery'].includes(req.headers['x-udtl-demo']),covers:new Map(),proposals:new Map(),catalog:new Map(),reports:new Map(),categories:new Map(),notices:[],alerts:[],last:now})
   }
   // Only the two test roles in this browser share queues and published covers.
   const sandbox=sessions.get(id);sandbox.last=now;
   const role=req.headers['x-udtl-test-role']==='participant'?'participant':'owner';
   function account(key){
    if(!sandbox[key]){
     const target=fixture(sandbox,key),client=target.supabase.createClient();
     sandbox[key]={client,rows:target.collectorRows,invoke:catalogue.session(client,sandbox,key==='owner')}
    }
    return sandbox[key]
   }
   if(req.headers['x-udtl-demo']==='moderation')
    await (sandbox.ready??=catalogue.seed(account('participant').invoke,sandbox));
   const item=account(role);
   if(sandbox.individual&&url==='/_stage/fn'&&name==='community'&&args.op==='levels'){
    // Project the same private records as the owner's XP bar. Only the public
    // summary can cross the test account boundary, even for direct requests.
    const read=async targets=>{
     const {data:directory}=await item.client.rpc('udtl_social35',{op:'list'});
     const other=account(role==='owner'?'participant':'owner');
     const {data:peer}=await other.client.rpc('udtl_social35',{op:'list'});
     const rows=[];
     for(const id of targets){
      const self=id==='self';
      if(!self&&!directory.items.some(p=>p.status==='friend'&&p.id===id))continue;
      const source=self?item:other;
      if(!self&&id!==peer.id){
       const {data:person}=await item.client.rpc('udtl_social35',{op:'view',target:id});
       const entries20=item.rows().filter(r=>person.photos?.includes(r.image));
       rows.push({id,snapshot:{entries20,xpHistory:[],otherGrants:[],xpBonus:0,xpNow:now}});
       continue
      }
      const {data}=await source.client.rpc('udtl_tiers21',{op:'get',args:{}});
      rows.push({id,snapshot:{...data,entries20:data.entries20.filter(r=>r.author==='self')}})
     }
     return rows
    };
    return end(200,JSON.stringify({data:await levelSummaries(args.targets,read,async()=>({}))}))
   }
   if(url==='/_stage/fn'&&name==='profile-style'&&['save','wardrobe'].includes(args.op)){
    const fitting=args.op==='wardrobe';
    const reject=error=>end(200,JSON.stringify({data:{error}}));
    if(args.target!==undefined||!fitting&&!validStyle(args.style))return reject('invalid');
    if(fitting||metricsFor(args.style).length){
     const {data:records}=await item.client.rpc('udtl_records98',{});
     const ledger=sandbox.games?await play(sandbox,role,'udtl_collector110',{op:'read'}):null;
     const proof={owner:role==='owner',receipts:ledger?.data?.owned||[]};
     if(fitting)return end(200,JSON.stringify({data:{items:wardrobe(item.rows(),{},records,proof)}}));
     const {background,frame,title}=args.style;
     if(!canWear({background,frame,title,badges:[]},item.rows(),{},records,Date.now(),proof))return reject('locked')
    }
    if(!options?.legacyProfile)args.style=byLevel(args.style)
   }
   if(url==='/_stage/fn'&&name==='profile-style'&&args.op==='collect'){
    const {data:passport}=await play(sandbox,role,'udtl_compass100',{op:'brief'});
    const {data:games}=await play(sandbox,role,'udtl_play99',{op:'list'});
    const {data:records}=await item.client.rpc('udtl_records98',{});
    const badges=receipts(item.rows(),{},records,{serial:passport.serial,earned:games.earned,league:games.league});
    const {data:fresh}=await play(sandbox,role,'issue110',{badges});
    const {data}=await play(sandbox,role,'udtl_collector110',{op:'read'});
    return end(200,JSON.stringify({data:{...data,fresh}}))
   }
   const reply=name==='udtl_compass100'&&args.op==='brief'&&!sandbox.games&&!sandbox.passport?
    {data:{serial:null}}:
    url==='/_stage/rpc'&&['udtl_play99','udtl_alerts99','udtl_compass100','udtl_collector110','udtl_medal_dates140','udtl_health141','udtl_club160'].includes(name)?
    await play(sandbox,role,name,args):url==='/_stage/rpc'?await item.client.rpc(name,args):await item.invoke(name,args);
   if(!options?.legacyProfile&&name==='profile-style'&&reply?.data?.style)reply.data.style=byLevel(reply.data.style);
   end(200,JSON.stringify(reply))
  }catch{end(400,'{"error":"staging_request"}')}
 })
}
module.exports={createStage};
if(require.main===module)createStage().then(server=>{
 const host=process.env.STAGE_HOST||'127.0.0.1',port=Number(process.env.STAGE_PORT||3000);
 server.listen(port,host,()=>console.log('UDTL staging on '+host+' port '+port))
});
