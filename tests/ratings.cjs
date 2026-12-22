// Run with Node and Playwright installed: node tests/ratings.cjs
// All requests are intercepted. No Telegram, Supabase or production data.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
// Recreate the pre-wardrobe client only in this offline compatibility fixture.
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const classic = html.replace("const preview190=me!=='preview';","const preview190=false;");
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
const version = html.match(/name="udtl-version" content="([^"]+)"/)[1];
assert.equal(manifest.start_url, './index.html?v=' + version);
assert(html.includes('manifest.webmanifest?v=' + version));
const tea = { cat:'Чай', name:'Зелёный чай', grade:'A', author:'self', image:'a'.repeat(36), at:20, body:null };
const xpTea = { ...tea, at:Date.parse('2026-12-15T00:12:00Z') };
const old = { ...tea, grade:'F', at:'10', body:'Старая запись' };
const other = { ...tea, grade:'S', author:'other', image:'b'.repeat(36), body:'Лёгкий вкус' };

function mock(entries20) {
  const state = { get xpBonus(){return window.mockLedger?.xpBonus??window.mockXPBonus},entries20, tasteVersion:1,get tasteOptional(){return window.optionalTaste===true},canDeleteReview:true, xpNow:Date.UTC(2026,11,16)+3600000, identity:{nick:'Ира'}, archive:[] };
  window.publishRating=row=>state.entries20.unshift(row);
  const image=document.createElement('canvas').toDataURL('image/jpeg').split(',')[1];
  window.photoCalls=[];window.inFlight=0;window.peak=0;
  window.writes = 0;
  window.stats = [];
  window.supabase = { createClient:()=>({
    functions:{invoke:(name,options)=>name==='publish-rating'?window.photoUpload(options.body):name==='community'?
      (window.communityMock?window.communityMock(options.body):{error:Error('offline')}):name==='profile-style'?
      (window.styleMock?window.styleMock(options.body):{data:{style:null}}):name==='drink-duplicates'?
      (window.duplicatesMock?window.duplicatesMock(options.body):{data:{version:0,links:{}}}):window.barcodeMock(name,options.body)},
    auth:{ onAuthStateChange:fn=>window.authEvent=fn, getSession:async()=>({data:{session:{user:{id:window.mockAccount||'account-1'}}}}) },
    async rpc(name, {op,args,ids,val,target,token,catalog_photo}) {
      if(name==='udtl_health141'){
        (window.healthSignals??=[]).push(arguments[1]);
        return {data:op==='report'?{}:[]}
      }
      if(name==='udtl_xp57'&&window.legacyXP)return {error:{code:'PGRST202'}};
      if(name==='udtl_social35'){
        if(window.socialFailure)return {error:{code:'PGRST202'}};
        if(window.socialRPC)return {data:await window.socialRPC(op,target,token)};
        return {data:{id:window.mockAccount==='account-2'?'216547984':'345678912',items:[]}}
      }
      if(name==='udtl_avatars')return {data:null};
      if(name==='udtl_delete_review'){
        window.writes++;
        if(window.holdRemoval)await window.holdRemoval;
        if(window.mode==='error')return {error:Error('offline')};
        if(window.mode==='rejected')return {status:400,error:{code:'P0001',message:'private details'}};
        if(window.mode==='unsupported')return {error:{message:'unavailable',code:'PGRST202'}};
        if(window.mode==='stale')return {data:structuredClone({...state,deleted:args.image})};
        if(window.mode==='conflict')return {error:{message:'changed_review',code:'P0001'},status:409};
        const row=state.entries20.find(r=>r?.image===args.image&&r.author==='self'&&
          r.cat===args.cat&&r.name===args.name&&r.grade===args.grade&&(r.body||'').trim()===args.body&&(r.at??null)===args.at);
        if(!row)return {error:{message:'changed_review'}};
        state.entries20=state.entries20.filter(r=>r?.author!=='self'||r.cat!==row.cat||r.name!==row.name);
        if(window.mode==='lost')return {error:Error('offline')};
        return {data:structuredClone({...state,deleted:args.image})}
      }
      if(op==='photo'){
        window.photoCalls.push(args.id);
        window.peak=Math.max(window.peak,++window.inFlight);
        await new Promise(resolve=>setTimeout(resolve,35));
        window.inFlight--;
        return {data:window.failPhoto||window.failPhotoId===args.id?null:image};
      }
      if(op==='profile'){
        state.identity.nick=args.name;
        state.avatar=args.image;
        return {data:structuredClone(state)};
      }
      if(name==='udtl_discuss26'){
        if(op==='list'&&window.failList)return {error:Error('offline')};
        if(op==='list'&&window.mockComments)return {data:{total:window.mockComments.length,items:window.mockComments}};
        if(op==='list'||op==='add')return {data:{total:1,items:[{seq:1,nick:'Ира',body:'Да',created:12345}]}};
        if(op==='stats')window.stats.push(...ids);
        const mine=op==='vote'?val:null;
        return {data:Object.fromEntries(ids.map(id=>[id,{total:1,counts:mine?{[mine]:1}:{},mine}]))};
      }
      if(name!=='udtl_tiers21'&&name!=='udtl_xp57')throw Error('Unexpected RPC');
      if(op==='get'){
        if(window.failReads>0){window.failReads--;return {status:0,error:Error('offline')}}
        if(window.mockLedger){const {xpBonus,...facts}=window.mockLedger;Object.assign(state,facts)}
        if(window.mockXPHistory)state.xpHistory=window.mockXPHistory;
        const data=structuredClone(state);
        if(name==='udtl_tiers21')delete data.xpNow;
        if(window.mockMod)data.mod=true;
        if(window.mockRows)data.entries20=window.mockRows;
        if(window.mockArchive)data.archive=window.mockArchive;
        if(window.mockAvatar)data.avatar=window.mockAvatar;
        if(window.noTaste){delete data.tasteVersion;delete data.canDeleteReview}
        if(window.mode==='changed')data.entries20[0].body='Отзыв изменён в другой вкладке';
        return {data};
      }
      if(op==='save'){
        window.writes++;window.lastPhoto=args.image;window.lastName=args.name;
        if(window.onRatingSave){
          const response=window.onRatingSave(args,name,state);
          if(response)return response;
        }
        if(window.mode==='error')return {error:Error('offline')};
        const before=structuredClone(state);
        if(window.mode!=='stale'){
          // Snapshot fixtures may include several revisions in either order.
          const time=r=>Number(r.at)||Date.parse(r.at)||0;
          const current=state.entries20.filter(r=>r?.author==='self'&&r.cat===args.cat&&r.name===args.name)
            .sort((a,b)=>time(b)-time(a))[0];
          const first=current?current.xpMeta?.first??null:Date.UTC(2026,11,16)+window.writes;
          const added=current?!!current.xpMeta?.added:!state.entries20.some(r=>r?.cat===args.cat&&r.name===args.name);
          const own=args.image?!catalog_photo:!!current?.xpMeta?.own;
          const originalAt=current?.xpMeta?current.xpMeta.originalAt:current?.at;
          const xpMeta=name==='udtl_xp57'?{first,originalAt,added,own}:undefined;
          state.entries20.unshift({...args,xpMeta,author:'self',at:Date.UTC(2026,11,16)+window.writes,image:args.image?'c'.repeat(36):current?.image||'a'.repeat(36)});
        }
        const data=window.mode==='lag'?before:structuredClone(state);
        if(window.replyWithZero){data.xpBonus=0;data.otherGrants=[]}
        if(window.replyWithoutLedger){
          delete data.xpHistory;delete data.otherGrants;delete data.xpBonus
        }
        if(window.noTaste){delete data.tasteVersion;delete data.canDeleteReview}
        if(name==='udtl_tiers21')delete data.xpNow;
        return {data};
      }
      throw Error('Unexpected operation');
    }
  }) };
}

