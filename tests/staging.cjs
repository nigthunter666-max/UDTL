// Headless checks use a disposable HTTP listener, no real accounts and no third-party requests.
const {chromium}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {once}=require('node:events');
async function run(){
 const app=await createStage();
 app.listen(0,'127.0.0.1');await once(app,'listening');
 const url='http://127.0.0.1:'+app.address().port;
 let browser;
 try{
  const page=fs.readFileSync('index.html','utf8');
  const version=page.match(/name="udtl-version" content="([\d.]+)"/)[1];
  assert.equal(JSON.parse(fs.readFileSync('manifest.webmanifest','utf8')).start_url,'./index.html?v='+version);
  const response=await fetch(url,{headers:{'accept-encoding':'gzip'}}),html=await response.text();
  assert.equal(response.redirected,false);
  const splash=html.indexOf('const udtlLaunch=');
  assert(splash>0&&splash<html.indexOf('<style id="appStyle"'),'glass starts before the full stylesheet');
  assert.equal(response.headers.get('content-encoding'),'gzip');
  assert.equal(response.headers.get('vary'),'Accept-Encoding');
  const plain=await fetch(url+'/index.html',{headers:{'accept-encoding':'gzip;q=0, identity'}});
  assert.equal(plain.headers.get('content-encoding'),null);
  assert.equal(await plain.text(),html);
  const compressed=await fetch(url,{headers:{'accept-encoding':'gzip, br'}});
  assert.equal(compressed.headers.get('content-encoding'),'br');
  assert.equal(await compressed.text(),html);
  assert.equal(response.headers.get('cache-control'),'private, no-cache');
  const etag=response.headers.get('etag');
  assert.ok(etag);
  const same=await fetch(url,{headers:{'if-none-match':etag}});
  assert.equal(same.status,304);
  assert.equal(await same.text(),'');
  const changed=await fetch(url,{headers:{'if-none-match':'"previous"','accept-encoding':'br;q=0, gzip'}});
  assert.equal(changed.status,200);
  assert.equal(changed.headers.get('content-encoding'),'gzip');
  assert.equal(await changed.text(),html);
  assert.equal((await fetch(url+'/_stage/health')).headers.get('cache-control'),'private, no-store');
  // The workshop stays inert until a cup is opened, even on the preview proxy.
  const deps=html.match(/<template id="cup-dependencies">([\s\S]*?)<\/template>/);
  assert.ok(deps);
  assert.equal((deps[1].match(/<script defer src="\.\/workshop\/(?:studio|three\.min)\.js/g)||[]).length,2);
  assert.doesNotMatch(html.replace(deps[0],''),/<script (?:defer )?src=|<link rel="preload"[^>]+as="script"/);
  assert.ok(html.includes('ТЕСТ · '+version));assert.ok(!page.includes('X-UDTL-Test'));
  assert.doesNotMatch(html,/supabase\.co|sb_publishable_|telegram\.org|github\.io/);
  assert.match(response.headers.get('content-security-policy'),/connect-src 'self' blob: data:;/);
  for(const name of ['/tools/build-demo.cjs','/.git/config','/supabase/config.toml','/test.html','/beta.html','/promo.html'])
   assert.equal((await fetch(url+name)).status,404);
  assert.equal((await fetch(url+'/_stage/rpc',{method:'POST'})).status,403);
  const barcode=await fetch(url+'/_stage/mango.png');
  assert.equal(barcode.headers.get('content-type'),'image/png');
  assert.deepEqual(Buffer.from(await barcode.arrayBuffer()),fs.readFileSync('tests/fixtures/ean13.png'));
  const unexpected=[],errors=[];
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  async function visit(width,prepare,query=''){
   const p=await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce'});
   p.setDefaultTimeout(12000);
   await p.route(/^https?:/,r=>{
    const to=new URL(r.request().url());
    if(to.origin!==url){unexpected.push(to.origin);return r.abort()}
    return r.continue()
   });
   p.on('response',resp=>{if(resp.status()>=400)errors.push([resp.url(),resp.status()])});
   p.on('pageerror',err=>errors.push(err.message));
   p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,200))});
   if(prepare)await prepare(p);
   await p.goto(url+query);await p.locator('#launch').waitFor({state:'detached'});
   await p.waitForSelector('[data-overview]');
   assert.equal(await p.innerText('#stage-mark'),'ТЕСТ');
   assert(await p.locator('#stage-mark').isVisible());
   return p
  }
  const welcome=await visit(390,null,'/?demo=welcome');
  await welcome.locator('#personal-welcome').click();
  await welcome.locator('nav [data-tab="3"]').click();
  await welcome.click('.p19-gear');
  const fireworks=welcome.getByRole('switch',{name:/Салют при входе/});
  await fireworks.click();
  assert.equal(await fireworks.getAttribute('aria-checked'),'false');
  await welcome.reload();await welcome.waitForSelector('[data-overview]');
  assert.equal(await welcome.locator('#personal-welcome').count(),0);
  await welcome.close();
  const embedded=await visit(390,async p=>{
   await p.addInitScript(()=>{
    for(const area of ['localStorage','sessionStorage']){
     Object.defineProperty(window,area,{get(){throw new DOMException('Denied','SecurityError')}})
    }
    Object.defineProperty(crypto,'randomUUID',{value:undefined});
    // Simulate a proxy that accepts the optional startup requests but
    // never replies. Keep real network calls for catalogue reads/photos.
    const realFetch=window.fetch;
    window.cancelled=[];
    window.fetch=(input,init)=>{
     if(input==='./_stage/fn'){
      const {args}=JSON.parse(init.body);
      if(['links','sync'].includes(args?.op))return new Promise((resolve,reject)=>{
       init.signal?.addEventListener('abort',()=>{
        window.cancelled.push(args.op);
        reject(new DOMException('Timed out','AbortError'))
       },{once:true})
      })
     }
     return realFetch(input,init)
    }
   })
  });
  assert.deepEqual(await embedded.evaluate(()=>window.cancelled.sort()),['links','sync']);
  await embedded.click('[data-cat="Кофе"]');await embedded.waitForSelector('.tile');
  await embedded.close();
  console.log('PASS embedded launch without storage, randomUUID or replies to optional startup requests');
  const art=new Set();
  const first=await visit(375,p=>{
   p.on('request',req=>{if(req.url().startsWith(url+'/art/ratings/'))art.add(req.url())});
   p.on('response',resp=>{
    if(resp.request().method()==='POST'&&resp.headers()['cache-control']!=='private, no-store')errors.push('Cacheable API response')
   })
  });
  assert.equal(art.size,0,'The splash and the ranking do not need editor graphics');
  const lookups=[];
  first.on('request',req=>{
   if(req.url()!==url+'/_stage/fn')return;
   const {name,args}=req.postDataJSON();
   if(name==='drink-barcode'&&!['moderation_counts','feed'].includes(args.op))lookups.push(args.op)
  });
  await first.click('nav [data-tab="2"]');await first.click('.scan-start button');
  await first.setInputFiles('#scan-photo','tests/fixtures/upca.png');
  await first.getByText(/Сканер не нашёл эту упаковку/).waitFor();
  assert.equal(await first.innerText('#scan-read strong'),'036000291452');
  assert.ok(lookups.includes('lookup'));
  lookups.length=0;
  assert(await first.locator('#scan-action').isHidden());
  await first.click('#scanner .dismiss');await first.click('nav [data-tab="0"]');
  assert.deepEqual(await first.locator('[data-rank-view]').allTextContents(),['Категории','Напитки','Лента']);
  await first.click('[data-rank-view=friends]');
  await first.waitForSelector('.feed-card .feed-rating');
  await first.waitForFunction(()=>document.querySelector('.feed-rating img')?.naturalWidth>0);
  if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/stage.png'});
  const card=first.locator('.feed-card').filter({hasText:'С лёгкой горчинкой.'});
  const review=await card.locator('.votes').getAttribute('data-review');
  const thread=first.locator('.votes[data-review="'+review+'"]');
  const heart=thread.locator('.actions button[aria-label^="Нравится"]');
  const comment='А я добавляю веточку мяты.';
  const posted=thread.locator('.comment p').filter({hasText:comment});
  await heart.click();
  await thread.locator('.actions [aria-pressed=true]').waitFor();
  await thread.locator('.chat').click();
  await thread.locator('.comment').nth(1).waitFor();
  await thread.locator('textarea').fill(comment);
  await first.click('#feed-refresh');
  await first.waitForSelector('#feed-refresh:enabled');
  assert.equal(await thread.locator('textarea:visible').inputValue(),comment);
  await thread.locator('form button').click();
  assert.equal(await first.locator('#scanner').count(),0);
  await posted.waitFor();
  await card.evaluate(el=>el.scrollIntoView({block:'center'}));
  if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/discussion.png'});
  await card.locator('.feed-rating').click();
  await first.waitForSelector('#to-activity');
  assert.equal(await heart.getAttribute('aria-pressed'),'true');
  await thread.locator('.chat').click();
  await posted.waitFor();
  await first.click('#to-activity');
  await card.waitFor();
  await posted.waitFor();
  assert(await card.locator('.feed-rating').evaluate(el=>el===document.activeElement));
  assert.equal(await first.locator('.feed-list h3').count(),0);
  await first.reload();await first.locator('#launch').waitFor({state:'detached'});
  await first.click('[data-rank-view=friends]');
  await first.click('[data-feed-scope=friends]');
  await card.waitFor();
  assert.equal(await heart.getAttribute('aria-pressed'),'true');
  await thread.locator('.chat').click();
  await posted.waitFor();
  console.log('PASS one persistent discussion in both feeds and the drink page, including a draft during refresh');
  const profile=async p=>{await p.click('nav [data-tab="3"]');await p.click('[data-pane=overview]');await p.waitForSelector('#activity-open');return p.textContent('.identity strong')};
  await first.evaluate(async()=>{
   const r=await window.supabase.createClient().rpc('udtl_health141',{op:'report',section:'save',kind:'rejected'});
   if(r.error)throw Error('health signal rejected')
  });
  assert.equal(await profile(first),'Саша');
  await first.click('#mod-refresh');
  await first.click('#health141 summary');
  assert.match(await first.innerText('#health141'),/мск · Оценки — отказ при сохранении/);
  await first.click('#pass-entry100');await first.click('[data-section-tab=stats]');
  assert.deepEqual(await first.locator('.tier-plot b').allTextContents(),['1','1','0','0','0','0']);
  assert.deepEqual(await first.locator('.my-axes b').allTextContents(),['4 / 5','2 / 5','5 / 5','3 / 5']);
  await first.waitForFunction(()=>document.querySelector('#picked [role=status]')?.textContent==='');
  assert.match(await first.innerText('#picked'),/Друг поставил|Друзей с/);
  assert(!/Манго и лайм|Колд-брю/.test(await first.innerText('#picked')));
  await first.click('[data-period=year]');
  await first.click('[data-pick]');await first.click('#to-insights');
  assert.equal(await first.getAttribute('[data-period=year]','aria-pressed'),'true');
  await first.click('[data-period=month]');await first.click('[data-period=last]');
  await first.click('.recap [data-period=month]');
  await first.click('#share-tiers');
  const poster=first.locator('#tier-export');
  await poster.locator('img').waitFor();
  const original=await poster.locator('a').getAttribute('href');
  await poster.locator('input').uncheck();
  await first.waitForFunction(src=>{
   const img=document.querySelector('#tier-export img');
   return img.src!==src&&img.naturalWidth===1080&&!img.hidden
  },original);
  assert.equal(await first.evaluate(async src=>(await (await fetch(src)).blob()).type,await poster.locator('a').getAttribute('href')),'image/png');
  await first.keyboard.press('Escape');
  await first.click('#insights-back');
  console.log('PASS current tiers, measured taste axes, friend suggestions, period restore and local PNG with optional name');
  await first.click('.p19-gear');await first.click('#settings');await first.fill('#name','Тестовый профиль');await first.click('#style-save');
  await first.waitForSelector('.p19-gear');await first.reload();await first.locator('#launch').waitFor({state:'detached'});
  assert.equal(await profile(first),'Тестовый профиль');
  // The account comes with an old review. Use the real staging save,
  // then remove the browser's grade history to verify server-side persistence.
  const balance=()=>first.textContent('#achievements .level-line span');
  assert.equal(await balance(),'0 XP');
  const medals=await first.textContent('#achievements .level-link span');
  await first.click('[data-pane=collection]');await first.click('[data-library=history]');
  await first.locator('.mine-row').filter({hasText:'Манго и лайм'}).click();
  await require('./scan.cjs').edit(first,{tasteRequired:false});
  const parts=await first.locator('#mood-face image').evaluateAll(nodes=>Promise.all(nodes.map(async node=>{
   const img=new Image();img.src=node.href.baseVal;await img.decode();return img.src
  })));
  assert.equal(new Set(parts).size,6);
  assert.deepEqual(new Set(parts),art);
  await first.waitForFunction(()=>document.querySelector('.product-card img')?.naturalWidth>0);
  if(process.env.CAPTURE)await first.screenshot({path:process.env.CAPTURE+'/edit.png'});
  assert.equal(await first.locator('#tier-reward span,#review-reward:visible').count(),0);
  let saves=0;
  first.on('request',req=>{
   if(req.url()===url+'/_stage/rpc'&&req.postDataJSON().args?.op==='save')saves++
  });
  await first.click('#send');await first.waitForSelector('#edit');
  assert.equal(await first.textContent('#toast'),'Изменений нет');
  assert.equal(saves,0);
  await require('./scan.cjs').edit(first,{tasteRequired:false});await first.click('[data-grade=B]');
  await first.fill('#body','Попробовал ещё раз. Стало меньше сахара.');
  await first.click('#change-category');
  await first.selectOption('#review-category','Соки');
  await first.click('#category-picker .dismiss');
  await first.locator('#category-picker').waitFor({state:'detached'});
  assert.equal(await first.textContent('.product-cat'),'Газированные напитки');
  await first.click('#change-category');await first.selectOption('#review-category','Соки');
  await first.click('#move-drink');
  await first.getByText('Соки',{exact:true}).and(first.locator('.product-cat')).waitFor();
  assert.equal(await first.getAttribute('[data-grade=B]','aria-pressed'),'true');
  assert.equal(await first.inputValue('#body'),'Попробовал ещё раз. Стало меньше сахара.');
  assert.equal(saves,0,'a move must not create another rating');
  await first.click('#send');await first.waitForSelector('#edit');
  assert.equal(saves,1);
  assert.equal(await first.locator('#xp-notice').count(),0);
  await profile(first);assert.equal(await balance(),'0 XP');
  await first.evaluate(()=>localStorage.removeItem('udtl-library-v1:staging-user'));
  await first.reload();await first.locator('#launch').waitFor({state:'detached'});
  await profile(first);assert.equal(await balance(),'0 XP');
  assert.equal(await first.textContent('#achievements .level-link span'),medals);
  await first.click('[data-pane=collection]');await first.click('[data-library=history]');
  await first.locator('.mine-row').filter({hasText:'Манго и лайм'}).first().click();
  assert.equal(await first.textContent('.drink-info small'),'Соки');
  await require('./scan.cjs').edit(first,{tasteRequired:false});
  assert.equal(await first.inputValue('#body'),'Попробовал ещё раз. Стало меньше сахара.');
  assert.equal(await first.getAttribute('[data-grade=B]','aria-pressed'),'true');
  assert.deepEqual(lookups,[],'comments and edits must not trigger a product lookup');
  console.log('PASS comments and edits without scanning, unchanged repost skipped, actual edit retained, no XP after reload without local history');
  await first.click('#to-drink');
  const old=await first.getAttribute('.review .votes','data-review');
  await first.click('.review .actions button[aria-label^="Нравится"]');
  await first.waitForSelector('.review .actions [aria-pressed=true]');
  await first.click('.review .chat');
  await first.fill('.review .votes textarea','Проверка удаления обсуждения');
  await first.click('.review .votes form button');
  await first.waitForSelector('.review .comment');
  const rpc=(name,args)=>first.evaluate(async({name,args})=>
    (await window.supabase.createClient().rpc(name,args)).data,{name,args});
  const comments=id=>rpc('udtl_discuss26',{op:'list',ids:[id]});
  assert.equal((await comments(old)).total,1);
  await first.click('#delete-review');await first.click('#confirm-removal');
  await first.locator('#delete-review').waitFor({state:'detached'});
  await first.reload();await first.locator('#launch').waitFor({state:'detached'});
  const snap=await rpc('udtl_xp57',{op:'get',args:{}});
  assert(!snap.entries20.some(r=>r.image===old||r.name==='Манго и лайм'));
  assert.equal((await comments(old)).total,0);
  assert.deepEqual(await rpc('udtl_discuss26',{op:'stats',ids:[old]}),{});
  assert((await comments(review)).items.some(r=>r.body===comment));
  assert((await rpc('udtl_discuss26',{op:'stats',ids:[review]}))[review].mine);
  await first.click('nav [data-tab="2"]');await first.click('.scan-start button');
  await require('./scan.cjs').scan(first);
  assert.equal(await first.textContent('.product-card h2'),'Манго и лайм');
  assert.equal(await first.textContent('.product-cat'),'Соки','the original GTIN follows the correction after the last vote is removed');
  assert.equal(await first.inputValue('#body'),'');
  assert.equal(await first.locator('.taste-panel').count(),0);
  await first.click('[data-grade=S]');await first.fill('#body','Совсем новый отзыв');
  await first.click('#send');await first.click('.tile[title="Манго и лайм"]');
  assert.notEqual(await first.getAttribute('.review .votes','data-review'),old);
  assert.equal(await first.textContent('.chat'),'0');
  assert.equal(await first.locator('.actions [aria-pressed=true]').count(),0);
  assert.equal(await first.textContent('.line b'),'100 из 100');
  console.log('PASS deleted final rating and thread across reload, kept unrelated discussion, rescanned GTIN, clean re-rating');
  await profile(first);await first.click('[data-pane=collection]');await first.click('[data-library=history]');
  await first.locator('.mine-row').filter({hasText:'Колд-брю'}).click();
  assert.equal(await first.textContent('.line b'),'64 из 100');
  const creator=await first.getAttribute('.post-body .votes','data-review');
  assert.equal((await comments(creator)).total,1);
  await first.click('#delete-review');await first.click('#confirm-removal');
  await first.locator('#delete-review').waitFor({state:'detached'});
  assert.equal(await first.textContent('.line b'),'60 из 100');
  assert.match(await first.textContent('.drink-info'),/4 оценки/);
  assert.equal((await comments(creator)).total,0);
  assert.equal(await first.locator('.review').count(),1);
  assert.match(await first.textContent('.review'),/с молоком/);
  console.log('PASS shared drink retained, original author and discussion gone, score now based on four remaining votes');
  const latte=await fetch(url+'/_stage/latte.png');
  const label={name:'latte.png',mimeType:'image/png',buffer:Buffer.from(await latte.arrayBuffer())};
  await first.click('nav [data-tab="2"]');await first.click('.scan-start button');
  lookups.length=0;
  await first.setInputFiles('#scan-photo',label);
  await first.waitForSelector('#to-add');
  assert.equal(await first.textContent('h1'),'Ванильный латте');
  assert.equal(await first.textContent('#edit'),'Оценить напиток');
  const favorite=first.locator('[data-save-list=favorites]'),wishlist=first.locator('[data-save-list=wishlist]');
  await favorite.click();await favorite.click();await first.click('#toast button');
  assert.equal(await favorite.getAttribute('aria-pressed'),'true');
  await favorite.click();await wishlist.click();
  await first.click('#edit');await first.waitForSelector('.product-card');
  assert.deepEqual(lookups,['lookup']);
  assert.equal(await first.locator('.taste-panel').count(),0);
  await first.click('[data-grade=B]');await first.fill('#body','Чувствуется ваниль.');
  await first.click('#send');await first.waitForSelector('.drink-info');
  assert.equal(await wishlist.getAttribute('aria-pressed'),'true');
  await first.click('.tried button:first-of-type');
  assert.equal(await wishlist.getAttribute('aria-pressed'),'false');
  assert.equal(await first.locator('.tried').count(),0);
  console.log('PASS undo a favorite removal and confirm wishlist cleanup only after a successful rating');
  assert.deepEqual(lookups,['lookup','lookup'],'one scan, one recheck at publication');
  assert.equal(await first.textContent('.line b'),'40 из 100');
  await first.reload();await first.locator('#launch').waitFor({state:'detached'});
  const saved=(await rpc('udtl_xp57',{op:'get',args:{}})).entries20.find(r=>r.name==='Ванильный латте'&&r.author==='self');
  assert.equal(saved.taste,undefined);
  assert.equal(saved.body,'Чувствуется ваниль.');assert.equal(saved.code,undefined);
  console.log('PASS scanned existing latte to card and rated once, text persists with no taste values');
  await profile(first);const paid=await balance();
  assert.notEqual(paid,'0 XP');
  await first.click('[data-pane=collection]');await first.click('[data-library=history]');
  await first.locator('.mine-row').filter({hasText:'Ванильный латте'}).first().click();
  await first.click('#delete-review');await first.click('#confirm-removal');
  await first.locator('#delete-review').waitFor({state:'detached'});
  await first.evaluate(()=>Object.keys(localStorage).filter(k=>/^udtl-(library|xp-history)-/.test(k)).forEach(k=>localStorage.removeItem(k)));
  await first.reload();await first.locator('#launch').waitFor({state:'detached'});
  await profile(first);assert.equal(await balance(),paid);
  await first.click('nav [data-tab="2"]');await first.click('.scan-start button');
  await first.setInputFiles('#scan-photo',label);
  await first.waitForSelector('#to-add');await first.click('#edit');await first.waitForSelector('.product-card');
  assert.match(await first.textContent('#tier-reward'),/0 XP/);
  assert(await first.isHidden('#review-reward'));
  await first.click('[data-grade=S]');await first.fill('#body','Повторная публикация.');
  assert.equal(await first.locator('.taste-panel').count(),0);
  await first.click('#send');await first.waitForSelector('.drink-info');
  assert.equal(await first.locator('#xp-notice').count(),0);
  await profile(first);assert.equal(await balance(),paid);
  console.log('PASS XP kept after deletion, reload without browser history and re-rating the same barcode');
  // Start with a pre-merge review. The scanner now returns a different public
  // spelling, and other drinks already use the native soda category.
  const code='4602441021116',name='Черноголовка Газированный напиток &quot;Мандарин&quot;';
  const taste={sweetness:4,acidity:2,intensity:3,finish:3};
  const image=await first.evaluate(()=>document.createElement('canvas').toDataURL('image/jpeg').split(',')[1]);
  await rpc('udtl_xp57',{op:'save',catalog_photo:true,args:{cat:'Лимонады',name,code,taste,image,grade:'C',body:'До удаления'}});
  const refresh=async()=>{await first.reload();await first.locator('#launch').waitFor({state:'detached'})};
  const mandarin=async()=>{
   await first.click('nav [data-tab="2"]');await first.click('.scan-start button');
   await first.setInputFiles('#scan-photo','tests/fixtures/'+code+'.png')
  };
  await refresh();await profile(first);const credited=await balance();
  await mandarin();await first.click('#delete-review');await first.click('#confirm-removal');
  await first.locator('#delete-review').waitFor({state:'detached'});
  await refresh();await mandarin();
  assert.equal(await first.textContent('.product-card h2'),'Черноголовка «Мандарин»');
  assert.match(await first.textContent('#tier-reward'),/Повторная публикация · 0 XP/);
  await first.click('[data-grade=C]');assert.equal(await first.locator('.taste-panel').count(),0);
  await first.fill('#body','После удаления');await first.click('#send');await first.waitForSelector('.tile');
  await refresh();await profile(first);assert.equal(await balance(),credited);
  const repeated=(await rpc('udtl_xp57',{op:'get',args:{}})).entries20.filter(r=>r.name===name);
  assert.equal(repeated.length,1);assert.equal(repeated[0].cat,'Лимонады');
  assert.equal(repeated[0].xpMeta.repeat,true);assert.equal(repeated[0].body,'После удаления');
  assert.equal(repeated[0].taste,undefined,'new rating must not inherit deleted answers');
  console.log('PASS legacy Mandarin, delete, rescan, publish, original key and balance, no stale taste');
  // A board keeps its entry tab and the selected drink across drill-down and back.
  const desktop=await visit(1440);
  await desktop.click('nav [data-tab="0"]');
  await desktop.click('[data-cat="Кофе"]');
  assert.equal(await desktop.getAttribute('nav [aria-current=page]','data-tab'),'0');
  await desktop.locator('.tile').first().press('Enter');
  assert.equal(await desktop.evaluate(()=>document.activeElement.tagName),'H1');
  const sidebar=desktop.locator('.comparison');
  assert(await sidebar.isVisible());
  assert.equal(await desktop.textContent('.drink-info .line b'),'64 из 100');
  assert.match(await desktop.innerText('.personal-result'),/80/);
  const next=sidebar.locator('button:not([aria-current])').first();
  const nextName=await next.locator('span:not(.tier)').last().textContent();
  await next.press('Enter');
  assert.equal(await desktop.innerText('main h1'),nextName);
  assert(await sidebar.locator('[aria-current]').evaluate(el=>el===document.activeElement));
  await desktop.press('#to-board','Enter');
  assert.equal(await desktop.innerText('.tile:focus .tile-title'),nextName);
  await desktop.press('#to-rank','Enter');
  assert.equal(await desktop.getAttribute('[data-cat]:focus','data-cat'),'Кофе');
  await desktop.close();
  const compact=await visit(320);
  const cdp=await compact.context().newCDPSession(compact);
  await compact.setViewportSize({width:320,height:640});
  for(const standard of [16,20,32]){
   await cdp.send('Page.setFontSizes',{fontSizes:{standard}});
   await compact.reload();await compact.locator('#launch').waitFor({state:'detached'});
   await compact.click('nav [data-tab="1"]');
   await compact.waitForSelector('#category');
   assert(await compact.locator('nav [data-tab]').evaluateAll(els=>els.length===4&&els.every(el=>{
    const rect=el.getBoundingClientRect();
    return el.scrollWidth<=el.clientWidth+1&&rect.bottom<=innerHeight+1&&
     document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)?.closest('button')===el
   })));
   assert(await compact.locator('#category').evaluate(el=>el.clientHeight>=1.25*parseFloat(getComputedStyle(el).fontSize)+8));
  }
  await compact.close();
  console.log('PASS desktop comparison, keyboard return and dock at 100%, 125% and 200%');
  const second=await visit(320);assert.equal(await profile(second),'Саша');
  await second.click('.p19-gear');await second.click('#requests-shortcut');await second.waitForSelector('[data-social=accept]');
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  console.log('PASS isolated server, no external traffic, photos, feed, two independent sessions and retained test data')
 }finally{await browser?.close();app.closeAllConnections();app.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
