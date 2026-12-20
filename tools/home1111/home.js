function createHome1111(){
 const labels=['Витрина','Лидеры','Стаканчик'];
 let version=Number(new URLSearchParams(location.search).get('home'));
 let category='Энергетики',slide=0,offset=0;
 const order=()=>version===3?['card','rail','short']:['rail','card','short'];
 function blocks(){
  const titles={
   card:version===3?'Стаканчик и цель дня':'Серия и цель дня',
   rail:version===2?'Лидеры и подборки':'Подборки',
   short:'Рейтинг по категориям'
  };
  return Object.fromEntries(order().map(id=>[id,titles[id]]))
 }
 const layoutKey=()=>'udtl-home1111:'+appData.accountId+':'+version;
 // Fronts already packaged with the catalogue. The bounding rectangles
 // belong to these exact photos, never crop a participant's own uploads.
 const fronts=new Map([
  ['Burn Apple Kiwi',['5060466510982','Burn','Apple Kiwi','#a9dc32','#324519',40,89,29.5,6]],
  ['Red Bull The Red Edition Арбуз',['9002490250126','Red Bull','Арбуз','#ff665c','#741c31',38,73,33,22]],
  ['Gorilla Mint',['4680036912698','Gorilla','Mint','#2bdbff','#063867',88,98,6,1]],
  ['Burn Тропический Микс',['5060608742707','Burn','Тропический микс','#ba9dfd','#41348f',38,81,34.5,9]],
  ['Adrenaline Rush',['4600494694202','Adrenaline','Rush','#ffe180','#664226',94,96,3,1]],
  ['Red Bull Energy Drink',['9002490210397','Red Bull','Energy Drink','#76b4ff','#1b3894',81,92,9,4]],
  ['Flash UP Energy',['4600682557456','Flash UP','Energy','#9ff185','#15445c',93,96,3,1]],
  ['Adrenaline Rush Zero Sugar',['4600494666612','Adrenaline','Zero Sugar','#c5dcff','#415179',92,96,4,1]],
  ['Monster Energy Lewis Hamilton',['5060337508636','Monster','Lewis Hamilton','#ffa139','#7d2309',91,95,5,4]],
  ['Black Monster',['5060639124275','Black Monster','','#b0e465','#32541f',39,78,32,14]]
 ]);
 const front=d=>d.cat==='Энергетики'&&fronts.get(d.name);
 const colour=d=>{const f=front(d);return `--lit:${f?.[3]||'#7ec7ff'};--base:${f?.[4]||'#163a78'}`};
 function pack(d){
  const f=front(d);
  if(!f)return img(d.cover,'h11-other');
  const [code,,,,,width,height,left,top]=f;
  return `<span class="h11-can" aria-hidden="true"><img src="./art/catalogue/${code}.jpg" alt="" decoding="async" width="100" height="300" style="width:${10000/width}%;height:${10000/height}%;left:${-100*left/width}%;top:${-100*top/height}%;transform:${code==='9002490250126'?'rotate(-9deg)':'none'}"></span>`
 }
 function heading(p){
  const h=new Date().getHours();
  const greeting=h<5?'Доброй ночи':h<12?'Доброе утро':h<17?'Добрый день':'Добрый вечер';
  const face=framed(photoMarkup(nick(),state.avatar),'level');
  const value=p.next?(p.xp-p.start)/(p.next-p.start):1;
  return `<header class="h11-header">
    <button class="h11-face" id="home-profile" aria-label="Профиль · ${esc(nick())}">${face}</button>
    <div class="h11-intro"><h1 data-overview>${greeting}, <bdi>${esc(nick())}</bdi></h1>
     <div class="h11-level"><span>Ур. ${p.level}</span>${version===3?'':`<span class="h11-bar" aria-hidden="true"><i style="width:${100*value}%"></i></span>`}<span>${p.xp} XP</span></div>
    </div>
    <label class="h11-switch"><span>Тест ${version}/3 ${chevron}</span>
     <select id="home-design" name="home" aria-label="Вариант главной">${labels.map((l,i)=>`<option value="${i+1}" ${i+1===version?'selected':''}>${i+1}. ${l}</option>`).join('')}</select>
    </label>
   </header>`
 }
 function progress(p){
  const t=p.tasks,goal=udtlXP.goals.daily;
  const fire=glyph('M12 2c1 6-5 7-3 11-2 0-3-2-3-3-5 6 0 12 6 12 10 0 11-10 5-15 0 2-1 3-2 3 1-3-1-6-3-8Z');
  const target=glyph('M21 12a9 9 0 1 1-9-9m4 9a4 4 0 1 1-4-4m0 4 9-9m-4 0v4h4');
  const daily=`<button class="h11-daily" data-route100="today" aria-label="Активность. Серия ${streakDays(t.streak)}. Цель дня ${Math.min(t.daily,goal)} из ${goal}. Опыт ${factorLabel(t.factor)}">
    <span>${fire}${streakDays(t.streak)}</span><span>${target}Цель ${Math.min(t.daily,goal)}/${goal}</span><strong>${factorLabel(t.factor)} XP</strong>${chevron}
   </button>`;
  if(version!==3)return daily;
  // The scene style is inline. Resolve the profile assets from the page.
  const scene=p.level===10?'pour':'cups/'+p.level;
  return `<section class="h11-scene" style="--art:url('./workshop/themes/${scene}.svg')">
    <button id="home-glass" aria-label="Рассмотреть стакан уровня ${p.level} в 3D">
     <span class="h11-glass-info"><span>Уровень ${p.level}</span>
     <b>${esc(cupName(p.level))}</b>
     ${p.next===null?progressBar(1,1):progressBar(p.xp-p.start,p.next-p.start)}
     <small>${levelCaption(p)}</small></span>
     <span class="h11-orbit"><canvas width="420" height="420" aria-hidden="true"></canvas>
      <span>${glyph('M12 2 3 7v10l9 5 9-5V7L12 2Zm0 20V12l9-5M3 7l9 5')}3D</span></span>
    </button>${daily}</section>`
 }
 function bubbles(){
  return '<span class="h11-fizz" aria-hidden="true">'+[[6,26,6],[9,72,9],[18,82,5],[21,9,10],[30,92,4],[33,43,6],[44,6,4],[50,89,13],[60,16,5],[72,70,6],[83,15,12],[88,90,7],[64,37,8]].map(([y,x,n])=>`<i style="top:${y}%;left:${x}%;width:${n}px"></i>`).join('')+'</span>'
 }
 function showcase(picks){
  if(!picks.length)return '';
  const count=picks.length;
  const tap=glyph('M5 12h14m-6-6 6 6-6 6');
  return `<div class="h11-showcase"><div class="choice-rail h11-scenes" aria-label="Рекомендации" role="group">
   ${picks.map(({d,reason},i)=>{
    const f=front(d);
    return `<button class="h11-slide" data-product="${i}" style="${colour(d)}">
      <span class="h11-pack">${bubbles()}${pack(d)}</span>
      <span class="h11-text"><strong>${esc(f?f[1]:d.name)}</strong>${f?.[2]?`<b>${esc(f[2])}</b>`:''}
      <small>${esc(reason)}</small><span class="h11-link">О напитке ${tap}</span></span></button>`
   }).join('')}</div>${count>1?`<div class="h11-pages"><div aria-hidden="true">${picks.map((_,i)=>`<i class="${i===slide?'current':''}"></i>`).join('')}</div><button id="home-next" aria-label="Следующий напиток">${chevron}</button></div>`:''}</div>`
 }
 function picksSection(rows){
  const title='Для тебя';
  const link=`<button id="open-picks"><b>${title}</b><span>Все подборки ${chevron}</span></button>`;
  const cards=rows.slice(0,8).map(({d,reason},i)=>`<button data-product="${i}" class="h11-mini" style="${colour(d)}">
    <span class="h11-photo">${pack(d)}</span><span><b>${esc(d.name)}</b><small>${esc(reason)}</small></span></button>`).join('');
  return `<section id="home-picks">${link}${!rows.length?'<p class="hint">Пока нет новых рекомендаций. Можно изменить любимые вкусы в подборках.</p>':
   version===1?showcase(rows.slice(0,5)):`<div class="choice-rail h11-more">${cards}</div>`}</section>`
 }
 function podium(){
  const group=all.find(g=>g.name===category)||all[0];
  if(!group)return '';
  const items=group.items.slice(0,3);
  const title=d=>{
   const f=front(d);
   return f&&f[2]?esc(f[1])+'<br>'+esc(f[2]):esc(d.name)
  };
  return `<section class="h11-winners">
    <div class="h11-title"><h2>Лидеры</h2><label class="h11-choose">${esc(group.name)} ${chevron}
      <select aria-label="Лидеры категории" id="home-group" name="category">${all.map(g=>`<option ${g===group?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label></div>
    <div class="h11-podium">${items.map((d,i)=>`<button data-finalist="${i}" style="${colour(d)}" aria-label="${d.place} место. ${esc(d.name)}. Индекс ${num(scoreOf(d))}">
       <span class="h11-plinth">${pack(d)}<em>${d.place}</em></span>
       <b>${title(d)}</b><small>Индекс ${num(scoreOf(d))}</small>
     </button>`).join('')}</div>
    <button id="home-top">Весь рейтинг ${chevron}</button></section>`
 }
 function recommendations(rows){
  // The hero needs a catalogue photo. Preserve the order of the app's
  // predictions among eligible drinks. Full results remain in «Все подборки».
  const covered=rows.filter(({d})=>front(d));
  if(version===2){
   const featured=(all.find(g=>g.name===category)||all[0])?.items.slice(0,3)||[];
   const others=covered.filter(({d})=>!featured.includes(d));
   if(others.length)return others
  }
  return covered.length?covered:rows
 }
 function render(rows,content){
  const p=myProgress();
  const sections=[['categories','Категории'],['drinks','Напитки'],['friends','Лента']];
  const views=`<div class="scope rank-views" role="group" aria-label="Раздел рейтинга">${sections.map(([key,text])=>`<button data-rank-view="${key}" aria-pressed="${key==='categories'}">${text}</button>`).join('')}</div>`;
  const ranked=`<section class="h11-ranking"><div class="h11-title"><h2>Рейтинг</h2>
    <div class="scope" role="group" aria-label="Чьи оценки учитывать">
     <button data-scope="0" aria-pressed="true">Общий</button><button data-scope="1" aria-pressed="false">Мой</button>
    </div></div>${views}<div class="motion-window"><div class="rank-stream">${content}${scoreGuideButton()}</div></div></section>`;
  const picks=picksSection(recommendations(rows));
  const blocks={card:progress(p),rail:version===2?podium()+picks:picks,short:ranked};
  return `<div id="home100" class="h11 h11-v${version}">${heading(p)}
   ${layout100().map(key=>blocks[key]).join('')}
   <div class="h11-foot"><button data-route100="passport">${glyph(marks100.passport)}Паспорт вкуса ${chevron}</button>
    <button id="layout100" aria-label="Настроить главную">${glyph(marks100.layout)}</button></div></div>`
 }

 function drawGlass(canvas,p){
  const ctx=canvas.getContext('2d');
  ctx.scale(canvas.width/256,canvas.height/256);
  ctx.lineJoin=ctx.lineCap='round';
  cupBadges.drawPose(ctx,n=>+(p.level>=n));
  // Clear glasses reveal the fraction of this level that has been earned.
  // Leave the opaque and jewelled silhouettes intact.
  if(p.level!==10&&p.level!==11)return;
  const fraction=p.next?(p.xp-p.start)/(p.next-p.start):1;
  if(fraction<=0)return;
  const y=219-fraction*87;
  const still=document.createElement('canvas');
  still.width=canvas.width;still.height=canvas.height;
  still.getContext('2d').drawImage(canvas,0,0);
  const surface=new Path2D('M69 126Q128 142 187 126L173 218Q128 230 83 218Z');
  const fill=ctx.createLinearGradient(0,y,0,226);
  fill.addColorStop(0,'#1bf4ff90');fill.addColorStop(1,'#0648e9be');
  const start=performance.now(),animated=activeMotion();
  let last=-100;
  function paint(time){
   if(!canvas.isConnected)return;
   const t=Math.min(1,(time-start)/3400);
   const moving=animated&&t<1&&activeMotion();
   if(moving)requestAnimationFrame(paint);
   if(moving&&time-last<32)return;
   last=time;
   const motion=moving?Math.sin(t*Math.PI):0;
   ctx.clearRect(0,0,256,256);ctx.drawImage(still,0,0,256,256);
   ctx.save();ctx.clip(surface);
   ctx.beginPath();
   for(let x=64;x<=192;x+=2)ctx.lineTo(x,y+(1+motion*2)*Math.sin(x*.063+t*4*Math.PI));
   ctx.lineTo(192,230);ctx.lineTo(64,230);ctx.closePath();
   ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#c9ffffda';ctx.lineWidth=1.6;ctx.stroke();
   ctx.clip();
   for(let i=0;i<8;i++){
    const r=1+(i%3)*.65;
    ctx.beginPath();ctx.arc(90+(i*29%76),220-(220-y)*((i*.37+t)%1),r,0,2*Math.PI);
    ctx.strokeStyle='#ecffffcf';ctx.lineWidth=.9;ctx.stroke()
   }
   ctx.restore()
  }
  paint(start)
 }
 function bind(rows){
  const root=main.querySelector('.h11'),p=myProgress();
  matchCup190(root,p.level);
  const choice=$('home-design');
  choice.onchange=()=>{
   const value=Number(choice.value);
   if(value===version||!labels[value-1])return;
   const url=new URL(location.href);
   url.searchParams.set('home',value);
   try{history.replaceState(history.state,'',url)}catch{location.assign(url);return}
   version=value;offset=0;rank();if(keyboardAction)$('home-design').focus({preventScroll:true});
  };
  $('home-profile').onclick=()=>visit(3);
  const browse=$('open-picks');
  browse.onclick=()=>discover(null,{id:browse.id,top:main.scrollTop});
  const rail=root.querySelector('.choice-rail');
  const picks=recommendations(rows);
  if(rail){
   if(version===1){
    const pages=root.querySelectorAll('.h11-pages i');
    const sync=()=>{
     slide=Math.max(0,Math.min(rail.children.length-1,Math.round(rail.scrollLeft/(rail.clientWidth||1))));
     pages.forEach((dot,i)=>dot.classList.toggle('current',i===slide))
    };
    slide=Math.min(slide,rail.children.length-1);
    rail.scrollLeft=rail.clientWidth*slide;
    sync();rail.onscroll=sync;
    const next=$('home-next');
    if(next)next.onclick=()=>rail.scrollTo({left:rail.clientWidth*((slide+1)%picks.slice(0,5).length),behavior:activeMotion()?'smooth':'instant'})
   }else{
    rail.scrollLeft=offset;
    rail.onscroll=()=>{offset=rail.scrollLeft}
   }
  }
  function inspect(button,d){
   const scroll=main.scrollTop;
   const attr=button.hasAttribute('data-product')?'data-product':'data-finalist';
   const index=button.getAttribute(attr);
   detail(d.cat,d.id,{type:'discovery',restore:()=>{
    rank();main.scrollTop=scroll;
    main.querySelector(`[${attr}="${index}"]`)?.focus({preventScroll:true})
   }},button)
  }
  root.querySelectorAll('[data-product]').forEach(b=>b.onclick=()=>inspect(b,picks[+b.dataset.product].d));
  const select=$('home-group');
  if(select){
   const group=all.find(g=>g.name===category)||all[0];
   select.onchange=()=>{
    category=select.value;offset=0;
    const top=main.scrollTop;
    rank();main.scrollTop=top;if(keyboardAction)$('home-group').focus({preventScroll:true})
   };
   root.querySelectorAll('[data-finalist]').forEach(b=>b.onclick=()=>inspect(b,group.items[+b.dataset.finalist]));
   $('home-top').onclick=()=>{drinkSort='points';drinkCategory=group.name;rankView='drinks';rankLimit=24;rank()}
  }
  const glass=$('home-glass');
  if(glass){
   if(activeMotion())glass.querySelector('.h11-orbit').classList.add('is-live');
   drawGlass(glass.querySelector('canvas'),p);
   glass.onclick=()=>cupPreview(myProgress(),p.level,glass)
  }
 }
 return {render,bind,order,layoutKey,blocks}
}
