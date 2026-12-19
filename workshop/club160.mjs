// Private tier-list drafts and previously earned profile frames.
const months=['Полярная звезда','Ледяное сердце','Первая капля','Цветение','Лаймовый сад','Солнечный свет','Манговый закат','Ягодный лёд','Янтарь','Пряный клён','Туман','Северное небо'];
const hueOf=start=>(190+Number(start.slice(5,7))*37)%360;
const seasonName=start=>months[Number(start.slice(5,7))-1];
const date=(v,format={day:'numeric',month:'long'})=>new Date(v).toLocaleDateString('ru-RU',{...format,timeZone:'Europe/Moscow'});
const month=v=>date(v,{month:'long',year:'numeric'}).replace(' г.','');
const palettes={ocean:['#082852','#07628f','#72f7ed'],berry:['#321658','#972564','#ffc4dd'],dawn:['#31194d','#aa423c','#ffe08c']};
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
 plus:'M12 5V19M5 12H19',share:'M12 15V2M7 7L12 2L17 7M5 10H3V21H21V10H19',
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

export function renderFrames(root,data,call,notify){
 const section=document.createElement('section');
 section.className='award-group';
 section.innerHTML='<h2>Памятные медали</h2><div class="surface archive-frames"></div>';
 const list=section.lastElementChild;
 for(const start of data.medals){
  if(!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(start))continue;
  const button=document.createElement('button');
  button.dataset.frame=start;
  button.innerHTML=badge(start).replaceAll('rim160','rim-'+start)+'<span>'+seasonName(start)+' · '+month(start)+'<small></small></span>';
  list.append(button)
 }
 function update(){
  for(const button of list.children){
   const worn=button.dataset.frame===data.frame;
   button.setAttribute('aria-pressed',worn);
   button.querySelector('small').textContent=worn?'Снять рамку':'Надеть рамку'
  }
 }
 update();root.append(section);
 list.onclick=async event=>{
  const button=event.target.closest('button');
  if(!button||list.hasAttribute('aria-busy'))return;
  list.setAttribute('aria-busy','true');
  try{
   const next=await call('wear',{month:button.dataset.frame===data.frame?null:button.dataset.frame});
   if(!next||next.error||!Object.hasOwn(next,'frame'))throw Error();
   data.frame=next.frame;update()
  }catch{if(list.isConnected)notify('Не удалось изменить рамку. Попробуй ещё раз.')}
  finally{list.removeAttribute('aria-busy')}
 }
}