async function openPage(browser,width,rows,{saveData=false}={}) {
  const page=await browser.newPage({viewport:{width,height:760},hasTouch:true,
    colorScheme:width===390?'dark':'light',reducedMotion:width===390?'no-preference':'reduce'});
  page.setDefaultTimeout(4500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(mock,rows);
  if(saveData)await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true},configurable:true}));
  // WebKit also intercepts local blob: URLs used to decode a selected photo.
  await page.route(/^https?:/,r=>{
    const url=new URL(r.request().url());
    if(url.origin==='https://udtl.test'&&/^\/art\/ratings\/cup-[a-z]+\.[a-f0-9]{10}\.png$/.test(url.pathname))
      return r.fulfill({path:path.join(root,url.pathname),contentType:'image/png'});
    if(url.origin==='https://udtl.test'&&/^\/workshop\/(three\.min\.js|studio\.js|badges\.js)$/.test(url.pathname))
    return r.fulfill({path:path.join(__dirname,'..',url.pathname)});
    if(url.origin==='https://udtl.test'&&/^\/art\/categories\/[a-z]+\.webp$/.test(url.pathname))
      return r.fulfill({path:path.join(root,url.pathname),contentType:'image/webp'});
    if(url.origin==='https://udtl.test'&&url.pathname==='/art/condensation.svg')return r.fulfill({path:path.join(root,url.pathname),contentType:'image/svg+xml'});
    if(url.origin==='https://udtl.test'&&url.pathname==='/cup-levels.js')return r.fulfill({path:path.join(__dirname,'..','cup-levels.js'),contentType:'text/javascript'});
    if(url.origin==='https://udtl.test'&&url.pathname==='/media.js')return r.fulfill({path:path.join(__dirname,'..','media.js'),contentType:'text/javascript'});
    if(url.origin==='https://udtl.test'&&url.pathname==='/experience.js')return r.fulfill({path:path.join(__dirname,'..','experience.js'),contentType:'text/javascript'});
    if(url.origin==='https://udtl.test'&&url.pathname==='/index.html')return r.fulfill({body:url.searchParams.get('layout')==='classic'?classic:html,contentType:'text/html'});
    if(url.origin==='https://udtl.test'&&url.pathname==='/manifest.webmanifest')return r.fulfill({json:manifest});
    if(url.origin==='https://udtl.test'&&['/scanner/v2/reader.mjs','/scanner/browser.mjs','/workshop/customize.mjs','/workshop/medals.js'].includes(url.pathname))
      return r.fulfill({path:path.join(root,url.pathname),contentType:'text/javascript'});
    if(url.origin==='https://udtl.test'&&/^\/studio\/v1\/[a-z0-9.-]+$/.test(url.pathname))
      return r.fulfill({path:path.join(root,url.pathname)});
    return r.abort();
  });
  const tab=i=>page.locator('nav [data-tab="'+i+'"]').click();
  // This standalone fixture models the earlier client, without a wardrobe API.
  // profile190, individual1100 and staging use the default profile with the local server.
  await page.goto('https://udtl.test/index.html?layout=classic');
  await page.waitForSelector(rows.length?'[data-cat]':'[data-overview]');
  await page.locator('#launch').waitFor({state:'detached'});
  assert.equal(await page.locator('#buildTag').count(),0);
  return {page,errors,tab};
}

