const {chromium}=require('playwright');
const {createStage}=require('../tools/staging.cjs');
const assert=require('node:assert/strict');
const {once}=require('node:events');
async function run(){
 let offline=false;
 const app=await createStage({photoOutage:()=>offline});
 app.listen(0,'127.0.0.1');await once(app,'listening');
 const url='http://127.0.0.1:'+app.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',locale:'ru-RU'});
  const errors=[],calls=[],assets=[];
  p.setDefaultTimeout(15000);
  p.on('pageerror',err=>errors.push(err.message));
  p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,200))});
  await p.route(/^https?:/,r=>{
   const req=r.request();
   if(new URL(req.url()).origin!==url){errors.push(req.url());return r.abort()}
   assets.push(new URL(req.url()).pathname);
   if(req.url().endsWith('_stage/fn'))calls.push(req.postDataJSON());
   return r.continue()
  });
  const shot=async label=>{if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'/'+label+'.png'})};
  const fullPhoto=async()=>{
   const img=p.locator('.product-card .cover img');
   await img.evaluate(el=>el.decode());
   assert.deepEqual(await img.evaluate(el=>{
    const css=getComputedStyle(el);
    return [css.objectFit,css.maskImage,css.filter,css.backgroundImage]
   }),['contain','none','none','none']);
   assert.equal(await p.locator('.cover-invite,.photo-light:visible').count(),0);
   assert(!assets.some(a=>a.includes('/studio/v1/')))
  };
  const scan=async code=>{
   await p.click('nav [data-tab="2"]');await p.click('.scan-start button');
   await p.setInputFiles('#scan-photo','tests/fixtures/'+code+'.png');
  };
  await p.goto(url);await p.locator('#launch').waitFor({state:'detached'});
  await p.click('nav [data-tab="2"]');
  assert(!assets.some(a=>a.endsWith('catalogue.json')||a.endsWith('.onnx')));
  assert(await p.locator('#my-requests').isHidden());
  assert.deepEqual(await p.locator('.scan-help strong').allTextContents(),['Штрихкод','QR и Data Matrix']);
  assert.equal(await p.locator('.scan-beam').evaluate(e=>e.getAnimations().length),0);
  await shot('add');
  let indexes=0;
  p.on('worker',worker=>{if(worker.url().includes('/scanner/catalogue.mjs'))indexes++});
  await p.click('#browse-drinks');
  const search=p.locator('#drink-search');
  await search.locator('[data-code]').first().waitFor({timeout:30000});
  assert.equal(await search.locator('[data-code]').count(),20);
  assert(await search.evaluate(d=>d.scrollWidth===d.clientWidth));
  await search.locator('.dismiss').first().click();await search.waitFor({state:'detached'});
  await p.click('#browse-drinks');
  await search.locator('[data-code]').first().waitFor({timeout:30000});
  if(await p.evaluate(()=>navigator.hardwareConcurrency>2&&!(navigator.deviceMemory<=2)&&!navigator.connection?.saveData))
   assert.equal(indexes,1);
  assert.equal(await search.locator('[data-code]').count(),20);
  // At large print sizes keep the initial select legible and preserve
  // the market control's accessible name even when its label is shortened.
  await p.setViewportSize({width:320,height:660});
  const enlarged=await p.addStyleTag({content:'html{font-size:20px!important}'});
  const market=search.getByRole('button',{name:'Рынок РФ'});
  const tune=search.locator('[data-tune]'),filters=p.locator('#filters140');
  await tune.click();
  await filters.locator('[name=origin][value=import]').check();
  await filters.locator('[name=photo]').check();
  assert(await filters.evaluate(d=>d.scrollWidth<=d.clientWidth));
  await filters.locator('[type=submit]').click();
  await search.locator('[data-code="4860001880010"]').waitFor();
  assert.equal(await search.locator('.active140').innerText(),'Импорт · С фото');
  assert.match(await search.locator('[data-code="4860001880010"]').getAttribute('aria-label'),/Грузия/);
  await tune.click();
  assert(await filters.locator('[name=photo]').isChecked());
  await filters.locator('.quiet-action').click();
  await p.waitForFunction(()=>document.querySelector('#drink-search .picker-list:not([aria-busy]) [data-code]'));
  assert(await search.locator('.active140').isHidden());
  assert.equal((await market.innerText()).trim(),'РФ');
  assert(await search.locator('select').evaluate(e=>{
   const ctx=document.createElement('canvas').getContext('2d');
   const style=getComputedStyle(e);ctx.font=style.fontSize+' '+style.fontFamily;
   return e.clientWidth>=ctx.measureText(e.selectedOptions[0].text).width+36
  }));
  await enlarged.evaluate(el=>el.remove());
  await p.setViewportSize({width:390,height:844});
  await search.locator('.market-label').waitFor();
  const firstCode=await search.locator('[data-code]').first().getAttribute('data-code');
  await search.getByText('Показать ещё').click();
  await p.waitForFunction(()=>document.querySelectorAll('#drink-search [data-code]').length===40);
  await search.locator('[data-code="'+firstCode+'"]').click();
  await p.locator('#scanner .dismiss').click();
  await p.locator('#scanner').waitFor({state:'detached'});
  assert.equal(await search.locator("[data-code]").count(),40);
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.code),firstCode);
  await search.getByText('Рынок РФ').click();
  await search.locator('select').selectOption('Энергетики');
  await search.locator('input').fill('HQD Mandarin Ginger');
  await search.locator('.reference').filter({hasText:'Мандарин и имбирь'}).waitFor();
  assert.equal(await search.locator('[data-code]').count(),0);
  await search.locator('input').fill('');
  await search.locator('select').selectOption('Цикорий');
  await search.locator('.preparations summary').filter({hasText:'Растворимый цикорий'}).click();
  assert.equal(await search.locator('.reference').count(),11);
  assert.equal(await search.locator('.reference button').count(),0);
  await search.locator('input').fill('leroux');
  await search.locator('.preparations').waitFor({state:'detached'});
  await search.locator('[data-world]').click();
  await search.locator('[data-code="3067140044971"]').waitFor();
  assert.equal(await search.locator('input').inputValue(),'leroux');
  assert.equal(await search.locator('select').inputValue(),'Цикорий');
  assert.equal(await market.getAttribute('aria-pressed'),'false');
  await market.click();
  await search.locator('input').fill('черноголовка');
  await search.locator('select').selectOption({label:'Газированные напитки'});
  await p.waitForFunction(()=>[...document.querySelectorAll('#drink-search [data-code]')].every(b=>b.closest('[data-drink]').innerText.includes('Черноголовка')&&b.getAttribute('aria-label').includes('Газированные напитки'))&&document.querySelector('#drink-search [data-code]'));
  await search.locator('input').blur();await shot('search');
  await search.locator('input').fill('черноголовка мандарин');
  await p.waitForFunction(()=>document.querySelectorAll('#drink-search [data-code]').length===5);
  assert.equal(await search.locator('.code-heading').count(),1);
  assert.equal(await search.locator('.same-volume [data-code]').count(),2);
  assert.match(await search.locator('.same-volume .volume').textContent(),/^500\sмл$/);
  const mandarinImage=search.locator('.code-heading .front130 img');
  await mandarinImage.evaluate(el=>el.decode());
  assert((await mandarinImage.evaluate(el=>el.currentSrc)).includes('/art/catalogue/thumb/'));
  await search.locator('.peek').click();
  const fullMandarin=p.locator('#package-peek img.loaded');
  await fullMandarin.waitFor();
  assert(!(await fullMandarin.evaluate(el=>el.currentSrc)).includes('/thumb/'));
  assert.equal(await p.locator('#package-peek [data-check-pack]').count(),5);
  assert.equal(await p.locator('#scanner').count(),0);
  await p.keyboard.press('Escape');
  await search.locator('input').fill('');
  await search.locator('[data-recent-query]').first().click();
  assert.equal(await search.locator('input').inputValue(),'черноголовка мандарин');
  await p.waitForFunction(()=>document.querySelectorAll('#drink-search [data-code]').length===5&&!document.querySelector('#drink-search .picker-list[aria-busy]'));
  const mandarin=search.locator('[data-code="4602441021116"]');
  assert.equal(await mandarin.locator('.gtin').textContent(),'4602441021116');
  assert.equal(await mandarin.locator('.gtin b').textContent(),'1116');
  assert.match(await mandarin.locator(':scope > :first-child').textContent(),/^2\sл$/);
  await mandarin.scrollIntoViewIfNeeded();
  const position=await search.locator('.picker-list').evaluate(e=>e.scrollTop);
  await mandarin.click();await p.click('#return-catalogue');
  await p.locator('#scanner').waitFor({state:'detached'});
  assert.equal(await search.locator('input').inputValue(),'черноголовка мандарин');
  assert.equal(await market.getAttribute('aria-pressed'),'true');
  assert.equal(await search.locator('select').evaluate(el=>el.selectedOptions[0].text),'Газированные напитки');
  assert.equal(await search.locator('.picker-list').evaluate(e=>e.scrollTop),position);
  assert(await mandarin.evaluate(e=>document.activeElement===e));
  assert.match(await mandarin.getAttribute('aria-label'),/Черноголовка.*2\sл.*4602441021116/);
  assert.equal(await search.locator('.picker-list').evaluate(e=>e.getAnimations().length),0);
  await search.locator('input').fill('черноголовка 1116');
  await p.waitForFunction(()=>document.querySelectorAll('#drink-search [data-code]').length===1);
  assert(await mandarin.isVisible());
  await search.locator('input').fill('черноголовка мандарин');
  await search.locator('select').selectOption('Чай');
  await search.getByText('Сбросить фильтры').click();
  assert.equal(await search.locator('select').inputValue(),'');
  assert.equal(await search.getByText('Рынок РФ').getAttribute('aria-pressed'),'false');
  assert.equal(await search.locator('input').first().inputValue(),'черноголовка мандарин');
  await search.locator('[data-code="4602441021116"]').waitFor();
  // During debounce, the previous results must not open the wrong scanner.
  await search.evaluate(d=>{
   const input=d.querySelector('input');
   input.value='фанта персик';input.dispatchEvent(new Event('input'));
   d.querySelector('[data-code="4602441021116"]').click()
  });
  assert.equal(await p.locator('#scanner').count(),0);
  await search.locator('[data-code="6954767440576"]').waitFor();
  await search.locator('input').fill('Гуанабана-Лайм');
  const lime=search.locator('[data-code="4600494687587"]');
  await lime.waitFor();
  assert.match(await lime.innerText(),/Гуанабана-Лайм/);
  assert.equal(await lime.locator('.front130 img').getAttribute('src'),'./art/catalogue/4600494687587.jpg');
  await lime.locator('.front130 img.loaded').waitFor();
  // This package now has both a thumbnail and an original. Lose them in order.
  assert((await lime.locator('img').evaluate(img=>img.currentSrc)).includes('/thumb/'));
  await lime.locator('img').evaluate(img=>img.dispatchEvent(new Event('error')));
  await lime.locator('img').evaluate(img=>img.decode());
  assert(!(await lime.locator('img').evaluate(img=>img.currentSrc)).includes('/thumb/'));
  await lime.locator('img').evaluate(img=>img.dispatchEvent(new Event('error')));
  assert.equal(await lime.locator('.category-still').isVisible(),true);
  await search.locator('input').fill('адреналин');
  await search.locator('[data-code="4600494223013"]').click();
  await p.waitForSelector('#scanner');
  assert(!calls.some(r=>r.args?.op==='product'));
  // Faded ink and moving scratches interrupt every row. The original
  // decoder alone should fail, while the app must recover the OTHER code.
  const worn=await p.evaluate(async source=>{
   const img=new Image();img.src='data:image/png;base64,'+source;await img.decode();
   const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
   const g=c.getContext('2d');g.drawImage(img,0,0);
   const pixels=g.getImageData(0,0,c.width,c.height);
   for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
    const i=4*(y*c.width+x);
    const scratch=Math.abs(x-(50+((y*7)%265)))<=8;
    const value=124+(scratch?12:Math.round(pixels.data[i]/255*12));
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value
   }
   g.putImageData(pixels,0,0);
   const {read}=await import('/scanner/v2/reader.mjs');
   return {raw:read(pixels),file:c.toDataURL().split(',')[1]}
  },require('node:fs').readFileSync('tests/fixtures/4602441021116.png','base64'));
  assert(!worn.raw);
  await p.setInputFiles('#scan-photo',{name:'worn.png',mimeType:'image/png',buffer:Buffer.from(worn.file,'base64')});
  await p.getByText(/Это другой код/).waitFor();
  assert.equal(await p.locator('.product-card').count(),0);
  // A vertical, light-on-dark barcode still needs a full checksum match.
  const barcode=await p.evaluate(async source=>{
   const img=new Image();img.src='data:image/png;base64,'+source;
   await img.decode();
   const c=document.createElement('canvas');
   c.width=img.height;c.height=img.width;
   const g=c.getContext('2d');g.translate(c.width,0);g.rotate(Math.PI/2);
   g.filter='invert(1)';g.drawImage(img,0,0);
   return c.toDataURL().split(',')[1]
  },require('node:fs').readFileSync('tests/fixtures/4600494223013.png','base64'));
  await p.setInputFiles('#scan-photo',{name:'vertical.png',mimeType:'image/png',buffer:Buffer.from(barcode,'base64')});
  await fullPhoto();
  await p.click('.product-card .zoom');
  assert.equal(await p.getAttribute('.viewer img','src'),await p.getAttribute('.product-card img','src'));
  assert.equal(await p.locator('.viewer .pack-cut').count(),0);
  await p.click('.viewer button');await p.waitForSelector('.viewer',{state:'detached'});
  assert.equal(await p.textContent('.product-card h2'),'Adrenaline Rush');
  assert.equal(await p.textContent('.product-cat'),'Энергетики');
  assert.match(await p.getAttribute('.product-card a','href'),/4600494223013$/);
  await shot('adrenaline');
  assert.equal(await p.locator('.taste-panel').count(),0);
  await p.click('#send');
  assert.equal(await p.innerText('#grade-error'),'Выбери оценку.');
  assert.equal(await p.isVisible('#toast'),false);
  await p.click('[data-grade=A]');
  assert.equal(await p.innerText('#grade-error'),'');
  assert.equal(await p.innerText('#send'),'Сохранить оценку · A');
  assert.match(await p.innerText('#meaning'),/80\/100/);
  assert(await p.locator('#send').evaluate(el=>{
   const r=el.getBoundingClientRect();
   return r.bottom<=document.querySelector('nav').getBoundingClientRect().top&&
    document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===el
  }));
  await p.click('#send');
  await p.waitForSelector('.tile');
  await scan('4690363226269');
  await p.waitForSelector('#suggest-product');
  assert.equal(await p.innerText('#scan-read strong'),'4690363226269');
  await shot('unknown');
  // The moderator can triage a failed scan before a user volunteers a photo.
  await p.click('#scanner .dismiss');await p.click('nav [data-tab="3"]');await p.click('#catalogue-queue');
  await p.click('#show-misses');
  await p.waitForSelector('.miss-code');
  assert.equal(await p.locator('.miss-code').first().innerText(),'4690363226269');
  assert.equal(await p.locator('.miss-code').count(),1);
  assert(await p.locator('#misses-list').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('misses');
  await p.context().grantPermissions(['clipboard-write','clipboard-read']);
  await p.click('#copy-misses');
  await p.waitForFunction(async()=>await navigator.clipboard.readText()==='4690363226269');
  await p.click('#misses-back');await p.waitForSelector('#show-misses');
  await scan('4690363226269');
  await p.waitForSelector('#suggest-product');
  await p.click('#suggest-product');
  assert(await p.locator('#package-request button').isDisabled());
  const sample=await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=600;c.height=460;
   const ctx=c.getContext('2d');ctx.fillStyle='#dedede';ctx.fillRect(0,0,c.width,c.height);
   ctx.font='bold 54px Arial';ctx.fillStyle='black';ctx.fillText('TEST DRINK',80,185);
   ctx.fillText('ЛИМОНАД',90,276);
   return c.toDataURL('image/png').split(',')[1]
  });
  const sampleFile={name:'sample.png',mimeType:'image/png',buffer:Buffer.from(sample,'base64')};
  await p.setInputFiles('#package-request input[type=file]:not([capture])',sampleFile);
  await p.waitForSelector('#package-request img:not([hidden])');
  assert(await p.locator('#package-request button').isDisabled());
  await p.check('#package-request input[value=B]');
  await p.fill('#proposal-review','  ');
  assert(await p.locator('#package-request button').isDisabled());
  await p.fill('#proposal-review','  Лёгкая кислинка <мята>  ');
  await p.waitForSelector('#package-request button:enabled');
  assert(await p.locator('#package-request .photo-light').isHidden());
  const gallery=await p.getAttribute('#package-request img','src');
  await p.setInputFiles('#package-request input[capture]',sampleFile);
  await p.waitForSelector('#package-request button:enabled');
  const corrected=await p.getAttribute('#package-request img','src');
  assert(await p.locator('#package-request [role=switch]').isChecked());
  await p.click('#package-request .photo-light');
  const original=await p.getAttribute('#package-request img','src');
  assert.equal(original,gallery);
  assert.notEqual(original,corrected);
  assert.equal(calls.filter(r=>r.args?.op==='suggest_review').length,0);
  await shot('review');
  const label=p.locator('#package-request [name=suggestion]');
  await p.click('#package-request summary');
  await label.fill('Черноголовка Мандарин');
  await label.fill('Adrenaline Rush');
  const hint=p.locator('.proposal-check button').first();
  await hint.waitFor();
  assert.match(await hint.textContent(),/Adrenaline Rush/i);
  await hint.scrollIntoViewIfNeeded();await shot('check-name');
  await hint.click();
  assert.equal(await label.inputValue(),'Adrenaline Rush');
  assert.equal(await p.inputValue('#package-request select'),'Энергетики');
  assert.equal((await p.inputValue('#proposal-review')).trim(),'Лёгкая кислинка <мята>');
  assert(await p.locator('#package-request input[value=B]').isChecked());
  assert.equal(await p.getAttribute('#package-request img','src'),original);
  assert.equal(calls.filter(r=>r.args?.op==='suggest_review').length,0);
  await label.fill('');await p.selectOption('#package-request select','');
  await p.click('#package-request summary');
  await p.click('#package-request button.primary');await p.getByText('Заявка отправлена.',{exact:false}).waitFor();
  const suggestions=calls.filter(r=>r.args?.op==='suggest_review');
  assert.equal(suggestions.length,1);
  assert.equal(suggestions[0].args.body,'Лёгкая кислинка <мята>');
  assert.equal(suggestions[0].args.grade,'B');
  assert.equal(suggestions[0].args.code,'4690363226269');
  assert(suggestions[0].args.image.startsWith('/9j/'));
  assert.equal(suggestions[0].args.image,original.split(',')[1]);
  assert.equal(suggestions[0].args.consent,true);
  await p.click('#scanner .dismiss');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await p.click('nav [data-tab="2"]');await p.click('#my-requests');
  await p.getByText('На проверке',{exact:true}).waitFor();await shot('pending');
  await p.click('#requests-back');await p.click('.scan-start button');
  await p.setInputFiles('#scan-photo','tests/fixtures/4690363226269.png');
  await p.getByText(/Эта упаковка уже на проверке/).waitFor();
  assert(await p.locator('#suggest-product').isHidden());
  await p.click('#scanner .dismiss');await p.click('nav [data-tab="3"]');await p.click('#catalogue-queue');
  await p.waitForSelector('.proposal-review');
  assert.equal(await p.textContent('.proposal-review p'),'Лёгкая кислинка <мята>');
  assert.equal(await p.textContent('.proposal-review .tier'),'B');
  await shot('review-owner');
  await p.waitForSelector('.drink-review img');
  await p.click('[data-read]');
  await p.waitForSelector('[data-read]:enabled',{timeout:35000});
  const read=await p.inputValue('.drink-review input');
  assert.match(read,/TEST|ЛИМОНАД/i,JSON.stringify({errors,read,notice:await p.innerText('.drink-review [role=status]')}));
  await p.fill('.drink-review input','Адреналин');
  await p.locator('[data-similar] button').first().waitFor();
  await p.locator('[data-similar]').scrollIntoViewIfNeeded();await shot('check-owner');
  await p.click('[data-similar] button');
  assert.equal(await p.inputValue('.drink-review input'),'Adrenaline Rush');
  assert.equal(await p.inputValue('.drink-review select'),'Энергетики');
  assert.equal(calls.filter(r=>r.args?.op==='approve').length,0);
  await p.fill('.drink-review input','Тестовый лимонад');await p.selectOption('.drink-review select',{label:'Газированные напитки'});
  await p.click('.drink-review .primary');await p.getByText('Все заявки рассмотрены.').waitFor();
  await p.click('#show-misses');
  await p.getByText('Нет неизвестных кодов.').waitFor();
  await p.click('nav [data-tab="2"]');await p.click('#my-requests');
  await p.getByText('В каталоге · Тестовый лимонад').waitFor();
  await p.click('.request-state button');await p.waitForSelector('.drink-info');
  assert.equal(await p.textContent('.personal-result .tier'),'B');
  assert.match(await p.innerText('main'),/Лёгкая кислинка <мята>/);
  await shot('review-published');
  await p.click('#to-requests');await p.click('#requests-back');await p.click('#browse-drinks');
  await search.locator('input').fill('Тестовый лимонад');
  await search.locator('[data-code="4690363226269"]').waitFor();
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan('4690363226269');await p.waitForSelector('.drink-info');
  assert.equal(await p.textContent('h1'),'Тестовый лимонад');
  await p.click('#edit');
  assert.equal(await p.locator('.taste-panel').count(),0);
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await p.click('nav [data-tab="2"]');await p.click('#browse-drinks');
  await search.locator('select').selectOption({label:'Энергетики'});
  await search.getByText('Рынок РФ').click();
  await search.locator('input').fill('горилла грин буст');
  await search.locator('[data-code="4650243874201"]').click();
  await p.setInputFiles('#scan-photo','tests/fixtures/4680232930564.png');
  await p.getByText(/Это другой код/).waitFor();
  await p.setInputFiles('#scan-photo','tests/fixtures/4650243874201.png');
  assert.equal(await p.textContent('.product-card h2'),'Gorilla Energy Green Boost');
  assert.equal(await p.textContent('.product-cat'),'Энергетики');
  assert.equal(await p.locator('.taste-panel').count(),0);
  await p.click('[data-grade=A]');await p.click('#send');await p.waitForSelector('.tile');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan('4650243874201');await p.waitForSelector('.drink-info');
  assert.equal(await p.textContent('h1'),'Gorilla Energy Green Boost');
  console.log('PASS new energy drink, Russian search, mismatched package, first rating and offline rescan')
  for(const [code,name,cat] of [
   ['3067140044971','Leroux Chicorée Latte','Цикорий'],
   ['4607160292328','Башспирт Белебеевская Перцовая','Настойки'],
   ['4640001732652','Viola Elite Молоко 2,5%','Молоко'],
   ['4660114240677','Архыз Vita негазированная','Вода'],
   ['4610011501432','Добрый Кола Ваниль','Газированные напитки'],
   ['4620001318803','Genesis Yellow Star','Энергетики']
  ]){
   await p.reload();await p.locator('#launch').waitFor({state:'detached'});
   await scan(code);
   assert.equal(await p.textContent('.product-card h2'),name);
   assert.equal(await p.textContent('.product-cat'),cat);
   assert((await p.getAttribute('.product-card a','href')).endsWith('/'+code))
   assert.equal(await p.locator('.taste-panel').count(),0);
   if(cat==='Молоко'){
    await p.click('[data-grade=A]');await p.click('#send');await p.waitForSelector('.tile');
    await p.reload();await p.locator('#launch').waitFor({state:'detached'});
    await scan(code);await p.waitForSelector('.drink-info');
    assert.equal(await p.locator('.taste-summary').count(),0);
    await p.click('#edit');await p.waitForSelector('.product-card');
    assert.equal(await p.locator('.taste-panel').count(),0);
    assert.equal(await p.getAttribute('[data-grade=A]','aria-pressed'),'true');
    assert.equal(await p.inputValue('#body'),'');
    console.log('PASS milk with only a grade, reload and edit without taste or text')
   }
  }
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan('4601751025876');
  const yogurt='Вкуснотеево Питьевой йогурт Черника';
  assert.equal(await p.textContent('.product-card h2'),yogurt);
  assert.equal(await p.textContent('.product-cat'),'Кисломолочные напитки');
  assert.equal(await p.locator('.taste-panel').count(),0);
  await p.click('[data-grade=B]');await p.click('#send');await p.waitForSelector('.tile');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan('4601751026293');await p.waitForSelector('.drink-info');
  assert.equal(await p.textContent('h1'),yogurt);
  assert(await p.locator('#edit').isVisible());
  console.log('PASS five Russian-market categories and shared rating on a second yogurt barcode');
  for(const [code,name,cat] of [
   ['4680074536719','Добрыня Молоко ультрапастеризованное 2,5%','Молоко'],
   ['4630241532396','Добрыня Кефир 2,5%','Кисломолочные напитки'],
   ['4607021850018','Корфовская газированная','Вода'],
   ['4600494668579','Adrenaline Rush Zero Sugar','Энергетики'],
   ['4602441013388','Черноголовка Тархун','Газированные напитки'],
   ['46007742','Черноголовка Байкал','Газированные напитки'],
   ['4600286110774','Сенежская негазированная','Вода']
  ]){
   await p.reload();await p.locator('#launch').waitFor({state:'detached'});
   await scan(code);
   assert.equal(await p.textContent('.product-card h2'),name);
   assert.equal(await p.textContent('.product-cat'),cat);
   await p.getByText('Иллюстрация UDTL').waitFor()
  }
  assert.equal(await p.locator('.taste-panel').count(),0);
  await p.click('[data-grade=B]');await p.click('#send');await p.waitForSelector('.tile');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan('4600286110477');await p.waitForSelector('.drink-info');
  assert.equal(await p.textContent('h1'),'Сенежская негазированная');
  assert(await p.locator('#edit').isVisible());
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan('4600286001638');
  assert.equal(await p.textContent('.product-card h2'),'Сенежская газированная');
  console.log('PASS EAN-8, shared still water rating across sizes and separate sparkling water');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan('4600494521218');
  assert.equal(await p.textContent('.product-card h2'),'Adrenaline Rush Джуси орандж');
  await p.getByText('Иллюстрация UDTL').waitFor();
  await p.waitForFunction(()=>document.querySelector('.product-card img')?.naturalWidth===192);
  assert.equal(await p.locator('.product-card img.pack-cut').count(),0);
  await shot('market');
  assert.equal(await p.locator('.taste-panel').count(),0);
  await p.click('[data-grade=B]');await p.click('#send');await p.waitForSelector('.tile');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan('4600494521218');await p.waitForSelector('.drink-info');
  assert.equal(await p.textContent('h1'),'Adrenaline Rush Джуси орандж');
  await p.click('#edit');
  assert.equal(await p.locator('.taste-panel').count(),0);
  await p.getByText('Иллюстрация UDTL').waitFor();
  console.log('PASS rare categories, artwork attribution, first rating, rescan and edit without taste fields');;
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await p.click('nav [data-tab="2"]');await p.click('#browse-drinks');
  await search.getByText('Рынок РФ').click();
  await search.locator('input').fill('адреналин зеро');
  await search.locator('[data-code="4600494699481"]').click();
  await p.setInputFiles('#scan-photo','tests/fixtures/4600494694202.png');
  await p.getByText(/Это другой код/).waitFor();
  await p.setInputFiles('#scan-photo','tests/fixtures/4600494699481.png');
  assert.equal(await p.textContent('.product-card h2'),'Adrenaline Rush Zero Sugar');
  assert.match(await p.getAttribute('.product-card a','href'),/4600494666612$/);
  await fullPhoto();
  await shot('zero');
  assert.equal(await p.locator('.taste-panel').count(),0);
  await p.click('[data-grade=B]');await p.click('#send');await p.waitForSelector('.tile');
  for(const [code,name] of [['4600494666612','Adrenaline Rush Zero Sugar'],['4600494666681','Adrenaline Rush Zero Sugar'],['4600494694202','Adrenaline Rush']]){
   await p.reload();await p.locator('#launch').waitFor({state:'detached'});
   await scan(code);await p.waitForSelector('.drink-info');
   assert.equal(await p.textContent('h1'),name);
   assert(await p.locator('#edit').isVisible())
  }
  console.log('PASS Russian Zero search, classic mismatch, white alias credit, saved rating and both variants after reload');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan('4600682054016');
  await p.locator('.product-card .cover-invite').waitFor();
  assert.equal(await p.textContent('.product-card h2'),'Flash Up Zero Mode Peach Bilberry');
  assert.equal(await p.textContent('.product-cat'),'Энергетики');
  await shot('flash-up');
  console.log('PASS Flash Up scan opens the verified rating form with the option to add a cover');
  // The browser snapshot can be newer than the barcode function.
  // Emulate an older server without giving the browser a signed product.
  const failedCode='4680232932629';
  const misses=[
   ['0'+failedCode,27,'not_found'],['04690363226269',12,'not_found'],
   ['00000096385074',9,'no_photo'],['00036000291452',3,'not_found']
  ].map(([code,hits,reason])=>({code,hits,reason,day:'2026-12-16'}));
  let old=false,synced=false,photoOffline=true;
  await p.route('**/_stage/fn',async route=>{
   const {args,name}=route.request().postDataJSON();
   if(name!=='drink-barcode')return route.fallback();
   const respond=data=>route.fulfill({json:{data}});
   if(args.op==='misses')return respond(old?{error:'invalid_code'}:{items:misses,more:false,revision:'a'.repeat(64)});
   if(!synced&&args.code===failedCode){
    if(args.op==='lookup')return respond({drink:null});
    if(args.op==='product')return respond({error:photoOffline?'photo_unavailable':'not_found'})
   }
   return route.fallback()
  });
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan(failedCode);
  await p.getByText(/Напиток найден, но фото пока не загрузилось/).waitFor();
  assert.equal(await p.innerText('#scan-read strong'),failedCode);
  assert(await p.locator('#suggest-product').isHidden());
  photoOffline=false;
  await p.click('#scan-action');
  await p.getByText(/В каталоге есть «Lit Energy Лайм-юдзу»/).waitFor();
  assert(await p.locator('#scan-action').isVisible());
  assert(await p.locator('#suggest-product').isHidden());
  assert.equal(await p.locator('.product-card').count(),0);
  await shot('scanner-known');
  synced=true;
  await p.click('#scan-action');
  assert.equal(await p.textContent('.product-card h2'),'Lit Energy Лайм-юдзу');
  assert.equal(await p.textContent('.product-cat'),'Энергетики');
  await shot('scanner-synced');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await p.click('nav [data-tab="3"]');await p.click('#catalogue-queue');
  await p.click('#show-misses');await p.waitForSelector('#copy-priority');
  assert.match(await p.innerText('#misses-status'),/2 из 4.*различаются/);
  assert.match(await p.innerText('#misses-list'),/Уже на сайте · Lit Energy Лайм-юдзу/);
  assert.match(await p.innerText('#misses-list'),/Нет фото/);
  assert(await p.locator('#misses-actions').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('misses-focus');
  await p.click('#copy-priority');
  await p.waitForFunction(async()=>await navigator.clipboard.readText()==='GTIN\tЗапросы\n4690363226269\t12\n0036000291452\t3');
  old=true;await p.click('#misses-reload');
  await p.getByText(/Сканер пока не поддерживает/).waitFor();
  assert(await p.locator('#copy-priority').isHidden());
  console.log('PASS scanner disagreement, no duplicate proposal, ranked selection, photo exclusion and legacy server');
  await p.reload();await p.locator('#launch').waitFor({state:'detached'});
  await scan('4607081900425');
  await p.locator('#scan-status .scan-note').waitFor();
  assert.match(await p.innerText('#scan-status'),/Great Life.*цикорий/i);
  assert(await p.locator('#suggest-product').isHidden());
  assert.equal(await p.locator('.product-card').count(),0);
  await p.setInputFiles('#scan-photo','tests/fixtures/8801048181421.png');
  assert.equal(await p.textContent('.product-card h2'),'Jinro Lemon');
  assert.equal(await p.textContent('.product-cat'),'Соджу');
  console.log('PASS instant chicory explanation and subsequent verified Jinro Lemon scan');
  // Use an independent session so no existing catalogue pin masks the failure.
  const phone=await browser.newPage({viewport:{width:360,height:800},reducedMotion:'reduce'});
  await phone.route(/^https?:/,r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
  phone.on('pageerror',err=>errors.push(err.message));
  phone.setDefaultTimeout(15000);
  const rescan=async()=>{
   await phone.goto(url);await phone.locator('#launch').waitFor({state:'detached'});
   await phone.click('nav [data-tab="2"]');await phone.click('.scan-start button');
   await phone.setInputFiles('#scan-photo','tests/fixtures/4600494223013.png')
  };
  offline=true;
  await rescan();
  await phone.getByText('Иллюстрация UDTL').waitFor();
  assert.equal(await phone.locator('.cover-invite').count(),0);
  await phone.click('[data-grade=B]');await phone.click('#send');await phone.waitForSelector('.tile');
  offline=false;
  await rescan();
  await phone.locator('.drink-main a.catalog-credit[href$="4600494223013"]').waitFor();
  assert.equal(await phone.locator('.cover-invite').count(),0);
  await phone.close();
  console.log('PASS saved with a temporary illustration, loaded the actual cover on rescan without extra photo XP');
  assert.deepEqual(errors,[]);
  console.log('PASS mobile search, missing GTIN, photo, grade and review, history, OCR, moderation, automatic publication and reload')
 }catch(e){for(const p of browser.contexts().flatMap(c=>c.pages()))console.error((await p.locator('body').innerText()).slice(-540));console.error(e);throw e}finally{await browser.close();app.close()}
}
run().catch(()=>process.exitCode=1)