export function mountClub(root,api){
 const {esc:e,notify,account,images,photo,share,main}=api;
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
 async function handle(ev){
  const b=ev.target.closest('button[data-act]');
  if(!b||locked||b.disabled||!action)return;
  const [a,...rest]=b.dataset.act.split(':');
  const current=ticket;
  try{
   locked=true;b.setAttribute('aria-busy','true');
   await action(a,rest.join(':'),b)
  }catch(err){if(current===ticket&&alive())notify("Не удалось выполнить действие. Попробуй ещё раз.")}
  finally{locked=false;b.removeAttribute('aria-busy')}
 }
 root.addEventListener('click',handle,{signal:api.signal});
 api.signal.addEventListener('abort',leave,{once:true});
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
   (saved.length?'<h2>На этом устройстве</h2>':'')+saved.map((b,i)=>`<div class="item160">${act('edit:'+i,`<span>${e(b.title||'Без названия')}<small>Тиров · ${b.rows.length}　Напитков · ${idList(b).length}</small></span>`,'author160')}${mini('cross','delete:'+i,'Удалить подборку')}</div>`).join(''),
   (a,v)=>{
    if(a==='new')go(()=>editor());
    if(a==='edit')go(()=>editor(saved[v]));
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
    tabs(themes,b.theme,'theme:')+row(act('setup',custom?'Готово':'Настроить тиры'))+
    (custom?`<section class="panel160">${b.rows.map((r,i)=>`<div class="edit160">
     <input type="color" aria-label="Цвет тира ${i+1}" data-color="${i}" value="${r.color}">
     <input aria-label="Название тира ${i+1}" data-title="${i}" maxlength="18" value="${e(r.name)}">
     ${mini('up','up:'+i,'Переместить выше')}${mini('down','down:'+i,'Переместить ниже')}${mini('cross','drop:'+i,'Удалить тир')}</div>`).join('')}
     ${b.rows.length<8?act('add','Добавить тир'):''}</section>`:'')+
    (picked?`<div class="move160"><b>${e(name(picked))}</b><small>Выбери тир</small>${row(b.rows.map((r,i)=>act('assign:'+i,e(r.name),'dest160','style="background:'+r.color+';color:'+contrast(r.color)+'"')).join(''))}
     ${row(act('cancel','Отмена')+(idList(b).includes(picked)?act('remove','Убрать') :''))}</div>`:
     '<p class="muted">Перетащи напиток или нажми на него и выбери тир. Изменения сохраняются на этом устройстве.</p>')+
    boardView(b,true,picked)+`<label>Добавить из рейтинга<input type="search" id="search160" placeholder="Название или категория" value="${e(query)}"></label><div id="choices160"></div>`,
    (a,v)=>{
     if(afterDrag)return;
     const i=+v;
     if(a==='export'){
      b.title=b.title.trim();
      if(!b.title){$('#title160').focus();return notify('Дай подборке название.')}
      if(!count)return notify('Добавь напиток в подборку.');
      return exportBoard(b,b.title)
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

 root.innerHTML='';
 boards();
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
#club160 .line160,#club160 .head160,#club160 .item160{display:flex;align-items:center;justify-content:space-between;gap:10px}
#club160 .head160{margin:2px 0 15px}
#club160 .rail160{display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none;scroll-snap-type:x proximity;padding:4px 2px;margin:6px 0 10px}
#club160 .rail160 button{flex:1 0 auto;scroll-snap-align:start}
#club160 .rail160::-webkit-scrollbar{display:none}
#club160 button.pill160{background:var(--paper);color:var(--dim);border:1px solid var(--line);border-radius:24px;padding:10px 15px}
#club160 button.pill160[aria-pressed=true]{color:white;background:#105ecc;border-color:transparent}
#club160 small,#club160 .muted{display:block;font-size:14px;font-weight:500;line-height:1.38;color:var(--dim)}
#club160 .panel160{display:block;padding:15px;margin:12px 0;border-radius:21px;background:var(--paper);border:1px solid var(--line)}
#club160 .panel160 label{margin:0 0 12px}
#club160 .arena160{position:relative;isolation:isolate;overflow:hidden;padding:21px;border-radius:26px;background:radial-gradient(ellipse at 92% 43%,#365f9f,transparent 58%),linear-gradient(110deg,#042f63,#10254c);color:white;margin-bottom:12px}
#club160 .arena160:before{content:'';position:absolute;z-index:-1;inset:-50% -52% -42% 40%;border-radius:50%;transform:rotate(-30deg);background:repeating-radial-gradient(ellipse,transparent 0 9px,#abeaff2b 9px 10px);pointer-events:none}
#club160 .arena160 small{color:#d1ebff;font-size:14px;font-weight:650}
#club160 .arena160 h2{font-size:clamp(21px,5.6vw,27px);line-height:1.12;margin:7px 0 12px}
#club160 .arena160 p{font-size:14px;line-height:1.4;margin:0;color:#e3f3ff}
#club160 .sample160 p{max-width:24ch;font-size:16px}
#club160 .sample160{background:linear-gradient(120deg,#20337b,#055f8b)}
#club160 .bright160{margin-top:19px;background:#d1f6ff;color:#043665}
#club160 .choice160{width:100%;justify-content:space-between;text-align:left;background:transparent;color:var(--ink);padding:9px 6px;gap:11px;position:relative;overflow:hidden}
#club160 .choice160>span:not(.letter160){flex:1}
#club160 .choice160 small,#club160 .item160 small{font-size:13px;margin-top:3px}
#club160 .can160,#club160 .letter160{width:45px;height:54px;flex:none;object-fit:cover;border-radius:10px;background:var(--ice);pointer-events:none;user-select:none;-webkit-user-drag:none}
#club160 .letter160{display:grid;place-items:center;font-size:21px;font-weight:800;color:var(--blue)}
#club160 .item160,#club160 .choice160{border-bottom:1px solid var(--line);padding:11px 0;border-radius:0}
#club160 .item160>span{flex:1;font-weight:680}
#club160 .item160>button:not(.author160){flex:none;max-width:43%}
#club160 .author160{background:transparent;padding:0;text-align:left;justify-content:start;flex:1;color:var(--ink);font-weight:775}
#club160 .edit160{display:grid;grid-template-columns:38px minmax(42px,1fr) repeat(3,44px);align-items:center;gap:3px}
#club160 .edit160 input{padding:5px;margin:2px 0;border-radius:9px}
#club160 .edit160 button{background:transparent}
#club160 .ocean{--a:#082852;--b:#07628f;--c:#72f7ed}
#club160 .berry{--a:#321658;--b:#962260;--c:#ffc4dd}
#club160 .dawn{--a:#31194d;--b:#9e3939;--c:#ffe08c}
#club160 .board160{color:white;background:linear-gradient(145deg,var(--a),var(--b))}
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
@media(max-width:360px){#club160 .panel160{padding:11px}#club160 .edit160{gap:0}}
`;