async function test(browser,width,rows) {
  const {page,errors,tab}=await openPage(browser,width,rows);
  assert.equal(await page.locator('[data-cat] .score').count(),0);
  await page.click('[data-cat]');
  assert.equal(await page.textContent('.tile small'),'90');
  assert.equal(await page.textContent('article:has(.tile) .letter'),'S');
  await tab(3);
  await page.click('[data-library=history]');
  assert.equal(await page.textContent('h2'),'Все оценки · 1');
  await page.click('main [data-item]');
  assert.equal(await page.textContent('.line b'),'90 из 100');
  if(rows.some(r=>r?.author==='other'&&r.body.trim())){
    await page.waitForSelector('.more');
    assert.deepEqual(await page.evaluate(()=>window.stats),[other.image]);
    assert.equal(await page.locator('.palette button').count(),0);
    await page.click('.more');
    assert.equal(await page.locator('.palette button').count(),12);
    await page.click('.palette button:nth-child(3)');
    await page.waitForSelector('.actions [aria-pressed=true]');
    assert.equal(await page.locator('.palette button').count(),0);
    await page.evaluate(()=>window.failList=true);
    await page.click('.chat');
    await page.getByText('Повторить',{exact:true}).waitFor();
    await page.evaluate(()=>window.failList=false);
    await page.click('.older');
    assert.equal(await page.textContent('.comment p'),'Да');
  }else{
    await page.getByText('Отзывов пока нет').waitFor();
    assert.equal(await page.locator('.votes,.review').count(),0);
    assert.deepEqual(await page.evaluate(()=>window.stats),[]);
  }
  await require('./scan.cjs').edit(page);
  assert.equal(await page.inputValue('#body'),'');
  assert.equal(await page.getAttribute('[data-grade=A]','aria-pressed'),'true');
  await page.fill('#body','Новое мнение');
  for(const mode of ['error','stale','lag']){
    await page.evaluate(v=>window.mode=v,mode);
    await page.click('#send');
    if(mode!=='lag'){
      await page.waitForFunction(()=>!document.querySelector('main').inert);
      assert.equal(await page.inputValue('#body'),'Новое мнение');
      assert.match(await page.textContent('#error'),/подтверд/);
      assert.equal(await page.locator('#xp-notice').count(),0);
    }
  }
  await page.waitForSelector('#to-library');
  assert.equal(await page.textContent('#xp-notice strong'),'+10 XP');
  assert.equal(await page.textContent('#xp-notice small'),'Первое слово');
  assert.equal(await page.evaluate(()=>window.writes),3);
  await page.click('#to-library');
  assert.equal(await page.textContent('h2'),'Все оценки · 1');
  await page.click('main [data-item]');
  assert.equal(await page.locator('.review:has(#delete-review)>p').textContent(),'Новое мнение');
  await require('./scan.cjs').edit(page);
  if(width===390){
    const face=page.locator('#mood-face');
    await face.waitFor();
    await page.setViewportSize({width,height:245});
    const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    await frames();
    assert.ok(await face.evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('main').getBoundingClientRect().bottom));
    await face.evaluate(el=>{window.mutations=0;new MutationObserver(m=>window.mutations+=m.length)
      .observe(el,{attributes:true,subtree:true})});
    await frames();
    assert.equal(await page.evaluate(()=>window.mutations),0,'Pause the cup outside the visible form');
    await face.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>window.mutations>0);
    await page.emulateMedia({reducedMotion:'reduce'});
    await frames();await frames();
    await page.evaluate(()=>window.mutations=0);
    await frames();
    assert.equal(await page.evaluate(()=>window.mutations),0,'Stop animating after motion preference changes');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.waitForFunction(()=>window.mutations>0);
    await page.evaluate(()=>{window.authEvent('SIGNED_OUT');window.mutations=0});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    assert.equal(await page.evaluate(()=>window.mutations),0);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'ratings, profile, discussions, save confirmation');
  await page.close();
}

