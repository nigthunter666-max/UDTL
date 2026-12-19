import {names,fold} from '../supabase/functions/profile-style/brands121.mjs';
export {brandIndex,brandNames} from '../supabase/functions/profile-style/brands121.mjs';
import {collections,complete,gradeFor,ownsDrink} from '../supabase/functions/profile-style/collections.mjs?v=1.3.0';

const star='M12 3l2.9 5.9 6.5 1-4.7 4.6 1.1 6.5-5.8-3.1L6.2 21l1.1-6.5-4.7-4.6 6.5-1Z';
const crown='M3 6l5 4 4-7 4 7 5-4-2 12H5zM6 22h12';
const bell='M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21h4';
const share='M12 16V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2';
const symbols=[['heart','Нравится','♥'],['fire','Огонь','🔥'],['clap','Браво','👏']];
const medalKey=id=>id.startsWith('founder-')?'founder':id;
const brandKey=g=>'brand:'+g.label;
const tierNames=['Обычная','Необычная','Редкая','Эпическая','Легендарная','Эксклюзивная'];
export function rarity(id,status){
 if(id==='founder')return {tier:5,name:tierNames[5],label:'Только до выхода 1.0'};
 const total=status?.total,n=status?.counts?.[id]||0;
 if(!total||!n)return null;
 const pct=100*n/total,tier=pct>=50?0:pct>=20?1:pct>=5?2:pct>=1?3:4;
 const value=pct<.1?'<0,1':(Math.floor(pct*10)/10).toLocaleString('ru');
 return {tier,name:tierNames[tier],label:value+'% · '+n+' из '+total}
}
function near(groups,owned){
 return groups.filter(g=>g.done>0&&g.done<g.rows.length&&!owned.includes(brandKey(g)))
  .sort((a,b)=>(a.rows.length-a.done)-(b.rows.length-b.done)||b.done-a.done||a.idx-b.idx)
}
function poster(art,title,subtitle,level,owner){
 const c=document.createElement('canvas');c.width=1080;c.height=1350;
 const ctx=c.getContext('2d'),accent=['#acdfff','#70f6b6','#77dfff','#d9afff','#ffd472','#9af8ef'][level?.tier??0];
 const sky=ctx.createRadialGradient(540,521,8,540,540,855);
 sky.addColorStop(0,accent);sky.addColorStop(.4,'#1b385d');sky.addColorStop(1,'#060f22');
 ctx.fillStyle=sky;ctx.fillRect(0,0,1080,1350);
 ctx.lineWidth=2;ctx.strokeStyle=accent+'39';
 for(let i=0;i<13;i++){
  ctx.beginPath();ctx.ellipse(540,512,323+12*i,323+12*i,0,0,Math.PI*2);ctx.stroke()
 }
 ctx.fillStyle='#06132da8';ctx.fillRect(0,975,1080,375);
 ctx.textAlign='center';
 function line(text,y,size,color='#fff',weight=750){
  ctx.fillStyle=color;ctx.font=weight+' '+size+'px system-ui, sans-serif';ctx.fillText(text,540,y,938)
 }
 line('UDTL',111,62,accent,900);
 ctx.drawImage(art,180,152,720,720);
 line(level?.name||'Медаль получена',920,43,accent);
 line(title,1084,76);
 line(subtitle,1158,37,accent,650);
 line(owner,1270,42);
 return c
}

