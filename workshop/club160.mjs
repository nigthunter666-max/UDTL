// Optional 1.6 screens. Loaded only when a member opens one of the five entry points.
const titles={league:'Народная лига',boards:'Мои тир-листы',social:'Публикации',season160:'Сезон',replay:'UDTL Replay'};
const months=['Полярная звезда','Ледяное сердце','Первая капля','Цветение','Лаймовый сад','Солнечный свет','Манговый закат','Ягодный лёд','Янтарь','Пряный клён','Туман','Северное небо'];
const hueOf=start=>(190+Number(start.slice(5,7))*37)%360;
const seasonName=start=>months[Number(start.slice(5,7))-1];
const date=(v,format={day:'numeric',month:'long'})=>new Date(v).toLocaleDateString('ru-RU',{...format,timeZone:'Europe/Moscow'});
const month=v=>date(v,{month:'long',year:'numeric'}).replace(' г.','');
const year=v=>v.slice(0,4);
const palettes={ocean:['#082852','#07628f','#72f7ed'],berry:['#321658','#972564','#ffc4dd'],dawn:['#31194d','#aa423c','#ffe08c']};
const errors={closed:'Раунд завершён. Открой актуальную сетку.',limit:'Слишком много публикаций за короткое время. Попробуй позже.',member:'Сначала открой профиль и настрой имя.',board:'Состав списка изменился. Убери недоступные напитки.',missing:'Публикация недоступна.',locked:'Сначала выполни задания сезона.',photo:'Попробуй другую фотографию.',drink:'Не удалось найти напиток в каталоге.',invalid:'Проверь заполненные поля.'};
const themes={ocean:'Океан',berry:'Малина',dawn:'Закат'};
const tones=['#ff9199','#ffbf80','#ffe799','#9cebc2','#92dafa','#c2b5fe','#ffadd7','#89e8df'];
const idList=b=>b.rows.flatMap(r=>r.ids);
const contrast=color=>{
 const [r,g,b]=color.match(/[0-9a-f]{2}/gi).map(s=>parseInt(s,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b>.18?'#061326':'#fff'
};
const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
const animate=(el,x=0)=>{if(el&&motion())el.animate?.([{opacity:.55,transform:'translate('+x+'px,5px)'},{opacity:1,transform:'none'}],{duration:225,easing:'cubic-bezier(.2,.8,.25,1)'})};
const icons={
 trophy:'M6 3H18V9A6 6 0 0 1 6 9ZM6 5H2V7Q2 12 7 12M18 5H22V7Q22 12 17 12M12 15V20M7 21H17',
 plus:'M12 5V19M5 12H19',share:'M12 15V2M7 7L12 2L17 7M5 10H3V21H21V10H19',
 heart:'M12 21L3 12C-2 4 7 0 12 6C17 0 26 4 21 12Z',comment:'M3 4H21V17H11L5 21V17H3Z',
 up:'M6 15L12 9L18 15',down:'M6 9L12 15L18 9',cross:'M6 6L18 18M6 18L18 6',
 back:'M15 5L8 12L15 19',next:'M9 5L16 12L9 19',pause:'M8 5V19M16 5V19',play:'M6 4L19 12L6 20Z'
};
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const mini=(key,act,label)=>`<button type="button" class="micro" data-act="${act}" aria-label="${label}">${icon(key)}</button>`;
function badge(start,earned=true){
 const h=hueOf(start),season=Math.floor(Number(start.slice(5,7))%12/3);
 const ray=['M90 36V88M80 44L90 55L100 44M75 58L90 72L105 58','M90 78Q60 54 90 38Q120 54 90 78Z','M90 37V65M78 42L86 67M102 42L94 67','M90 75Q74 65 90 37Q106 65 90 75ZM90 47V80'][season];
 const teeth=Array.from({length:48},(_,i)=>{const a=i*Math.PI/24,r=i%2?70:75;return (90+Math.sin(a)*r)+','+(90-Math.cos(a)*r)}).join(' ');
 return `<svg class="coin160" viewBox="0 0 180 180" aria-hidden="true" style="--metal:${h};${earned?'':'filter:grayscale(.85)'}">
 <defs><linearGradient id="rim160" x2="0.8" y2="1"><stop stop-color="#fff"/><stop offset=".27" stop-color="hsl(${h} 86% 76%)"/><stop offset=".49" stop-color="#f8ffff"/><stop offset=".65" stop-color="hsl(${h} 74% 40%)"/><stop offset="1" stop-color="#eaffff"/></linearGradient>
 <radialGradient id="deep160" cx=".35" cy=".2" r=".85"><stop stop-color="hsl(${h} 85% 50%)"/><stop offset="1" stop-color="#071831"/></radialGradient></defs>
 <polygon points="${teeth}" fill="url(#rim160)" stroke="#d4fcff"/><circle cx="90" cy="90" r="63" fill="url(#deep160)" stroke="#122d54" stroke-width="3"/>
 <g stroke="url(#rim160)" fill="none">${Array.from({length:6},(_,i)=>`<path d="${ray}" stroke-width="4" transform="rotate(${60*i} 90 90)"/>`).join('')}
 <circle cx="90" cy="90" r="58" stroke-dasharray="2 4"/></g>
 <path d="M90 60C80 75 68 87 68 98A22 22 0 0 0 112 98C112 87 100 75 90 60Z" fill="url(#rim160)" stroke="#e9ffff"/>
 <text x="90" y="106" text-anchor="middle" fill="#152947" font-size="21" font-weight="950">${start.slice(5,7)}</text></svg>`
}
function poster(theme,heading,sub,rows){
 const c=document.createElement('canvas');c.width=1080;c.height=1350;
 const g=c.getContext('2d'),[a,b,light]=palettes[theme],fill=g.createLinearGradient(0,0,1000,1300);
 fill.addColorStop(0,a);fill.addColorStop(1,b);g.fillStyle=fill;g.fillRect(0,0,1080,1350);
 g.strokeStyle=light+'50';g.lineWidth=2;
 for(let i=0;i<32;i++){g.beginPath();g.ellipse(955,110,110+i*10,50+i*12,.62,0,Math.PI*2);g.stroke()}
 const text=(s,x,y,sz,w,col='#fff')=>{g.fillStyle=col;g.font='800 '+sz+'px system-ui';g.fillText(s,x,y,w)};
 text('UDTL',64,99,54,300,light);text(heading,64,222,72,940);text(sub,64,292,35,920,light);
 const units=rows.reduce((n,r)=>n+Math.max(1,r.lines.length),0);
 const stride=Math.min(145,(952-rows.length*15)/units);
 let y=350;
 for(const {tag,color=light,lines} of rows){
  const h=Math.max(1,lines.length)*stride;
  g.fillStyle='#06132d85';g.beginPath();g.roundRect(60,y,960,h,Math.min(18,h/2));g.fill();
  g.fillStyle=color;g.beginPath();g.roundRect(60,y,242,h,Math.min(18,h/2));g.fill();
  text(tag,76,y+h/2+Math.min(14,h*.18),Math.min(40,h*.65),208,contrast(color));
  lines.forEach((v,i)=>text(v,329,y+stride*(i+.64),Math.min(39,stride*.6),666));y+=h+15
 }
 return c
}

export function mountClub(root,api,initial){
 const {esc:e,notify,account,images,photo,share,main,call}=api;
 const catalogue=api.drinks.filter(d=>d.ref);
 const byId=new Map();
 for(const d of catalogue)for(const id of d.refs)byId.set(id,d);
 const name=id=>byId.get(id)?.name||'Снято с рейтинга';
 const thumb=(id,label=name(id))=>byId.get(id)?.cover?photo(byId.get(id).cover,'can160'):`<span class="letter160" aria-hidden="true">${e(label[0])}</span>`;
 const $=s=>root.querySelector(s);
 const all=s=>[...root.querySelectorAll(s)];
 const alive=()=>root.isConnected&&!api.signal.aborted;
 const localKey='udtl160:'+account+':';
 const read=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(localKey+k))??fallback}catch{return fallback}};
 const save=(k,obj)=>{try{localStorage.setItem(localKey+k,JSON.stringify(obj));return true}catch{return false}};
 const busy=`<p role="status" class="muted">Загружаем…</p>`;
 let ticket=0,locked=false,cancel,back,action;
 function leave(){ticket++;cancel?.();cancel=null;back=null}
 function go(fn){if(!alive())return;leave();main.scrollTop=0;fn()}
 function paint(s,fn,keep=false){
  if(!alive())return;
  const y=main.scrollTop,focused=root.contains(document.activeElement)?document.activeElement.dataset.act:null;
  root.innerHTML=s;action=fn;images(root);
  if(keep){
   if(focused)all('[data-act]').find(b=>b.dataset.act===focused)?.focus({preventScroll:true});
   main.scrollTop=y
  }
 }
 const row=(s)=>`<div class="rail160">${s}</div>`;
 const act=(id,text,cls='',attrs='')=>`<button type="button" class="${cls}" data-act="${e(id)}" ${attrs}>${text}</button>`;
 const heading=(t,extra='')=>`<div class="head160"><h1>${e(t)}</h1>${extra}</div>`;
 const tabs=(list,selected,prefix)=>row(Object.entries(list).map(([k,t])=>act(prefix+k,t,'pill160','aria-pressed="'+(k===selected)+'"')).join(''));
 function fail(err,retry){
  if(!alive())return;
  const msg=errors[err.message]||'Не удалось загрузить данные. Проверь подключение.';
  if(retry)paint(`<div class="panel160" role="alert">${msg}${act('retry','Обновить','primary')}</div>`,retry);
  else notify(errors[err.message]||'Не удалось сохранить. Проверь подключение и повтори.')
 }
 async function request(op,payload={}){
  const data=await call(op,payload);
  if(!data||data.error)throw Error(data?.error||'network');
  return data
 }
 async function load(op,payload,done){
  const current=++ticket;
  paint(heading(titles[initial])+busy);
  try{const x=await request(op,payload);if(alive()&&ticket===current)done(x)}
  catch(err){if(ticket===current)fail(err,()=>load(op,payload,done))}
 }
 async function handle(ev){
  const b=ev.target.closest('button[data-act]');
  if(!b||locked||b.disabled||!action)return;
  const [a,...rest]=b.dataset.act.split(':');
  const current=ticket;
  try{
   locked=true;b.setAttribute('aria-busy','true');
   await action(a,rest.join(':'),b)
  }catch(err){if(current===ticket)fail(err)}
  finally{locked=false;b.removeAttribute('aria-busy')}
 }
 root.addEventListener('click',handle,{signal:api.signal});
 api.signal.addEventListener('abort',leave,{once:true});
 function options(){return catalogue.map(d=>`<option value="${e(d.ref)}">${e(d.name)} · ${e(d.cat)}</option>`).join('')}

 function league(){
  let stage;
  function render(d,keep=false){
   stage??=d.stage;
   const pending=d.matches.filter(m=>m.stage===d.stage&&!m.mine).length;
   const labels=['','1/8','1/4','1/2','Финал'];
   const pick=(m,id)=>{
    const x=id===1?m.a:m.b,n=id===1?m.home:m.away,sum=m.home+m.away;
    const percent=sum?Math.round(n*100/sum):0;
    return act('vote:'+m.slot+','+id,`${thumb(x.id,x.name)}<span>${e(x.name)}<small>${e(x.cat)}</small></span><b>${m.winner===id?'★ ':m.mine===id?'✓ ':''}${n}</b>
      <i style="transform:scaleX(${percent/100})"></i>`,'pick160'+(m.mine===id||m.winner===id?' chosen':''),
     (m.mine||m.winner?'disabled ':'')+'aria-pressed="'+(m.mine===id)+'"')
   };
   const matches=d.matches.filter(m=>m.stage===stage);
   const html=heading(titles.league,mini('trophy','hall','Зал славы'))+
    `<section class="arena160">${icon('trophy')}<small>Неделя с ${date(d.week)}</small><h2>${['','1/8 финала','Четвертьфинал','Полуфинал','Финал'][d.stage]}</h2>
      <p>${pending?'Осталось выбрать · '+pending:'Голосование пройдено'}<br>До 00:00 МСК, ${date(d.until)}</p></section>`+
    row(labels.map((s,i)=>i?act('stage:'+i,s,'pill160','aria-pressed="'+(stage===i)+'"'):'').join(''))+
    (!d.matches.length?'<p>Для турнира нужно 16 разных напитков в рейтинге.</p>':
     matches.length?matches.map(m=>`<section class="match160" data-pair="${m.slot}"><small>Пара ${m.slot} · ${m.winner?'Итог':m.mine?'Голос учтён':'Выбери один напиток'}</small>${pick(m,1)}${pick(m,2)}</section>`).join(''):
     `<p>Раунд откроется ${date(new Date(d.week).getTime()+(stage-1)*172800000)}. Сюда пройдут победители предыдущих пар.</p>`)+
    `<details class="panel160"><summary>Как проходит турнир</summary><p>16 напитков, четыре раунда. В каждой паре один голос без замены. При равенстве проходит первый участник пары. Итоги финала попадают в зал славы в понедельник.</p></details>
    <div class="panel160"><label>Кандидат на следующую неделю<select id="nom160">${options()}</select></label>
    <p>${d.nominee?'Твой выбор — '+e(d.nominee):'Самые популярные заявки получают приоритет в сетке.'}</p>${act('nominate',d.nominee?'Изменить выбор':'Предложить напиток','primary')}</div>`;
   paint(html,async (a,v)=>{
    if(a==='hall'){
     back=()=>{back=null;render(d)};
     paint(heading('Зал славы')+(d.hall.length?d.hall.map(w=>`<div class="item160">${thumb(w.champion.id,w.champion.name)}<span>${e(w.champion.name)}<small>Неделя с ${date(w.week,{dateStyle:'long'})}</small></span>${icon('trophy')}</div>`).join(''):'<p>Первый чемпион появится после финала в понедельник.</p>')+act('return','К сетке'),()=>{back=null;render(d)});
     main.scrollTop=0;return
    }
    if(a==='stage'){stage=+v;render(d,true);animate($('.match160'));return}
    const [slot,pickId]=v.split(',').map(Number);
    try{
     const next=await request(a,a==='vote'?{week:d.week,stage,slot,pick:pickId}:{id:$('#nom160').value});
     if(!alive())return;
     render(next,true);notify(a==='vote'?'Голос учтён':'Заявка на следующую неделю принята');
     if(slot)animate($('[data-pair="'+slot+'"] .chosen'))
    }catch(err){if(err.message==='closed'){notify(errors.closed);go(league)}else throw err}
   },keep)
  }
  load('league',{},render)
 }

 function exportBoard(b,title){
  const count=idList(b).length;
  share('tier-list',()=>poster(b.theme,title,'Тир-лист · '+count+' поз. в подборке',b.rows.map(r=>({
   tag:r.name,color:r.color,lines:r.ids.length?r.ids.map(name):['—']
  }))),'Мой тир-лист')
 }
 function boardView(b,interactive=false,selected=''){
  return `<div class="board160 ${b.theme}">${b.rows.map((r,i)=>`<div class="tier160" data-drop="${i}" style="--label:${r.color};--letters:${contrast(r.color)}">
   ${interactive?act('assign:'+i,e(r.name),'tag160','aria-label="Переместить в '+e(r.name)+'"'):`<b class="tag160">${e(r.name)}</b>`}
   <div class="tiles160">${r.ids.map(id=>{
    const tile=thumb(id)+'<small>'+e(name(id))+'</small>';
    return interactive?act('select:'+id,tile,'tile160','data-move="'+e(id)+'" aria-pressed="'+(selected===id)+'"'):`<div class="tile160">${tile}</div>`
   }).join('')||'<span class="empty160">—</span>'}</div></div>`).join('')}</div>`
 }
 function drafts(){
  const rows=read('boards',[]);
  return Array.isArray(rows)?rows.filter(b=>b&&Object.hasOwn(palettes,b.theme)&&typeof b.title==='string'&&Array.isArray(b.rows)&&b.rows.length>=2&&b.rows.length<=8&&
   b.rows.every(r=>r&&typeof r.name==='string'&&/^#[a-f0-9]{6}$/i.test(r.color)&&Array.isArray(r.ids)&&r.ids.every(id=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id)))):[]
 }
 function boards(){
  const saved=drafts();
  paint(heading('Мои тир-листы')+`<div class="arena160 sample160"><small>Конструктор</small><h2>Собери свой топ</h2><p>Выбери напитки и разложи по своим тирам.</p>${act('new',icon('plus')+'Создать тир-лист','bright160')}</div>`+
   act('feed','Подборки сообщества '+icon('next'),'wide160')+
   (saved.length?'<h2>На этом устройстве</h2>':'')+saved.map((b,i)=>`<div class="item160">${act('edit:'+i,`<span>${e(b.title||'Без названия')}<small>Тиров · ${b.rows.length}　Напитков · ${idList(b).length}</small></span>`,'author160')}${mini('cross','delete:'+i,'Удалить подборку')}</div>`).join(''),
   (a,v)=>{
    if(a==='new')go(()=>editor());
    if(a==='edit')go(()=>editor(saved[v]));
    if(a==='feed')go(()=>social('boards',null,boards));
    if(a==='delete'&&confirm('Удалить эту подборку с устройства?')){
     saved.splice(+v,1);if(save('boards',saved))boards();else notify('Не удалось удалить подборку.')
    }
   })
 }
 function editor(draft,exit=boards){
  const b=draft||{title:'',theme:'ocean',rows:[...'SABCDF'].map((name,i)=>({name,color:tones[i],ids:[]}))};
  b.key??=Date.now().toString(36)+Math.random().toString(36).slice(2);
  let picked='',query='',custom=false,drag,afterDrag=false,stored=true;
  const store=()=>{
   const saved=drafts().filter(x=>x.key!==b.key);
   stored=save('boards',[b,...saved]);
   if(!stored)notify('Нет доступа к памяти устройства. Сохрани картинку перед выходом.')
  };
  back=()=>{if(stored||confirm('Подборка не сохранена. Выйти?'))go(exit)};
  function move(id,index,before){
   if(!id)return;
   if(before===id)return;
   const old=idList(b).includes(id);
   if(!old&&idList(b).length>=32){notify('В одной подборке до 32 напитков.');return}
   for(const r of b.rows)r.ids=r.ids.filter(x=>x!==id);
   if(index>=0){
    const row=b.rows[index],at=row.ids.indexOf(before);
    row.ids.splice(at<0?row.ids.length:at,0,id)
   }
   picked='';store();render(true);
   const item=all('[data-move]').find(x=>x.dataset.move===id);
   if(item){animate(item);item.focus({preventScroll:true})}
  }
  function matches(){
   const sel=new Set(idList(b)),q=query.trim().toLowerCase();
   const choices=catalogue.filter(d=>!d.refs.some(x=>sel.has(x))&&(d.name+' '+d.cat).toLowerCase().includes(q)).slice(0,12);
   $('#choices160').innerHTML=choices.map(d=>act('select:'+d.ref,thumb(d.ref)+'<span>'+e(d.name)+'<small>'+e(d.cat)+'</small></span>'+icon('plus'),'choice160','data-move="'+e(d.ref)+'" aria-pressed="'+(d.ref===picked)+'"')).join('')||'<p class="muted">Нет подходящих напитков</p>';
   images($('#choices160'))
  }
  function render(keep=false){
   const count=idList(b).length;
   paint(heading('Конструктор',mini('share','export','Поделиться'))+
    `<label>Название<input id="title160" maxlength="60" placeholder="Например, летний топ" value="${e(b.title)}"></label>`+
    tabs(themes,b.theme,'theme:')+row(act('setup',custom?'Готово':'Настроить тиры')+act('publish','Опубликовать','primary',count?'':'disabled'))+
    (custom?`<section class="panel160">${b.rows.map((r,i)=>`<div class="edit160">
     <input type="color" aria-label="Цвет тира ${i+1}" data-color="${i}" value="${r.color}">
     <input aria-label="Название тира ${i+1}" data-title="${i}" maxlength="18" value="${e(r.name)}">
     ${mini('up','up:'+i,'Переместить выше')}${mini('down','down:'+i,'Переместить ниже')}${mini('cross','drop:'+i,'Удалить тир')}</div>`).join('')}
     ${b.rows.length<8?act('add','Добавить тир'):''}</section>`:'')+
    (picked?`<div class="move160"><b>${e(name(picked))}</b><small>Выбери тир</small>${row(b.rows.map((r,i)=>act('assign:'+i,e(r.name),'dest160','style="background:'+r.color+';color:'+contrast(r.color)+'"')).join(''))}
     ${row(act('cancel','Отмена')+(idList(b).includes(picked)?act('remove','Убрать') :''))}</div>`:
     '<p class="muted">Перетащи напиток или нажми на него и выбери тир. Изменения сохраняются на этом устройстве.</p>')+
    boardView(b,true,picked)+`<label>Добавить из рейтинга<input type="search" id="search160" placeholder="Название или категория" value="${e(query)}"></label><div id="choices160"></div>`,
    async(a,v)=>{
     if(afterDrag)return;
     const i=+v;
     if(a==='export'||a==='publish'){
      b.title=b.title.trim();
      if(!b.title){$('#title160').focus();return notify('Дай подборке название.')}
      if(!count)return notify('Добавь напиток в подборку.');
      if(a==='export')return exportBoard(b,b.title);
      if(!confirm('Опубликовать подборку для всех участников UDTL?'))return;
      const snapshot=JSON.parse(JSON.stringify({body:b.title,board:{theme:b.theme,rows:b.rows},source:b.source}));
      await request('publish',snapshot);
      if(!alive())return;
      notify('Тир-лист опубликован');go(()=>social('mine',null,boards));return
     }
     if(a==='select')picked=picked===v?'':v;
     if(a==='cancel')picked='';
     if(a==='remove')return move(picked,-1);
     if(a==='assign'){
      if(!picked){$('#search160').focus();return notify('Сначала выбери напиток.')}
      return move(picked,i)
     }
     if(a==='theme')b.theme=v;
     if(a==='setup')custom=!custom;
     if(a==='up'&&i>0)b.rows.splice(i-1,0,b.rows.splice(i,1)[0]);
     if(a==='down'&&i<b.rows.length-1)b.rows.splice(i+1,0,b.rows.splice(i,1)[0]);
     if(a==='drop'){
      if(b.rows.length<=2)return notify('Оставь хотя бы два тира.');
      const [old]=b.rows.splice(i,1);b.rows[Math.min(i,b.rows.length-1)].ids.push(...old.ids)
     }
     if(a==='add'&&b.rows.length<8)b.rows.push({name:'Тир '+(b.rows.length+1),color:tones[b.rows.length],ids:[]});
     store();render(true);
     if(a==='select'&&picked){$('.move160').scrollIntoView({block:'nearest'});$('.dest160').focus({preventScroll:true})}
    },keep);
   $('#title160').oninput=ev=>{b.title=ev.target.value;store()};
   $('#search160').oninput=ev=>{query=ev.target.value;matches()};matches();
   for(const el of all('[data-color],[data-title]')){
    el.onchange=()=>{
     if(el.dataset.color)b.rows[+el.dataset.color].color=el.value;
     else b.rows[+el.dataset.title].name=el.value.trim()||'Тир '+(+el.dataset.title+1);
     store();
     const i=+(el.dataset.color||el.dataset.title),r=b.rows[i],tier=all('.tier160')[i];
     tier.style.setProperty('--label',r.color);tier.style.setProperty('--letters',contrast(r.color));
     tier.querySelector('.tag160').textContent=r.name
    }
   }
  }
  const events=new AbortController(),opt={signal:events.signal};
  function clear(){
   if(!drag)return;
   drag.ghost?.remove();drag.dest?.classList.remove('target160');cancelAnimationFrame(drag.raf);
   drag=null
  }
  function track(){
   const d=drag;if(!d?.ghost)return;
   d.ghost.style.transform=`translate3d(${d.x-38}px,${d.y-44}px,0) rotate(-5deg)`;
   const hit=document.elementFromPoint(d.x,d.y),dest=hit?.closest('[data-drop]');
   if(d.dest!==dest){d.dest?.classList.remove('target160');dest?.classList.add('target160');d.dest=dest}
   const rect=main.getBoundingClientRect();
   if(d.y<rect.top+45)main.scrollTop-=Math.max(1,(rect.top+45-d.y)/5);
   if(d.y>rect.bottom-58)main.scrollTop+=Math.max(1,(d.y-rect.bottom+58)/5);
   d.raf=requestAnimationFrame(track)
  }
  root.addEventListener('pointerdown',ev=>{
   const el=ev.target.closest('[data-move]');
   if(!el||!ev.isPrimary||ev.button||locked)return;
   clear();afterDrag=false;
   drag={el,id:ev.pointerId,startX:ev.clientX,startY:ev.clientY};
   el.setPointerCapture(ev.pointerId)
  },opt);
  root.addEventListener('pointermove',ev=>{
   const d=drag;if(d?.id!==ev.pointerId)return;
   d.x=ev.clientX;d.y=ev.clientY;
   if(!d.ghost&&Math.hypot(d.x-d.startX,d.y-d.startY)>7){
    const ghost=document.createElement('div');ghost.className='ghost160';ghost.setAttribute('aria-hidden','true');
    ghost.innerHTML=thumb(d.el.dataset.move)+'<b>'+e(name(d.el.dataset.move))+'</b>';
    root.append(ghost);images(ghost);d.ghost=ghost;track()
   }
  },opt);
  root.addEventListener('pointerup',ev=>{
   const d=drag;if(d?.id!==ev.pointerId)return;
   const hit=document.elementFromPoint(ev.clientX,ev.clientY),dest=hit?.closest('[data-drop]');
   clear();if(!d.ghost)return;
   afterDrag=true;setTimeout(()=>afterDrag=false,120);
   if(dest)move(d.el.dataset.move,+dest.dataset.drop,hit?.closest('[data-move]')?.dataset.move)
  },opt);
  for(const type of ['pointercancel','lostpointercapture'])root.addEventListener(type,clear,opt);
  window.addEventListener('blur',clear,opt);
  cancel=()=>{events.abort();clear()};
  render()
 }

 function social(scope='all',code=null,exit=null,offset=0){
  let feed,threadId,parent=null,draft='',form=false,photoObserver;
  const again=()=>social(scope,code,exit,offset);
  const control=()=>{back=exit?()=>go(exit):null};
  control();
  const names=new Map();
  const text=s=>e(s).replace(/@([1-9]\d{8})(?!\d)/g,(_,id)=>act('person:'+id,'@'+e(names.get(id)||id),'mention160'));
  const mention=()=>feed.friends.length?`<label class="tagger160">Упомянуть друга<select id="mention160"><option value="">Выбери друга</option>${feed.friends.map(f=>`<option value="${e(f.code)}">${e(f.name)} · ${e(f.code)}</option>`).join('')}</select></label>`:'';
  function bindMention(input){
   const el=$('#mention160');if(!el)return;
   el.onchange=()=>{
    if(!el.value)return;
    const tag='@'+el.value+' ';
    if(input.value.length+tag.length>input.maxLength)return notify('Для упоминания не хватает места.');
    input.setRangeText(tag,input.selectionStart,input.selectionEnd,'end');input.focus();el.value='';
    input.dispatchEvent(new Event('input'))
   }
  }
  async function loadPhoto(el){
   try{
    const {image}=await request('photo',{id:el.dataset.photo160});
    if(!el.isConnected||!image)return;
    const img=new Image();img.alt='Фотография к публикации';img.src='data:image/jpeg;base64,'+image;
    await img.decode();el.replaceChildren(img)
   }catch{el.innerHTML=act('retryPhoto','Загрузить фото ещё раз')}
  }
  function bindPhotos(){
   photoObserver?.disconnect();
   if('IntersectionObserver' in window){
    photoObserver=new IntersectionObserver(entries=>{
     for(const entry of entries)if(entry.isIntersecting){
      photoObserver.unobserve(entry.target);loadPhoto(entry.target)
     }
    },{root:main,rootMargin:'180px'});
    for(const el of all('[data-photo160]'))photoObserver.observe(el)
   }else all('[data-photo160]').forEach(loadPhoto)
  }
  cancel=()=>photoObserver?.disconnect();
  function follow(code){return act('follow:'+code,feed.following.includes(code)?'Отписаться':'Подписаться','follow160')}
  function post(q){
   const own=q.own,live=q.status==='live';
   return `<article class="post160" data-post="${q.id}">
    <div class="line160">${act('person:'+q.code,`<i class="face160" style="${q.frame?'--season:'+hueOf(q.frame):''}">${e((q.nickname||'У').slice(0,1))}</i>
     <span>${e(q.nickname||'Участник')}<small>${date(q.created,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small></span>`,'author160')}
     ${own?(live?act('pin:'+q.id,q.pinned?'Открепить':'Закрепить','follow160'):''):follow(q.code)}</div>
    ${q.pinned?'<small>Закреплено в профиле</small>':''}
    ${q.drink?'<b class="label160">'+e(q.drink)+'</b>':''}
    <p class="body160" dir="auto">${text(q.body)}</p>
    ${q.photo?`<div class="postphoto160" data-photo160="${q.id}">Загружаем фото…</div>`:''}
    ${q.source?'<small>По подборке автора '+e(q.source)+'</small>':''}
    ${q.board?boardView(q.board)+row(act('remix:'+q.id,'Сделать свою версию')+mini('share','share:'+q.id,'Поделиться подборкой')):''}
    ${!live?`<p role="status">${q.status==='waiting'?'На проверке у владельца':'Публикация отклонена'}</p>`:''}
    ${feed.owner&&q.status==='waiting'?row(act('approve:'+q.id,'Одобрить','primary')+act('reject:'+q.id,'Отклонить')):''}
    <div class="line160 tools160">${live?act('like:'+q.id,icon('heart')+' '+q.likes,'','aria-label="Нравится · '+q.likes+'" aria-pressed="'+q.liked+'"')+act('thread:'+q.id,icon('comment')+' '+q.replies,'','aria-label="Комментарии · '+q.replies+'"'):''}
     ${own||feed.owner?act('del:'+q.id,'Удалить','danger160'):''}</div>
   </article>`
  }
  function render(keep=false){
   threadId=null;parent=null;draft='';form=false;control();
   const filters={all:'Все',following:'Подписки',popular:'Обзоры недели',boards:'Тир-листы',mentions:'Упоминания',mine:'Мои',...(feed.owner?{waiting:'На проверке'}:{})};
   paint(heading(scope==='author'?names.get(code)||'Автор':titles.social,mini('plus','write','Создать публикацию'))+
    (scope==='author'?row(act('filter:all','Вся лента')+(code!==feed.me?follow(code):'')):
     tabs(filters,scope,'filter:'))+
    (feed.waiting>0&&scope!=='waiting'?act('filter:waiting','На проверке · '+feed.waiting+icon('next'),'wide160'):'')+
    (scope==='popular'?'<p class="muted">Обзоры напитков за последние 7 дней по числу отметок и комментариев.</p>':'')+
    (feed.posts.map(post).join('')||`<div class="panel160">${scope==='following'?'Подпишись на автора в общей ленте, чтобы видеть его публикации здесь.':'В этом разделе пока нет публикаций.'}</div>`)+
    row((offset?act('prev','Назад'):'')+(feed.posts.length===15?act('next','Далее'):'')),click,keep);
   bindPhotos();
   const active=$('.pill160[aria-pressed=true]');
   if(active)active.parentElement.scrollLeft=active.offsetLeft-active.parentElement.offsetLeft-16
  }
  const hydrate=next=>{
   feed=next;
   for(const f of feed.friends)names.set(f.code,f.name);
   for(const q of feed.posts)names.set(q.code,q.nickname)
  };
  async function refresh(){
   const data=await request('feed',{scope,code,offset});
   if(!alive())return;
   hydrate(data);
   if(threadId&&data.posts.some(q=>q.id===threadId))return thread(threadId,true);
   render(true)
  }
  function write(){
   photoObserver?.disconnect();
   form=true;back=()=>{if(!$('#body160').value&&!$('#attach160').files.length||confirm('Закрыть публикацию без сохранения?'))render()};
   paint(heading('Новая публикация')+
    `<label>Текст<textarea id="body160" maxlength="1200" rows="5" placeholder="Что запомнилось?"></textarea></label>${mention()}
    <label>Обзор напитка<select id="drink160"><option value="">Без привязки к напитку</option>${options()}</select></label>
    <label>Фото по желанию<input id="attach160" type="file" accept="image/jpeg,image/png,image/webp,image/heic"></label>
    <p class="muted">${feed.owner?'Публикацию увидят все участники.':'Публикация с фото появится у всех после проверки владельцем. Без фото — сразу.'}</p>
    ${act('sendPost','Опубликовать','primary full160')}`,click);
   bindMention($('#body160'));main.scrollTop=0;$('#body160').focus()
  }
  async function thread(id,keep=false){
   const data=await request('thread',{id});
   if(!alive())return;
   threadId=id;back=()=>{parent=null;draft='';render()};
   const q=feed.posts.find(x=>x.id===id);
   for(const c of data.comments)names.set(c.code,c.nickname);
   paint(heading('Обсуждение')+post(q)+
    data.comments.map(c=>`<div class="comment160">${act('person:'+c.code,e(c.nickname||'Участник'),'mention160')}
     ${c.parent?`<blockquote>${e(c.replying)} · ${e(c.quote)}</blockquote>`:''}
     <p class="body160">${text(c.body)}</p>
     <div class="line160">${act('reply:'+c.id,'Ответить','follow160')+(c.own||feed.owner?act('removeComment:'+c.id,'Удалить','danger160'):'')}</div></div>`).join('')+
    `<label><span id="reply160">Комментарий</span><textarea rows="2" maxlength="500" id="body160" placeholder="Твой ответ">${e(draft)}</textarea></label>
    ${mention()}${row(act('cancelReply','Отмена','',parent?'':'hidden')+act('sendComment','Отправить','primary'))}`,click,keep);
   bindPhotos();bindMention($('#body160'));
   $('#body160').oninput=()=>{draft=$('#body160').value};
   if(!keep)main.scrollTop=0;
   if(parent)$('#reply160').textContent='Ответ для '+(parent.nickname||'участника');
   action=(a,v,b)=>{
    if(a==='reply'||a==='cancelReply'){
     parent=data.comments.find(c=>c.id===v);
     $('#reply160').textContent=parent?'Ответ для '+parent.nickname:'Комментарий';
     $('[data-act="cancelReply"]').hidden=!parent;$('#body160').focus();return
    }
    return click(a,v,b)
   }
  }
  async function click(a,v,b){
   const q=feed.posts.find(x=>x.id===v);
   if(a==='filter'||a==='next'||a==='prev')return go(()=>social(a==='filter'?v:scope,code,exit,a==='filter'?0:offset+(a==='next'?15:-15)));
   if(a==='write')return write();
   if(a==='retryPhoto')return loadPhoto(b.parentElement);
   if(a==='person')return go(()=>social('author',v,again));
   if(a==='thread'){if(v===threadId){$('#body160').focus();return}return thread(v)}
   if(a==='share')return exportBoard(q.board,q.body);
   if(a==='remix'){
    const copy=JSON.parse(JSON.stringify(q.board));
    copy.title=('Моя версия · '+q.body).slice(0,60);copy.source=q.id;
    delete copy.key;
    return go(()=>editor(copy,again))
   }
   if(a==='sendPost'){
    const body=$('#body160').value.trim(),drink=$('#drink160').value,file=$('#attach160').files[0];
    if(!body)return notify('Добавь текст публикации.');
    const image=file?await jpeg(file):null;
    if(!alive()||!form)return;
    const d=await request('publish',{body,...drink?{drink}:{},...image?{photo:image}:{}});
    if(!alive())return;
    notify(d.status==='live'?'Опубликовано':'Фото отправлено на проверку');
    return go(()=>social('mine',null,exit))
   }
   if(a==='follow'){
    const on=!feed.following.includes(v);
    await request('follow',{code:v,on});
    notify(on?'Подписка оформлена':'Подписка отменена')
   }else if(a==='sendComment'){
    if(!draft.trim())return notify('Напиши комментарий.');
    await request('comment',{id:threadId,parent:parent?.id,body:draft.trim()});
    parent=null;draft=''
   }else if(a==='del'||a==='removeComment'){
    if(!confirm(a==='del'?'Удалить публикацию вместе с обсуждением?':'Удалить комментарий?'))return;
    await request(a==='del'?'delete':a,{id:v})
   }else if(a==='approve'||a==='reject'){
    await request('moderate',{id:v,decision:a==='approve'?'live':'declined'})
   }else if(a==='like'||a==='pin'){
    await request(a,{id:v,on:a==='like'?!q.liked:!q.pinned})
   }else return;
   if(alive())await refresh()
  }
  load('feed',{scope,code,offset},d=>{hydrate(d);render()})
 }
 async function jpeg(file){
  if(!file.type.startsWith('image/')||file.size>18e6)throw Error('photo');
  const src=URL.createObjectURL(file);
  try{
   const image=new Image();image.src=src;await image.decode();
   const c=document.createElement('canvas'),s=Math.min(1,920/Math.max(image.width,image.height));
   c.width=Math.round(image.width*s);c.height=Math.round(image.height*s);
   c.getContext('2d').drawImage(image,0,0,c.width,c.height);
   for(const quality of [.84,.65,.46]){
    const jpg=c.toDataURL('image/jpeg',quality).split(',')[1];
    if(jpg.length<300000)return jpg
   }
   throw Error('photo')
  }catch{throw Error('photo')}finally{URL.revokeObjectURL(src)}
 }

 function season(){
  function render(d,keep=false){
   const earned=d.medals.includes(d.start),tasks=[['Оцени разные напитки',d.count,d.goal],['Попробуй разные категории',d.categories,2],['Оставляй оценки в разные дни',d.days,3]];
   const frame=row=>act('wear:'+row,row===d.frame?'Снять рамку':'Надеть рамку','bright160');
   paint(heading('Сезон')+`<div class="season160" style="--metal:${hueOf(d.start)}">
    <small>${month(d.start)}</small><h2>${seasonName(d.start)}</h2>${badge(d.start,earned)}
    <strong>${earned?'Медаль получена':'Выполнено · '+tasks.filter(t=>t[1]>=t[2]).length+' из 3'}</strong>
    <p>${earned?'Рамка доступна в профиле': 'Медаль и рамка за все задания'}</p>${earned?frame(d.start):''}</div>
    <h2>Задания месяца</h2>${tasks.map(([label,n,max])=>`<div class="task160"><div class="line160"><span>${label}</span><b>${Math.min(n,max)} / ${max}</b></div>
     <progress value="${Math.min(n,max)}" max="${max}" aria-label="${label}"></progress></div>`).join('')}
    <p class="muted">Учитываются действующие оценки по дате в рейтинге. Новый сезон начнётся ${date(d.end)} в 00:00 МСК. Полученные награды остаются у тебя.</p>
    ${d.medals.some(m=>m!==d.start)?'<h2>Мои медали</h2>':''}${d.medals.filter(m=>m!==d.start).map(m=>`<section class="item160"><i class="gem160" style="--metal:${hueOf(m)}">${m.slice(5,7)}</i>
     <span>${seasonName(m)}<small>${month(m)}</small></span>${frame(m)}</section>`).join('')}
    ${act('replay','Посмотреть Replay '+icon('next'),'wide160')}`,async(a,v)=>{
    if(a==='replay')return go(()=>replay(season));
    const next=await request('wear',{month:d.frame===v?null:v});
    if(alive()){render(next,true);notify(next.frame?'Рамка появилась в профиле':'Рамка снята')}
   },keep)
  }
  load('season',{},render)
 }
 function replay(exit){
  let period='month',previous=false,i=0,timer,paused=!motion(),startX,detach=()=>{};
  if(exit)back=()=>go(exit);
  const stop=()=>clearTimeout(timer);
  const refresh=()=>{
   i=0;startX=null;stop();detach();
   load('replay',{period,previous},d=>{
    const title=period==='year'?year(d.start):month(d.start),rare=d.rare.map(x=>x.startsWith('brand:')?x.slice(6):api.medalName(x));
    const slides=[
     ['Оценок за период',d.count+'','Дней активности — '+d.days,'Оценки',String(d.count)],
     ['Любимая категория',d.favorite,'Всего категорий — '+d.categories,'Категория',d.favorite],
     ['На вершине',d.best,'Твоя оценка — '+d.grade,'Топ · '+d.grade,d.best],
     ...(d.surprise?[['Неожиданный выбор',d.surprise.name,'Твой тир — '+d.surprise.grade+'. У других в среднем '+d.surprise.avg+' из 100.','Открытие',d.surprise.name]]:[]),
     ['Редкие награды',String(rare.length),rare.length?rare.slice(0,3).join(' · '):'За этот период новых редких медалей пока нет.','Редкие медали',String(rare.length)],
     ['Вместе с сообществом',d.common?Math.round(d.agree/d.common*100)+'%':'—',d.common?'Сравнили твои оценки с другими. Общих напитков — '+d.common+'. Совпадение засчитывается при разнице меньше одного тира.':'Для сравнения нужны ещё две оценки того же напитка за период.','Совпадение',d.common?Math.round(d.agree/d.common*100)+'%':'Мало данных']
    ];
    const next=(j,manual=true)=>{
     const before=i;
     if(j>=slides.length){paused=true;j=manual?0:slides.length-1}
     i=Math.max(0,j);
     if(manual)paused=true;
     render(Math.sign(i-before))
    };
    const plan=()=>{
     stop();if(!paused&&d.count&&!document.hidden)timer=setTimeout(()=>next(i+1,false),6200)
    };
    const render=(direction=0)=>{
     const s=slides[i],theme=Object.keys(palettes)[i%3];
     paint(heading(titles.replay)+tabs({month:'Месяц',year:'Год'},period,'period:')+
      tabs({current:'Текущий',previous:'Прошлый'},previous?'previous':'current','range:')+
      (!d.count?`<section class="panel160"><h2>${e(title)}</h2><p>За этот период ещё нет оценок. Выбери другой период или оцени напиток.</p></section>`:
       `<section class="story160 ${theme}" aria-label="История ${i+1} из ${slides.length}">
        <div class="steps160">${slides.map((_,k)=>`<i class="${k<=i?'lit':''}"></i>`).join('')}</div>
        <div class="line160"><strong>UDTL · ${title}</strong>${mini(paused?'play':'pause','pause',paused?'Продолжить':'Пауза')}</div>
        <div class="storyCopy160" aria-live="${paused?'polite':'off'}"><h2>${s[0]}</h2><b class="${String(s[1]).length>12?'long160':''}">${e(s[1])}</b><p>${e(s[2])}</p></div>
        <div class="line160">${mini('back','prev','Предыдущая история')}<span>${i+1} / ${slides.length}</span>${mini('next','next',i===slides.length-1?'Сначала':'Дальше')}</div></section>
        ${act('share',icon('share')+'Поделиться итогами','full160 primary')}
        <p class="muted">В итогах учтены доступные оценки и даты подтверждения медалей по Москве.</p>`),
      (a,v)=>{
       if(a==='period'||a==='range'){if(a==='period')period=v;else previous=v==='previous';refresh();return}
       if(a==='next'||a==='prev')return next(i+(a==='next'?1:-1));
       if(a==='pause'){paused=!paused;render();return}
       if(a==='share'){
        paused=true;render();
        share('replay-'+title,()=>poster(theme,'Мой Replay',title,slides.map(x=>({tag:x[3],lines:[x[4]]}))),'UDTL Replay')
       }
      },true);
     if(direction)animate($('.storyCopy160'),direction*12);
     if($('.story160')){
      const el=$('.story160');
      el.onpointerdown=ev=>{if(ev.isPrimary&&!ev.target.closest('button')){startX=ev.clientX;el.setPointerCapture(ev.pointerId);stop()}};
      el.onpointerup=ev=>{if(startX!=null){const dx=ev.clientX-startX;startX=null;if(Math.abs(dx)>40)next(i-Math.sign(dx));else plan()}};
      el.onpointercancel=()=>{startX=null;plan()}
     }
     plan()
    };
    render();
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    const onReduce=()=>{if(media.matches){paused=true;render()}};
    media.addEventListener?.('change',onReduce);document.addEventListener('visibilitychange',plan);
    detach=()=>{document.removeEventListener('visibilitychange',plan);media.removeEventListener?.('change',onReduce)}
   })
  };
  cancel=()=>{stop();detach()};
  refresh()
 }
 const routes={league,boards,social:()=>social(api.code?'author':'all',api.code),season160:season,replay};
 root.innerHTML='';
 routes[initial]();
 return ()=>{if(!locked)(back||api.exit)()}
}

export const sheet=`
#club160{min-width:0;overflow-wrap:anywhere;--card:var(--paper);--rim:var(--line);font-variant-numeric:tabular-nums}
#club160 *{min-width:0}
#club160 h1{font-size:clamp(25px,6.6vw,32px);letter-spacing:-.03em;line-height:1.13;text-wrap:balance;margin:0}
#club160 h2{font-size:20px;letter-spacing:-.02em;margin:19px 0 10px}
#club160 svg{width:21px;height:21px;flex:none}
#club160 button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:44px;width:auto;max-width:100%;padding:10px 13px;border-radius:15px;font-size:15px;line-height:1.23;font-weight:690;text-wrap:pretty;overflow-wrap:anywhere}
#club160 button[hidden]{display:none}
#club160 button:focus-visible,#club160 summary:focus-visible,#club160 input:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
#club160 button[aria-busy=true]{opacity:.64;cursor:progress}
#club160 .primary{color:white;background:var(--action)}
#club160 .primary:disabled{background:var(--line);color:var(--dim);opacity:1}
#club160 button.micro{width:44px;height:44px;padding:0;border-radius:50%;flex:none}
#club160 input,#club160 select,#club160 textarea{display:block;width:100%;font-size:16px;min-height:46px;color:var(--ink);background:var(--paper);padding:11px 12px}
#club160 input[type=file]{font-size:14px}
#club160 .line160,#club160 .head160,#club160 .item160{display:flex;align-items:center;justify-content:space-between;gap:10px}
#club160 .head160{margin:2px 0 15px}
#club160 .rail160{display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none;scroll-snap-type:x proximity;padding:4px 2px;margin:6px 0 10px}
#club160 .rail160 button{flex:1 0 auto;scroll-snap-align:start}
#club160 .rail160::-webkit-scrollbar{display:none}
#club160 button.pill160{background:var(--paper);color:var(--dim);border:1px solid var(--line);border-radius:24px;padding:10px 15px}
#club160 button.pill160[aria-pressed=true]{color:white;background:#105ecc;border-color:transparent}
#club160 small,#club160 .muted{display:block;font-size:14px;font-weight:500;line-height:1.38;color:var(--dim)}
#club160 .panel160,#club160 .post160,#club160 .match160{display:block;padding:15px;margin:12px 0;border-radius:21px;background:var(--paper);border:1px solid var(--line)}
#club160 summary{cursor:pointer;min-height:44px;align-content:center;font-weight:700;color:var(--blue)}
#club160 .panel160 label{margin:0 0 12px}
#club160 .arena160,#club160 .season160,#club160 .story160{position:relative;isolation:isolate;overflow:hidden;padding:21px;border-radius:26px;background:radial-gradient(ellipse at 92% 43%,#365f9f,transparent 58%),linear-gradient(110deg,#042f63,#10254c);color:white;margin-bottom:12px}
#club160 .arena160:before,#club160 .story160:before{content:'';position:absolute;z-index:-1;inset:-50% -52% -42% 40%;border-radius:50%;transform:rotate(-30deg);background:repeating-radial-gradient(ellipse,transparent 0 9px,#abeaff2b 9px 10px);pointer-events:none}
#club160 .arena160>svg{width:76px;height:76px;position:absolute;right:6%;top:calc(50% - 38px);stroke:#ffe09a;stroke-width:1.1;filter:drop-shadow(0 6px 4px #07163666);transform:rotate(8deg)}
#club160 .arena160:not(.sample160){padding-right:29%}
#club160 .arena160 small,#club160 .season160 small{color:#d1ebff;font-size:14px;font-weight:650}
#club160 .arena160 h2,#club160 .season160 h2{font-size:clamp(21px,5.6vw,27px);line-height:1.12;margin:7px 0 12px}
#club160 .arena160 p,#club160 .season160 p{font-size:14px;line-height:1.4;margin:0;color:#e3f3ff}
#club160 .sample160 p{max-width:24ch;font-size:16px}
#club160 .sample160{background:linear-gradient(120deg,#20337b,#055f8b)}
#club160 .bright160{margin-top:19px;background:#d1f6ff;color:#043665}
#club160 .match160{padding:10px}
#club160 .match160>small{margin:3px 4px 8px;font-weight:600}
#club160 .pick160,#club160 .choice160,#club160 .wide160{width:100%;justify-content:space-between;text-align:left;background:transparent;color:var(--ink);padding:9px 6px;gap:11px;position:relative;overflow:hidden}
#club160 .pick160[disabled]{opacity:1}
#club160 .pick160.chosen{background:var(--ice)}
#club160 .pick160>span:not(.letter160),#club160 .choice160>span:not(.letter160){flex:1}
#club160 .pick160 i{position:absolute;inset:auto 0 0;height:3px;background:var(--blue);transform-origin:left}
#club160 .pick160>b{color:var(--blue);font-size:17px}
#club160 .pick160 small,#club160 .choice160 small,#club160 .item160 small,#club160 .post160 small{font-size:13px;margin-top:3px}
#club160 .can160,#club160 .letter160{width:45px;height:54px;flex:none;object-fit:cover;border-radius:10px;background:var(--ice);pointer-events:none;user-select:none;-webkit-user-drag:none}
#club160 .letter160{display:grid;place-items:center;font-size:21px;font-weight:800;color:var(--blue)}
#club160 .item160,#club160 .choice160,#club160 .comment160,#club160 .task160{border-bottom:1px solid var(--line);padding:11px 0;border-radius:0}
#club160 .item160>span{flex:1;font-weight:680}
#club160 .item160>button:not(.author160){flex:none;max-width:43%}
#club160 .wide160,#club160 button.full160{width:100%;margin:12px 0}
#club160 .wide160{background:var(--paper);color:var(--blue);padding:15px}
#club160 .author160{background:transparent;padding:0;text-align:left;justify-content:start;flex:1;color:var(--ink);font-weight:775}
#club160 .face160,#club160 .gem160{display:grid;place-items:center;border-radius:50%;flex:none;width:38px;height:38px;font-style:normal;color:var(--blue);background:var(--ice);box-shadow:0 0 0 2px hsl(var(--season) 82% 55%)}
#club160 .gem160{border-radius:13px;background:linear-gradient(135deg,#fff,hsl(var(--metal) 75% 65%));color:#092753}
#club160 .follow160,#club160 .danger160{color:var(--blue);background:none;padding:6px 2px;font-size:14px}
#club160 .danger160{color:light-dark(#a21c35,#ffadbb);margin-left:auto}
#club160 .mention160{display:inline;padding:0 1px;color:var(--blue);background:transparent;min-height:28px}
#club160 .body160{white-space:pre-wrap;line-height:1.5;margin:12px 0}
#club160 .label160{display:block;margin:12px 0 -7px}
#club160 .postphoto160 img{display:block;max-height:430px;width:100%;object-fit:contain;background:var(--sky);border-radius:14px}
#club160 .tools160{margin:12px 0 -6px;justify-content:start}
#club160 .tools160 button[aria-pressed=true] svg{fill:currentColor}
#club160 blockquote{margin:8px 0;border-left:3px solid var(--blue);padding-left:12px;color:var(--dim);font-size:14px}
#club160 .edit160{display:grid;grid-template-columns:38px minmax(42px,1fr) repeat(3,44px);align-items:center;gap:3px}
#club160 .edit160 input{padding:5px;margin:2px 0;border-radius:9px}
#club160 .edit160 button{background:transparent}
#club160 .ocean{--a:#082852;--b:#07628f;--c:#72f7ed}
#club160 .berry{--a:#321658;--b:#962260;--c:#ffc4dd}
#club160 .dawn{--a:#31194d;--b:#9e3939;--c:#ffe08c}
#club160 .board160,#club160 .story160{color:white;background:linear-gradient(145deg,var(--a),var(--b))}
#club160 .board160{border-radius:17px;overflow:hidden;margin:12px 0}
#club160 .tier160{display:grid;grid-template-columns:clamp(82px,26%,118px) 1fr;min-height:65px;border-bottom:1px solid #ffffff30}
#club160 .tier160:last-child{border:0}
#club160 .target160{box-shadow:inset 0 0 0 3px var(--c);background:#ffffff24}
#club160 .tag160{display:grid;place-content:center;background:var(--label);color:var(--letters);border-radius:0;text-align:center;padding:5px;font-size:14px;font-weight:850}
#club160 .tiles160{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:6px 7px}
#club160 .empty160{margin:auto;color:#d4e5fa}
#club160 .tile160{display:flex;flex-direction:column;align-items:center;gap:3px;background:transparent;padding:4px;width:64px;color:white}
#club160 .tile160 small{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font-size:11px;line-height:1.2;color:white;text-align:center}
#club160 .tile160[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--c)}
#club160 .choice160[aria-pressed=true]{background:var(--ice)}
#club160 .tile160,#club160 .choice160 .can160,#club160 .choice160 .letter160{touch-action:none;-webkit-touch-callout:none;user-select:none;pointer-events:auto}
#club160 .choice160{touch-action:pan-y}
#club160 .ghost160{position:fixed;z-index:90;top:0;left:0;width:76px;min-height:88px;pointer-events:none;border-radius:13px;padding:7px;background:var(--paper);color:var(--ink);box-shadow:0 10px 25px #0005;font-size:12px;text-align:center}
#club160 .ghost160 .can160{display:block;margin:auto}
#club160 .move160{position:sticky;top:4px;z-index:5;background:var(--paper);padding:12px 12px 1px;border-radius:17px;box-shadow:0 8px 24px #10274622}
#club160 .move160 .rail160{margin:1px 0 6px}
#club160 .dest160{font-weight:850}
#club160 .season160{text-align:center;background:radial-gradient(ellipse at 50% 45%,hsl(var(--metal) 65% 38%),transparent 65%),linear-gradient(160deg,#102347,#071629)}
#club160 .season160 .coin160{display:block;width:min(55vw,216px);height:auto;margin:-8px auto 0;filter:drop-shadow(0 10px 9px #0004)}
#club160 .season160 strong{font-size:20px}
#club160 .season160 p{margin:5px 0 12px}
#club160 .season160 button{color:#082747;background:#cbefff}
#club160 .task160 b{flex:none;color:var(--blue)}
#club160 .task160 progress{width:100%;height:10px;accent-color:var(--blue)}
#club160 .story160{display:flex;flex-direction:column;justify-content:space-between;min-height:clamp(300px,50dvh,520px);touch-action:pan-y}
#club160 .story160:before{inset:-30% -88% 40% 14%;transform:rotate(34deg)}
#club160 .steps160{display:flex;gap:4px;margin-bottom:12px}
#club160 .steps160 i{height:4px;flex:1;border-radius:4px;background:#ffffff3d}
#club160 .steps160 .lit{background:var(--c)}
#club160 .story160 button.micro{color:white;background:#0003}
#club160 .storyCopy160{flex:1;align-content:center;margin:15px 0}
#club160 .storyCopy160 h2{color:var(--c);font-size:17px;font-weight:670;margin:0}
#club160 .storyCopy160 b{font-size:clamp(42px,12vw,76px);display:block;letter-spacing:-.04em;line-height:1.06;font-weight:920;margin:12px 0;text-wrap:balance}
#club160 .storyCopy160 b.long160{font-size:clamp(28px,7vw,42px)}
#club160 .storyCopy160 p{max-width:32ch;margin:0}
@media(max-width:360px){#club160 .panel160,#club160 .post160{padding:11px}#club160 .edit160{gap:0}#club160 .arena160>svg{width:53px;height:53px}#club160 .arena160:not(.sample160){padding-right:26%}}
@media(prefers-reduced-motion:no-preference){
 #club160 .coin160{animation:win160 .52s cubic-bezier(.16,.88,.25,1)}
 @keyframes win160{from{transform:perspective(550px) rotateY(-42deg) scale(.86);opacity:.4}}
}
`;