async function testCatalogReview(browser,width){
  const {page,errors}=await openPage(browser,width,[other]);
  // Capture the same turn as the tap, before a deferred frame could hide
  // a mismatch between the new score and the visible review list.
  await page.evaluate(()=>window.addEventListener('click',event=>{
    if(event.target.closest('.tile'))window.reviewSnapshot=[
      document.querySelector('.line b')?.textContent,
      document.querySelectorAll('#review-stream>.review').length
    ]
  }));
  await page.click('[data-cat]');await page.click('.tile');await require('./scan.cjs').edit(page);
  assert.equal(await page.locator('#file,#camera').count(),0);
  assert.equal(await page.textContent('h1'),'Оценить напиток');
  await page.fill('#body','Мой отзыв без нового фото');
  await page.click('#send');
  assert.equal(await page.textContent('#grade-error'),'Выбери оценку.');
  await page.click('[data-grade=C]');
  await page.click('#to-drink');await require('./scan.cjs').edit(page);
  assert.equal(await page.inputValue('#body'),'Мой отзыв без нового фото');
  assert.equal(await page.getAttribute('[data-grade=C]','aria-pressed'),'true');
  await page.click('#send');
  await page.locator('.tile').waitFor();
  await page.click('.tile');
  assert.equal(await page.textContent('.line b'),'70 из 100');
  assert.deepEqual(await page.evaluate(()=>window.reviewSnapshot),['70 из 100',2]);
  assert.equal(await page.locator('.review').count(),2);
  assert.deepEqual((await page.locator('.votes').evaluateAll(rows=>rows.map(r=>r.dataset.review))).sort(),[other.image,'c'.repeat(36)].sort());
  assert.equal(await page.locator('.drink .post-body>p').textContent(),other.body);
  assert.equal(await page.locator('.card.review>p').textContent(),'Мой отзыв без нового фото');
  assert.match(await page.evaluate(()=>window.lastPhoto),/^\/9j\//);
  assert.equal(await page.evaluate(()=>window.writes),1);
  await require('./scan.cjs').edit(page);await page.click('[data-grade=A]');await page.click('#send');
  await page.locator('.tile').waitFor();await page.click('.tile');
  assert.equal(await page.textContent('.line b'),'90 из 100');
  assert.deepEqual(await page.evaluate(()=>window.reviewSnapshot),['90 из 100',2]);
  assert.equal(await page.locator('.review').count(),2);
  assert.equal(await page.evaluate(()=>window.lastPhoto),null);
  assert.equal(await page.evaluate(()=>window.writes),2);
  // Even a text-only edit without a barcode must verify the latest review.
  await require('./scan.cjs').edit(page);
  await page.fill('#body','Черновик с этого устройства');
  await page.evaluate(()=>window.mode='changed');
  await page.click('#send');
  await page.getByText('Отзыв изменился. Открой карточку заново и проверь данные.').waitFor();
  assert.equal(await page.inputValue('#body'),'Черновик с этого устройства');
  assert.equal(await page.evaluate(()=>window.writes),2);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'catalog review without new photo');
  await page.close();
}