// All state and in-flight work are scoped to one signed-in app instance.
export function createCollector(api){
 const {esc,glyph,chevron,progressBar,toast,confirmPulse,activeMotion,rpc,verify,awardImage,
  line102,label102,brandArt,nick,inspectAward,exportCard,open100,all,me,design}=api;
 let status,pending,stamp=0,source,catalogue;
 const held=()=>status?.owned||[];
 const groups=()=>{
  const data=all();
  if(source!==data){source=data;catalogue=collections(data,me)}
  return catalogue
 };
 async function sync(force=false){
  if(pending){if(!force)return pending;await pending.catch(()=>{})}
  if(!force&&status&&Date.now()-stamp<60000)return status;
  const task=verify().then(value=>{
   if(!Array.isArray(value?.owned))throw Error('offline');
   stamp=Date.now();return status=value
  }).finally(()=>{if(task===pending)pending=null});
  pending=task;return task
 }
 async function set(op,value){
  await sync();
  const next=await rpc(op,{value});
  if(!next?.owned)throw Error('offline');
  status=next;stamp=Date.now();return next
 }
 const available=g=>held().includes(brandKey(g))||complete(g);
 const prize=g=>{
  const award=line102(g.label,g.done,g.rows.length);
  if(g.energy)award.goal=g.rows.length<2?'Медаль откроется, когда в РФ подтвердят минимум два вкуса.':
   complete(g)?'Собраны все вкусы линейки РФ.':'Оцени все вкусы из списка «Для медали». Объём банки не важен.';
  return {...award,earned:available(g),retained:!complete(g)&&available(g),pendingLine:g.energy&&g.rows.length<2}
 };
 function chip(id){
  const level=rarity(id,status);
  return level?'<span class="rarity110 tier'+level.tier+'">'+level.name+' · '+esc(level.label)+'</span>':''
 }
 function target(){
  return groups().find(g=>g.label===status?.favorite&&g.rows.length>1)||near(groups(),held())[0]
 }
 function tracker(g){
  return '<button class="track110" data-track110="'+g.idx+'">'+
   glyph(status?.favorite===g.label?star:crown)+'<span><small>'+(status?.favorite===g.label?'Избранная линейка':'Ближайшая награда')+'</small>'+
   '<b>'+esc(g.label)+'</b>'+progressBar(g.done,g.rows.length)+'</span><strong>'+g.done+' / '+g.rows.length+'</strong>'+chevron+'</button>'
 }
 async function home(el,back,tab=0,source='Рейтинг'){
  const area=el.querySelector('.track-slot110');
  if(!area)return;
  const draw=()=>{
   if(!area.isConnected)return;
   const g=target(),news=status?.alerts&&status.news?.filter(n=>n.unread);
   area.innerHTML=(g?tracker(g):'')+(news?.length?'<button data-news110>'+glyph(bell)+'<span>'+esc(news[0].name||'Друг')+' · '+label102(news[0].medal)+'</span>'+chevron+'</button>':'');
   area.hidden=!area.childElementCount;
   area.onclick=e=>{
    if(e.target.closest('[data-news110]'))open100('collectors',back(),source,tab);
    else if(e.target.closest('[data-track110]'))open100('collections',back(),source,tab,{idx:g.idx})
   }
  };
  draw();
  try{await sync();draw()}catch{/* Progress stays usable without the social service. */}
 }
 function overview(list,friend){
  const next=near(list,held()).slice(0,3);
  const completed=list.filter(available).length;
  const compare=friend?list.filter(g=>g.rows.length>=2&&g.rows.every(r=>gradeFor(r,friend))).length:0;
  let common=0,mine=0,theirs=0;
  if(friend)for(const g of list)for(const row of g.rows){
   const f=gradeFor(row,friend);
   if(row.mine&&f)common++;else if(row.mine)mine++;else if(f)theirs++
  }
  const stats=(items)=>'<div class="stats110">'+items.map(([v,k])=>'<span><b>'+v+'</b>'+k+'</span>').join('')+'</div>';
  return '<section class="vault110" data-near110>'+
   '<div><h2>'+(friend?'Вкусы и линейки':'Ближайшие медали')+'</h2><button data-board110>'+glyph(crown)+'Рейтинг</button></div>'+
   (friend?'<p>Собрано сейчас · ты '+list.filter(complete).length+' · '+esc(friend.name)+' '+compare+'</p>'+
    stats([[common,'Общие'],[mine,'Только у тебя'],[theirs,'Только у друга']]):
    (next.length?'<div class="podium110">'+next.map(g=>'<button data-jump110="'+g.idx+'">'+awardImage(prize(g))+
     '<b>'+esc(g.label)+'</b><span>Ещё '+(g.rows.length-g.done)+'</span></button>').join('')+'</div>':
     '<p>'+(completed?'Все доступные медали за начатые линейки получены':'Оцени первый вкус из линейки, чтобы увидеть ближайшие награды.')+'</p>'))+'</section>'
 }
 // Count a verified flavour once even if multiple package labels are in the rating.
 function lookup(query){
  const term=fold(query);
  if(!term||/^\d+$/.test(term))return;
  const idx=names.findIndex(words=>words.includes(term));
  if(idx>=0)return groups().find(g=>g.idx===idx)
 }
 function stats(g){
  let sum=0,n=0;
  for(const row of g.rows){
   const scores=(row.matches||[row.d]).filter(d=>Number.isFinite(d?.points)).map(d=>d.points);
   if(scores.length){sum+=scores.reduce((a,b)=>a+b,0)/scores.length;n++}
  }
  const word=n%100>=11&&n%100<=14?'вкусов':n%10===1?'вкус':n%10>=2&&n%10<=4?'вкуса':'вкусов';
  const score=n?'Средний балл · '+(sum/n).toLocaleString('ru',{maximumFractionDigits:1})+' из 100 · '+n+' '+word:'Пока нет оценок линейки';
  const owners=status?.counts&&g.rows.length>=2?'Обладатели медали · '+(status.counts[brandKey(g)]||0).toLocaleString('ru'):'';
  return {score,owners}
 }
 function nextTaste(predict,ignored,key,seen){
  const pool=near(groups(),held()).sort((a,b)=>Number(b.label===status?.favorite)-Number(a.label===status?.favorite));
  for(const g of pool){
   const remaining=g.rows.filter(r=>!r.mine&&!(r.matches||[r.d]).some(d=>d&&(ignored.has(key(d))||seen.has(key(d)))));
   if(!remaining.length)continue;
   let row,high=-Infinity;
   for(const r of remaining){
    const value=predict(r.d||{name:r.name,cat:'Энергетики'});
    if(value>high){high=value;row=r}
   }
   if(row)return {g,row}
  }
 }
 function focus(g,friend){
  if(friend){
   const both=g.rows.filter(r=>r.mine&&gradeFor(r,friend)).length;
   return '<div class="compare110">Общих вкусов · '+both+' из '+g.rows.length+'</div>'
  }
  if(g.rows.length<2&&status?.favorite!==g.label)return '';
  const on=status?.favorite===g.label,{score,owners}=stats(g);
  return '<p class="stats140">'+esc(score)+(owners?'<br>'+esc(owners):'')+'</p>'+
   (available(g)?chip(brandKey(g)):'')+
   (prize(g).retained?'<p class="note100">Медаль сохранена навсегда.</p>':'')+
   '<button class="fav110" title="Избранная линейка" data-fav110 aria-pressed="'+on+'">'+glyph(star)+(on?'В избранном · Убрать':'Сделать избранной')+'</button>'
 }
 async function favorite(button,g){
  if(button.disabled)return;
  button.disabled=true;
  try{
   const next=await set('favorite',status?.favorite===g.label?'':g.label);
   const on=next.favorite===g.label;
   button.setAttribute('aria-pressed',String(on));
   button.innerHTML=glyph(star)+(on?'В избранном · Убрать':'Сделать избранной');
   confirmPulse();toast(on?'Прогресс появится на главной':'Линейка убрана из избранного')
  }catch{toast('Не удалось сохранить. Повтори попытку.')}
  finally{button.disabled=false}
 }
 function setAura(card,value){
  if(card?.isConnected)card.dataset.aura110=['ice','sun'].includes(value)?value:''
 }
 async function aura(card,code){
  try{setAura(card,(code?await rpc('peer',{code}):await sync()).aura)}catch{}
 }
 async function board(root,back){
  root.innerHTML='<p role="status">Собираем рейтинг…</p>';
  try{
   await sync();const {rows}=await rpc('board',{});
   if(!root.isConnected)return;
   const paint=()=>{
    const s=status,news=s.news||[];
    const options=[['','Без сияния',true],['ice','Северное сияние',s.owned.includes('founder')],['sun','Закат',s.owned.some(m=>m.startsWith('brand:'))]];
    root.innerHTML='<section class="surface slab100"><h2>Собрано линеек</h2>'+
     rows.map(r=>'<div class="rank110'+(r.me?' self110':'')+'"><strong>'+r.pos+'</strong><span><b>'+esc(r.me?'Ты':r.name)+'</b><small>Всего медалей · '+r.medals+'</small></span><b>'+r.n+'</b></div>').join('')+
     '<p class="note100">При равном числе линеек учитываем все медали. Здесь видны только друзья с обновлёнными наградами.</p></section>'+
     '<section class="surface slab100"><h2>Редкие награды друзей</h2>'+
     '<button data-alert110 role="switch" aria-checked="'+s.alerts+'">Уведомления в UDTL <i></i></button>'+
     (s.alerts?(news.length?news.map(n=>'<div class="news110">'+glyph(star)+'<span><b>'+esc(n.name||'Друг')+'</b><small>'+label102(n.medal)+' · '+new Date(n.earned).toLocaleDateString('ru',{month:'short',day:'numeric'})+'</small></span></div>').join(''):'<small>Новых наград за 30 дней пока нет.</small>'):'')+'</section>'+
     '<section class="surface slab100"><h2>Сияние профиля</h2><div class="lights110" data-aura110="'+s.aura+'"><b>'+esc(nick())+'</b><span>Медали · '+s.owned.length+'</span></div>'+
     options.map(([key,label,allowed])=>'<button data-light110="'+key+'" aria-pressed="'+(s.aura===key)+'" '+(allowed?'':'disabled')+'>'+label+
      (allowed?(s.aura===key?' ✓':''):' · '+(key==='ice'?'Основатель':'Собери линейку'))+'</button>').join('')+
     '<small>Сияние дополняет выбранный фон. Его видят и друзья.</small></section>';
    root.onclick=async e=>{
     const b=e.target.closest('button');
     if(!b||b.disabled)return;
     const toggle=b.hasAttribute('data-alert110');
     root.inert=true;
     try{
      await set(toggle?'alerts':'aura',toggle?!s.alerts:b.dataset.light110);
      if(!root.isConnected)return;
      paint();root.inert=false;
      root.querySelector(toggle?'[data-alert110]':'[data-light110="'+b.dataset.light110+'"]')?.focus({preventScroll:true});confirmPulse()
     }catch{toast('Не удалось сохранить настройку. Попробуй ещё раз.')}
     finally{root.inert=false}
    }
   };
   paint();
   if(status.alerts&&status.news?.some(n=>n.unread))set('seen','').catch(()=>{})
  }catch{
   root.innerHTML='<p role="status">Не удалось загрузить рейтинг.</p><button class="ghost">Повторить</button>';
   root.querySelector('button').onclick=()=>board(root,back)
  }
 }

 function animate(stage,a,id){
  const level=rarity(id,status);
  if(!stage?.isConnected||!level||level.tier<2||!activeMotion())return;
  stage.querySelector('.orbit110')?.remove();
  const orbit=document.createElement('span');orbit.className='orbit110 tier'+level.tier;
  stage.append(orbit);
  const anim=orbit.animate([{opacity:0,transform:'rotate(-60deg) scale(.8)'},{opacity:1,offset:.29},
   {opacity:0,transform:'rotate(100deg) scale(1.09)'}],{duration:900,easing:'cubic-bezier(.15,.72,.24,1)'});
  anim.onfinish=()=>orbit.remove()
 }
 function shareMedal(a,id){
  const level=rarity(id,status);
  const title=a.brand||a.name;
  const subtitle=id==='founder'?'Участник № '+String(a.number).padStart(5,'0'):level?'Получили '+level.label+' участников':'Коллекция наград UDTL';
  exportCard(()=>{
   const art=document.createElement('canvas');art.width=art.height=800;
   window.UDTLMedals.draw(art,design(a),0);
   return poster(art,title,subtitle,level,nick())
  })
 }
 async function decorate(dialog,a,friend,code){
  const id=medalKey(api.shelfId(a));
  const slot=document.createElement('div');slot.className='award110';slot.setAttribute('aria-live','polite');
  dialog.querySelector('.award-total').before(slot);
  const stage=dialog.querySelector('.award-stage,.mint-stage');
  const ready=()=>slot.isConnected&&dialog.open;
  const claim={medal:id,...(friend&&code?{code}:{})};
  async function load(){
   try{
    await sync();
    if(!ready())return;
    if(a.earned&&!friend)animate(stage,a,id);
    if(a.retained)dialog.querySelector('#award-name + p').textContent='Медаль сохранена. Сейчас оценено '+a.count+' из '+a.target+' вкусов.';
    const rank=chip(id);
    const shareButton=a.earned&&!friend?'<button data-share110>'+glyph(share)+'Поделиться</button>':'';
    slot.innerHTML=(rank?'<details><summary>'+rank+'</summary><small>'+(id==='founder'?'Новая выдача закрыта.':'Доля среди участников с подтверждёнными наградами. Редкая — менее 20%, эпическая — менее 5%, легендарная — менее 1%.')+'</small></details>':'')+shareButton+'<div class="react110"></div>';
    const shareEl=slot.querySelector('[data-share110]');
    if(shareEl)shareEl.onclick=()=>shareMedal(a,id);
    if(!a.earned||friend&&!code)return;
    const host=slot.querySelector('.react110');
    const paint=data=>{
     if(!ready())return;
     if(!data.earned){host.replaceChildren();return}
     host.innerHTML=symbols.filter(([key])=>friend||data.counts[key]).map(([key,label,icon])=>{
      const tag=friend?'button':'span';
      return '<'+tag+' aria-label="'+label+' · '+(data.counts[key]||0)+'" '+(friend?'data-react110="'+key+'" aria-pressed="'+(data.mine===key)+'"':'')+'>'+icon+' '+(data.counts[key]||0)+'</'+tag+'>'
     }).join('');
     host.onclick=async e=>{
      const b=e.target.closest('button');
      if(!b||host.inert)return;
      host.inert=true;
      try{
       const key=b.dataset.react110;
       const next=await rpc('reaction',{...claim,value:data.mine===key?'':key});
       if(!ready())return;
       paint(next);host.inert=false;confirmPulse();
       const control=host.querySelector('[data-react110="'+key+'"]');
       if(api.keyboard())control?.focus({preventScroll:true});
       else if(activeMotion())control?.animate([{transform:'scale(.94)'},{transform:'scale(1.06)'},{transform:'scale(1)'}],{duration:205,easing:'ease-out'})
      }catch{
       if(!ready())return;
       host.querySelector('[role=status]')?.remove();
       host.insertAdjacentHTML('beforeend','<small role="status">Не удалось сохранить реакцию. Попробуй ещё раз.</small>')
      }
      finally{host.inert=false}
     }
    };
    paint(await rpc('detail',claim))
   }catch{
    if(!ready())return;
    const retry=document.createElement('button');retry.textContent='Обновить награды';
    retry.onclick=()=>{retry.disabled=true;load()};
    slot.replaceChildren(retry)
   }
  }
  await load()
 }
 function locate(list,d){
  if(!d)return;
  for(const g of list){
   const row=g.rows.find(row=>ownsDrink(row,d));
   if(row)return {g,row};
   if(g.other?.includes(d))return {g}
  }
 }
 function scan(node,product){
  if(!node.isConnected)return;
  const {cat,name,d}=product,own=d?.ratings.find(row=>row.author===me);
  let hit=locate(groups(),d);
  if(!hit&&!d&&cat&&name){
   const sample={name,cat,ratings:[]};
   hit=locate(collections([...all(),{items:[sample]}],me),sample)
  }
  if(!own&&!hit){node.remove();return}
  node.className='scan110';
  let text=own?'<strong>Ты уже оценил этот напиток · '+esc(own.grade)+'</strong>':'';
  if(hit){
   const {g,row}=hit,total=g.rows.length;
   text+='<span>'+esc(g.label)+(total?' · '+g.done+' из '+total:'')+'</span>';
   if(!row)text+='<small>Вне зачёта. Этот вкус не входит в линейку РФ.</small>';
   else if(total<2)text+='<small>Для открытия медали нужно подтвердить ещё один вкус в РФ.</small>';
   else text+=progressBar(g.done,total)+'<small>'+(own?'Повторная оценка не изменит прогресс':
    row.mine?'Этот вкус уже засчитан в другой упаковке.':
    'После оценки · '+(g.done+1)+' из '+total+(g.done+1===total?' · Линейка собрана!':''))+'</small>'
  }
  node.innerHTML=text
 }
 async function completed(drink,previous){
  const hit=!previous&&locate(groups(),drink);
  const group=hit?.row&&complete(hit.g)&&!held().includes(brandKey(hit.g))&&hit.g;
  try{
   const next=await sync(true);
   if(!group||!next.owned.includes(brandKey(group))||hit.row.matches?.some(d=>d!==drink&&d.ratings.some(r=>r.author===me)))return;
   await brandArt();
   if(!api.alive()||document.hidden||document.querySelector('dialog[open]'))return;
   inspectAward({...prize(group),completed:true},true)
  }catch{/* Retry verification when the catalogue is opened again. */}
 }
 return {groups,lookup,stats,nextTaste,home,overview,focus,prize,available,favorite,held,sync,board,aura,decorate,animate,completed,scan,chip}
}
