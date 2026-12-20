// Names are deliberately identical. No live accounts or server writes.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {openPage,tea,other,xpTea}=require('./ratings.cjs');
const name='Ира';
const rows=[
 {...tea,body:'Мой отзыв'}, {...other,body:'Первый отзыв друга',nick:name},
 {...other,image:'c'.repeat(36),name:'Какао',at:10,body:'Второй отзыв друга',nick:name},
 {...other,image:'d'.repeat(36),author:'different',body:'Совсем другой человек',nick:name},
 {...other,image:'e'.repeat(36),author:'different',body:'',nick:name,name:'Без отзыва'}
];
async function silhouettes(browser){
 const page=await browser.newPage();
 await page.addScriptTag({path:require.resolve('../workshop/badges.js')});
 const masks=await page.evaluate(async()=>{
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const outlines=new Set();
  for(let n=2;n<=15;n++){
   const img=new Image();
   img.src=cupBadges.silhouette(n);await img.decode();
   ctx.clearRect(0,0,96,96);ctx.drawImage(img,0,0,96,96);
   const pixels=ctx.getImageData(0,0,96,96).data;
   if(pixels.some((v,i)=>i%4!==3&&v))throw Error('Colour in silhouette '+n);
   const alpha=(x,y)=>pixels[4*(96*y+x)+3];
   if(alpha(48,48)!==255||alpha(5,48)||alpha(90,48))throw Error('Missing cup or exposed frame '+n);
   outlines.add(canvas.toDataURL())
  }
  return outlines.size
 });
 // Colour-only upgrades share an outline. Lids, straws, bases and size changes do not.
 assert(masks>=5);
 await page.close()
}
async function check(browser,width){
 const beforeReset=width===390;
 const {page:p,errors,tab}=await openPage(browser,width,beforeReset?rows:rows.map(r=>({...r,at:xpTea.at+r.at})));
 await p.addInitScript(()=>{
  window.calls=[];
  window.mockAvatar='f'.repeat(36);
  window.failPhotoId='m'.repeat(36);
  window.mockComments=[
   {seq:7,profileId:'123456789',nick:'Старое имя друга',body:'Есть код профиля',created:12345},
   {seq:6,mine:true,nick:'Старое имя',body:'Мой ответ',created:12345,removable:true},
   {seq:5,nick:'Ира',author:'other',body:'Ответ друга',created:12345},
   {seq:4,nick:'Ира',body:'Нет идентификатора',created:12345},
   {seq:3,nick:'<em>Длинное имя</em>'.repeat(3),body:'<script>Комментарий</script>',created:12345,removable:true},
   {seq:2,nick:'Ира',author:'different',body:'Не друг',created:12345}
  ];
  window.people=[
   {id:'123456789',name:'Ира',status:'friend',ticket:'1'},
   {id:'234567891',name:'Олег',status:'incoming',ticket:'2'},
   {id:'345678912',name:'Света',status:'outgoing',ticket:'3'},
   {id:'456789124',name:'Ника',status:'friend',ticket:'4'},
   {id:'567891234',name:'Миша',status:'friend',ticket:'5'}
  ];
  window.communityMock=async({op,target})=>op==='profile'?{data:{id:target,name:'Участник',status:'none',
   ...window.people.find(p=>p.id===target),photos:[],level:1}}:{error:'offline'};
  window.socialRPC=async(op,id)=>{
   window.calls.push({op,id});
   if(op==='list'||op==='sync')return {id:'876543219',items:window.people};
   if(op==='view'&&id==='123456789'){
    if(window.slow)await new Promise(r=>setTimeout(r,480));
    return {...window.people[0],status:window.noLongerFriends?'none':'friend',photos:['b'.repeat(36),'c'.repeat(36)],avatar:'k'.repeat(36)}
   }
   if(op==='view'&&id==='456789124')return {...window.people.find(p=>p.id===id),photos:[],avatar:null};
   if(op==='view'&&id==='567891234')return {...window.people.find(p=>p.id===id),photos:[],avatar:'m'.repeat(36)};
   if(op==='view')return {name:'Участник',id,status:'none'};
   if(op==='decline'||op==='cancel'){window.people=window.people.filter(p=>p.id!==id);return {id,status:'none'}}
   throw Error('Unexpected mutation')
  }
 });
 await p.reload();
 await p.locator('#launch').waitFor({state:'detached'});
 await tab(3);
 const friend=id=>p.locator('[data-friend="'+id+'"]');
 const first=friend('123456789'),empty=friend('456789124'),broken=friend('567891234');
 await first.scrollIntoViewIfNeeded();
 await first.locator('.friend-avatar-photo.loaded').waitFor();
 assert.equal(await first.locator('img').getAttribute('data-photo'),'k'.repeat(36));
 await empty.scrollIntoViewIfNeeded();
 await broken.scrollIntoViewIfNeeded();
 await broken.locator('img[alt="Фото недоступно"]').waitFor({state:'attached'});
 assert.equal(await broken.locator('.friend-avatar-photo.loaded').count(),0);
 assert.equal(await broken.locator('.person-avatar').textContent(),'М');
 await p.waitForFunction(()=>window.calls.some(c=>c.op==='view'&&c.id==='456789124'));
 assert.equal(await empty.locator('img').count(),0);
 assert.equal(await empty.locator('.person-avatar').textContent(),'Н');
 await p.click('[data-requests="1"]');
 await p.waitForSelector('[data-person="234567891"]');
 assert.equal(await p.locator('[data-person] img').count(),0);
 assert.equal(await p.evaluate(()=>window.calls.some(c=>c.op==='view'&&['234567891','345678912'].includes(c.id))),false);
 const firstLookups=await p.evaluate(()=>window.calls.filter(c=>c.op==='view'&&c.id==='123456789').length);
 await p.click('[data-requests="0"]');
 await first.scrollIntoViewIfNeeded();
 await first.locator('.friend-avatar-photo.loaded').waitFor();
 assert.equal(await p.evaluate(()=>window.calls.filter(c=>c.op==='view'&&c.id==='123456789').length),firstLookups);
 await tab(0);await p.click('[data-cat="Чай"]');await p.click('[title="Зелёный чай"]');
 const dialog=p.locator('#member-profile');
 const closed=()=>dialog.waitFor({state:'detached'});
 const close=async()=>{await dialog.locator('.dismiss').click();await closed()};
 const fit=async()=>assert.ok(await p.evaluate(()=>[...document.querySelectorAll('main,.comment,.byline,dialog,.member-content,.member-post,.request')].every(x=>x.scrollWidth<=x.clientWidth+1)));
 const review=body=>p.locator('.review').filter({hasText:body});
 const author=body=>review(body).locator('.byline button');
 const own=review('Мой отзыв');
 await author('Мой отзыв').locator('.review-avatar-photo.loaded').waitFor();
 await author('Первый отзыв').locator('.review-avatar-photo.loaded').waitFor();
 assert.equal(await author('Мой отзыв').locator('img').getAttribute('data-photo'),'f'.repeat(36));
 assert.equal(await author('Первый отзыв').locator('img').getAttribute('data-photo'),'k'.repeat(36));
 assert.equal(await author('Совсем другой человек').locator('img').count(),0);
 assert.equal(await author('Совсем другой человек').locator('.avatar').textContent(),'И');
 await fit();
 await author('Мой отзыв').click();
 assert.equal(await dialog.locator('h2').textContent(),'Мой профиль');
 assert.match(await dialog.innerText(),/876 543 219/);
 assert.equal(await dialog.locator('.member-status').evaluate(el=>getComputedStyle(el).color),
   await dialog.locator('.user-code').evaluate(el=>getComputedStyle(el).color));
 await dialog.locator('.view-account').click();await closed();
 await p.waitForSelector('#settings');await p.click('#discussion-back');
 await p.waitForSelector('.review');
 await author('Первый отзыв').locator('.avatar').click();
 await dialog.locator('.view-account').waitFor();
 assert.deepEqual(await dialog.locator('.member-post p').allTextContents(),['Первый отзыв друга','Второй отзыв друга']);
 assert.match(await dialog.innerText(),/123 456 789/);
 await fit();await p.keyboard.press('Escape');await closed();
 assert.ok(await author('Первый отзыв').evaluate(b=>b===document.activeElement));
 await author('Совсем другой человек').click();
 assert.deepEqual(await dialog.locator('.member-post p').allTextContents(),['Совсем другой человек']);
 assert.equal(await dialog.locator('.view-account,.stats,[data-social],img,.user-code').count(),0);
 await close();
 await own.locator('.chat').click();await own.locator('textarea').fill('Незаконченный текст');
 const comment=body=>own.locator('.comment').filter({hasText:body}).locator('.author-link');
 await comment('Мой ответ').locator('.review-avatar-photo.loaded').waitFor();
 await comment('Есть код профиля').locator('.review-avatar-photo.loaded').waitFor();
 await comment('Ответ друга').locator('.review-avatar-photo.loaded').waitFor();
 assert.equal(await comment('Мой ответ').locator('img').getAttribute('data-photo'),'f'.repeat(36));
 assert.equal(await comment('Есть код профиля').locator('img').getAttribute('data-photo'),'k'.repeat(36));
 assert.equal(await comment('Ответ друга').locator('img').getAttribute('data-photo'),'k'.repeat(36));
 assert.equal(await comment('Нет идентификатора').locator('img').count(),0);
 assert.equal(await comment('Не друг').locator('img').count(),0);
 await comment('Ответ друга').scrollIntoViewIfNeeded();
 const top=()=>p.locator('main').evaluate(el=>el.scrollTop);
 const prev=await top();
 await comment('Ответ друга').click();
 await dialog.locator('.view-account').waitFor();
 assert.equal(await dialog.locator('.member-post').count(),3);
 await dialog.locator('.view-account').click();await closed();
 await p.waitForSelector('#peer .mine-row');
 assert.equal(await p.locator('#peer .level-cup').count(),beforeReset?1:0);
 assert.equal(await p.locator('#peer [data-inspect]').count(),beforeReset?1:0);
 assert.equal(await p.locator('#peer .cup-lock').count(),0);
 assert.equal(await p.locator('#peer .cup-silhouette').count(),beforeReset?0:1);
 if(beforeReset){
  assert.equal(await p.textContent('#peer .level-material'),'Еле живой');
 }else{
  const shadow=p.locator('#peer .cup-badge.sealed');
  assert.equal(await shadow.getAttribute('role'),'img');
  assert.equal(await p.locator('#peer .level-material,#peer .cup-badge :is(img,canvas,.cup-chip)').count(),0);
  assert.doesNotMatch(await p.innerText('#peer .level-card'),/Стакан скрыт|Снова целый/);
  assert(await shadow.locator('.cup-silhouette').evaluate(el=>
   getComputedStyle(el).maskImage.includes(cupBadges.silhouette(3))));
  await shadow.click();
  assert.equal(await p.locator('.cup-dialog').count(),0)
 }
 assert.equal(await p.textContent('#peer .level-line b'),beforeReset?'Уровень 1':'Уровень 3');
 assert.equal(await p.textContent('#peer .level-line span'),beforeReset?'0 XP':'100 XP');
 assert.equal(await p.textContent('#peer .level-row small'),'Достижения · 2 из 12');
 assert.equal(await p.locator('#peer #achievements').count(),0);
 assert.match(await p.textContent('#friends-back'),/К комментарию/);
 await p.click('#taste-open');
 assert.equal(await p.textContent('.taste-dial b'),'80%');
 await p.click('.taste-rows .taste-row');await p.click('#to-friend');
 await p.waitForSelector('.taste-hero');await p.click('#friends-back');
 assert.match(await p.textContent('#friends-back'),/К комментарию/);
 await p.click('#friends-back');
 assert.ok(Math.abs((await top())-prev)<2);
 assert.equal(await own.locator('textarea').inputValue(),'Незаконченный текст');
 assert.equal(await own.locator('.chat').getAttribute('aria-expanded'),'true');
 await comment('Есть код профиля').click();
 await dialog.locator('.view-account').waitFor();
 assert.equal(await dialog.locator('.identity strong').textContent(),'Ира');
 assert.equal(await dialog.locator('.member-post').count(),3);await close();
 await comment('Мой ответ').click();
 assert.equal(await dialog.locator('.identity strong').textContent(),'Ира');await close();
 const count=()=>p.evaluate(()=>window.calls.length);
 const before=await count();
 await comment('Нет идентификатора').click();
 assert.equal(await dialog.locator('.member-post').count(),1);
 assert.equal(await dialog.locator('.stats,.user-code,.view-account').count(),0);
 assert.equal(await count(),before);await close();
 await comment('Комментарий').click();await fit();
 assert.equal(await dialog.locator('em,script').count(),0);
 assert.match(await dialog.textContent(),/<script>Комментарий/);
 await close();
 await p.evaluate(()=>window.slow=true);
 await comment('Ответ друга').click();
 await p.keyboard.press('Escape');await closed();
 await comment('Нет идентификатора').click();
 await p.waitForTimeout(540);
 assert.equal(await dialog.locator('.view-account,.stats').count(),0);await close();
 await p.evaluate(()=>{window.slow=false;window.noLongerFriends=true});
 await comment('Ответ друга').click();
 assert.equal(await dialog.locator('.view-account,.stats').count(),0);await close();
 await tab(3);await p.click('[data-requests="1"]');
 await p.click('[data-person="345678912"] .person-link');
 assert.equal(await p.textContent('#peer .request-label'),'Заявка отправлена');
 await p.click('#friends-back');
 await p.click('[data-person="234567891"] .person-link');
 assert.equal(await p.textContent('#peer .request-label'),'Входящая заявка');
 await p.click('#peer [data-social=decline]');await p.waitForSelector('#peer [data-social=request]');
 await p.click('#friends-back');
 await p.locator('[data-person="234567891"]').waitFor({state:'detached'});
 await p.click('#find-friends');await p.fill('#people-query','456789123');await p.click('.id-search button');
 await p.click('.person-link');assert.match(await p.textContent('#peer .user-code'),/456 789 123/);
 await p.click('#friends-back');assert.equal(await p.inputValue('#people-query'),'456789123');
 assert.deepEqual(await p.evaluate(()=>window.calls.filter(x=>!['view','sync','list'].includes(x.op))),[{op:'decline',id:'234567891'}]);
 assert.equal(await p.evaluate(()=>window.writes),0);
 assert.deepEqual(errors,[]);
 console.log('PASS',width,'author profiles, same names, privacy, return, comments, requests and ID search');
 await p.close()
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{await silhouettes(browser);for(const width of [320,390,900])await check(browser,width)}finally{await browser.close()}
})().catch(err=>{console.error(err.message.slice(0,600),err.stack?.split('\n').slice(-5));process.exitCode=1});