async function sizes(browser){
  const {page,errors}=await openPage(browser,390,[
    {...old,name:'Зелёный чай 250 мл',body:'Первая упаковка'},
    {...tea,name:'Зелёный чай (0,5 л)',body:'Вторая упаковка'},
    {...other,name:'Зелёный чай 33cl'},
    {...other,name:'Зелёный чай Zero 500 ml'},
    {...other,name:'Зелёный чай 6 × 500 мл'}
  ]);
  await page.click('[data-cat]');
  assert.equal(await page.locator('.tile').count(),3);
  const item=page.locator('.tile').filter({hasText:'90'});
  await item.click();
  assert.equal(await page.textContent('.line b'),'90 из 100');
  for(const body of ['Первая упаковка','Вторая упаковка',other.body])await page.getByText(body,{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS different volumes, one vote, earlier review, separate multipacks and sugar variants')
}
module.exports={openPage,tea,other,xpTea};
if(require.main===module)(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    await sizes(browser);
    await test(browser,320,[xpTea,old,other,null,{...tea,name:null}]);
    await test(browser,390,[old,xpTea,{...other,body:'   '}]);
    await test(browser,900,[{...tea,at:'2026-12-15T01:00:00Z',body:''},{...old,at:'2026-01-01T00:00:00Z'},other]);
    await testCatalogReview(browser,320);
    await testCatalogReview(browser,390);
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
