// The foil is a local view of the same, deduplicated rating snapshot as detail().
const finishes=[
 ['Без оценок','#cff5ff','#b5c8dc','#2c4962'],
 ['Легендарная','#fff3ba','#ffb651','#99384e'],
 ['Эпическая','#fbe3ff','#e991ff','#6027c6'],
 ['Редкая','#c3fff4','#47ebfb','#134fc0'],
 ['Обычная','#e6f4ff','#a8ccfd','#2e5690']
];

export function rarity(votes,total){
 if(!votes||!total)return 0;
 const share=votes*100/total;
 return share<=5?1:share<=15?2:share<=30?3:4
}

export function collect(all,me,time){
 const actors=new Set(),mine=[];
 for(const category of all){
  for(const d of category.items){
   for(const r of d.ratings){
    actors.add(r.author);
    if(r.author===me)mine.push({d,at:time(r)||0})
   }
  }
 }
 mine.sort((a,b)=>b.at-a.at||a.d.name.localeCompare(b.d.name,'ru'));
 return {total:actors.size,mine:mine.map(row=>row.d)}
}

const svg=(d,size=24)=>`<svg viewBox="0 0 ${size} ${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const jewel=`<svg viewBox="0 0 32 28" aria-hidden="true">
 <path fill="var(--a)" d="M1 10 8 2H24L31 10 16 26Z"/>
 <path fill="white" d="M1 10 8 2 11 10 16 2 21 10Z"/>
 <path fill="var(--b)" d="M16 26 1 10H11ZM24 2 31 10H21Z"/>
 <path fill="var(--d)" d="M16 26 21 10H31ZM8 2H16L11 10Z"/>
 <path d="M1 10H31M11 10 16 26 21 10 16 2Z" fill="none" stroke="#fff" stroke-width="1.1"/>
</svg>`;
const mark=`<svg viewBox="0 0 31 36" fill="none" aria-hidden="true">
 <path d="M17 25 22 4 29 2" stroke="var(--a)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M3 11H26L22.5 31Q15 35 6.5 31Z" stroke="var(--a)" stroke-width="2.6"/>
 <path d="M5 22Q9 18 15 21T24 19L22 31Q14 34 7 31Z" fill="var(--b)"/>
</svg>`;
const iconPhone=svg('M8 3H16Q18 3 18 5V19Q18 21 16 21H8Q6 21 6 19V5Q6 3 8 3ZM11 18H13M2 9V15M22 9V15');
const arrow=svg('M9 5L16 12L9 19');
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');

// Fixed engraving under the movable reflection. Nothing is redrawn on a drag.
const engraving=`<svg class="etch170" viewBox="0 0 360 500" preserveAspectRatio="none" fill="none" aria-hidden="true">
 <defs>
  <linearGradient id="alloy170" x1="0" x2="1" y1="0" y2=".65">
   <stop stop-color="#fff"/><stop offset=".18" stop-color="var(--b)"/><stop offset=".35" stop-color="#c1fff8"/>
   <stop offset=".52" stop-color="#b4a1ff"/><stop offset=".72" stop-color="var(--a)"/><stop offset=".91" stop-color="var(--b)"/><stop offset="1" stop-color="#fff"/>
  </linearGradient>
  <path id="spark170" d="M0 -12Q1 -1 9 0Q1 1 0 12Q-1 1 -9 0Q-1 -1 0 -12" fill="#fff"/>
  <path id="facet170" d="M0 -160 -12 -109 0 -95 12 -109Z"/>
  <path id="side170" d="M15 95V151L28 174V220L15 242V284M15 162L22 176V217L15 230M17 185L21 196L17 207L13 196Z"/>
 </defs>
 <g transform="translate(180 192)">
  <g fill="url(#alloy170)" opacity=".18">${repeat(36,i=>`<use href="#facet170" transform="rotate(${i*10}) scale(${i%2?.87:1})"/>`)}</g>
  <g stroke="url(#alloy170)">
   <circle r="141" opacity=".8" stroke-dasharray="1 6" stroke-width="2.6"/>
   <circle r="134" opacity=".5"/><circle r="125" opacity=".5" stroke-dasharray="42 4 2 4"/>
   ${repeat(16,i=>`<ellipse rx="101" ry="148" transform="rotate(${i*11.25})" stroke-width=".8" opacity=".53"/>`)}
  </g>
 </g>
 <g stroke="url(#alloy170)" stroke-linejoin="round">
  <path d="M21 7H339L353 21V479L339 493H21L7 479V21Z" stroke-width="1.4"/>
  <path d="M27 12H333L348 27V473L333 488H27L12 473V27Z" opacity=".55" stroke-width=".7"/>
  <path d="M16 47V29L29 16H58M302 16H331L344 29V47M16 453V471L29 484H58M302 484H331L344 471V453" stroke-width="2"/>
  <path d="M26 61H132L139 64H221L228 61H334" opacity=".83"/>
  <use href="#side170"/><use href="#side170" transform="translate(360) scale(-1 1)"/>
  <g stroke-width=".85">${repeat(17,i=>`<path d="M11 ${248+i*3} Q85 ${349-i*3} 174 ${300+i} T349 ${260+i*3}" opacity="${.8-i*.033}"/>`)}</g>
 </g>
 ${[[43,123,1],[76,85,.4],[310,100,.88],[314,238,.5],[58,246,.7],[289,286,1.1],[30,261,.29],[300,125,.3],[44,85,.33],[82,285,.58],[180,63,.56]].map(([x,y,z])=>`<use href="#spark170" transform="translate(${x} ${y}) scale(${z})"/>`).join('')}
</svg>`;

function face(d,api,total){
 const n=d.ratings.length,level=rarity(n,total),[label,a,b,deep]=finishes[level];
 const own=d.ratings.find(r=>r.author===api.me);
 const title=api.esc(d.name),cat=api.esc(d.cat);
 const photo=api.source?.naturalWidth&&api.source.src.startsWith('data:image/jpeg;base64,')?api.source.src.slice(23):d.cover;
 const scores=[['Среднее',n?api.num(d.points):'—'],['Оценок',n],['Мой тир',own?.grade||'—']];
 return `<article class="card170" aria-label="${title}" style="--a:${a};--b:${b};--d:${deep}">
   <div class="plate170">
    ${engraving}
    <div class="port170"><div class="lens170">
     <span class="blank170">${mark}</span>
     ${photo?api.img(photo,'art170'):''}
    </div></div>
    <div class="foil170" aria-hidden="true"></div>
    <div class="glow170" aria-hidden="true"></div>
   </div>
   <div class="line170"><strong>${mark}UDTL</strong><span>${jewel}${label}</span></div>
   <div class="name170"><small>${cat}</small><h3 class="${d.name.length>21?'long170':''}" dir="auto">${title}</h3></div>
   <dl class="stats170">${scores.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
  </article>`
}


function lighting(root,api){
 const q=s=>root.querySelector(s),stage=q('.stage170'),phone=q('.phone170'),hint=q('.hint170');
 const media=matchMedia('(prefers-reduced-motion: reduce)');
 const device=window.isSecureContext&&window.DeviceOrientationEvent;
 const {signal}=api;
 const on=(el,type,fn)=>el.addEventListener(type,fn,{signal});
 let x=0,y=0,tx=0,ty=0,raf=0,prev=0,grip=null,base,enabled=false,sensorTimeout,rect;
 let card,glow,foil;
 const clamp=x=>Math.min(1,Math.max(-1,x));
 const active=()=>root.isConnected&&!signal.aborted&&!stage.hidden&&!document.hidden&&!media.matches;
 function draw(){
  if(!card)return;
  card.style.transform=!x&&!y?'none':`rotateY(${x*13}deg) rotateX(${-y*11}deg)`;
  glow.style.transform=`translate3d(${x*26}%,${y*24}%,0)`;
  foil.style.transform=`translate3d(${x*18-y*6}%,${y*11}%,0) rotate(${x*5}deg)`;
  glow.style.opacity=String(.43+.34*Math.max(Math.abs(x),Math.abs(y)))
 }
 function step(now){
  raf=0;
  if(!active()){reset();return}
  const dt=prev?Math.min(50,now-prev):16;
  prev=now;
  const ease=1-Math.exp(-dt/(grip!=null?52:92));
  x+=(tx-x)*ease;y+=(ty-y)*ease;
  if(Math.abs(x-tx)+Math.abs(y-ty)<.002){x=tx;y=ty;prev=0}
  else raf=requestAnimationFrame(step);
  draw()
 }
 function aim(a,b){
  tx=clamp(a);ty=clamp(b);
  if(!raf&&active())raf=requestAnimationFrame(step)
 }
 function reset(){
  if(grip!=null&&stage.hasPointerCapture(grip))stage.releasePointerCapture(grip);
  cancelAnimationFrame(raf);raf=prev=0;grip=null;base=null;rect=null;
  x=y=tx=ty=0;draw()
 }
 function update(){
  phone.hidden=!device||media.matches;
  phone.setAttribute('aria-pressed',String(enabled));
  phone.setAttribute('aria-label',enabled?'Выключить наклон телефона':'Включить наклон телефона');
  hint.textContent=media.matches?'':enabled?'Наклоняй телефон или веди пальцем по карточке':'Проведи пальцем по карточке, чтобы увидеть блики'
 }
 function sensor(e){
  if(!active()||!enabled||grip!=null||!Number.isFinite(e.gamma)||!Number.isFinite(e.beta))return;
  clearTimeout(sensorTimeout);
  const a=(screen.orientation?.angle??window.orientation??0)*Math.PI/180;
  if(!base||a!==base.a)base={a,b:e.beta,g:e.gamma};
  const u=(e.gamma-base.g)/22,v=((e.beta-base.b+540)%360-180)/22;
  aim(u*Math.cos(a)+v*Math.sin(a),v*Math.cos(a)-u*Math.sin(a))
 }
 function off(){
  enabled=false;base=null;clearTimeout(sensorTimeout);
  window.removeEventListener('deviceorientation',sensor)
 }
 on(phone,'click',async()=>{
  if(enabled){off();aim(0,0);update();return}
  if(!active()||!device||phone.disabled)return;
  phone.disabled=true;
  try{
   if(typeof device.requestPermission==='function'&&await device.requestPermission()!=='granted')throw Error('denied');
   if(!active())return;
   enabled=true;window.addEventListener('deviceorientation',sensor);update();
   sensorTimeout=setTimeout(()=>{
    if(!base&&active()){
     off();update();hint.textContent='Датчик недоступен. Проведи пальцем по карточке.'
    }
   },3500)
  }catch{
   if(active())hint.textContent='Нет доступа к наклону. Проведи пальцем по карточке.'
  }finally{phone.disabled=false}
 });
 function move(e){
  rect??=stage.getBoundingClientRect();
  if(rect.width&&rect.height)aim((e.clientX-rect.left)*2/rect.width-1,(e.clientY-rect.top)*2/rect.height-1)
 }
 on(stage,'pointerdown',e=>{
  if(!active()||grip!=null||!e.isPrimary||e.button!==0)return;
  grip=e.pointerId;rect=null;stage.setPointerCapture(grip);move(e)
 });
 on(stage,'pointermove',e=>{
  if(!active()||!(grip===e.pointerId||grip==null&&e.pointerType==='mouse'&&!e.buttons))return;
  move(e)
 });
 const end=e=>{
  if(grip!==e.pointerId)return;
  grip=null;base=null;rect=null;aim(0,0)
 };
 for(const type of ['pointerup','pointercancel','lostpointercapture'])on(stage,type,end);
 on(stage,'pointerleave',()=>{if(grip==null){rect=null;aim(0,0)}});
 on(window,'blur',reset);on(window,'resize',reset);on(root.closest('dialog'),'scroll',()=>{rect=null});
 on(document,'visibilitychange',()=>{reset();if(document.hidden){off();update()}});
 on(media,'change',()=>{reset();off();update()});
 signal.addEventListener('abort',()=>{off();reset()},{once:true});
 update();
 function refresh(direction,animate){
  reset();card=q('.card170');glow=q('.glow170');foil=q('.foil170');
  if(animate&&active()){x=direction*.69;y=-.28;aim(0,0)}
  draw()
 }
 refresh.pause=()=>{off();reset();update()};
 return refresh
}

export function showCards(root,api){
 const {drink,signal}=api;
 const {mine,total}=collect(api.all,api.me,api.time);
 const cards=drink?[drink]:mine;
 if(!cards.length){
  root.innerHTML='<p>Оцени первый напиток, и его карточка появится здесь.</p>';
  return
 }
 const album=!drink;
 root.innerHTML=`<style>${style}</style>
 <div class="stage170" aria-live="polite" aria-atomic="true"></div>
 <div class="meta170"><span class="credit170"></span><button type="button" class="retry170" hidden>Загрузить фото ещё раз</button></div>
 <section id="rules170" hidden><h3></h3><p></p>
  <ul>${finishes.slice(1).map(([label,a,b,deep],i)=>`<li style="--a:${a};--b:${b};--d:${deep}">${jewel}<span>${label}</span>${['до 5%','до 15%','до 30%','более 30%'][i]}</li>`).join('')}</ul>
  <p>Чем меньше доля участников, оценивших напиток, тем реже карточка. Редкость меняется вместе с рейтингом.</p></section>
 <div class="foot170">
  <button type="button" class="why170" aria-expanded="false" aria-controls="rules170">${svg('M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5M12 7.8v.3')}Редкость</button>
  <button type="button" class="phone170" hidden>${iconPhone}Наклон</button>
 </div>

 <div class="lower170">${album?`<button type="button" class="prev170" aria-label="Предыдущая карточка">${arrow}</button><span class="count170"></span><button type="button" class="next170" aria-label="Следующая карточка">${arrow}</button>`:'<span class="owned170"></span>'}</div>
 <p class="hint170" role="status"></p>`;
 const q=s=>root.querySelector(s),stage=q('.stage170'),rules=q('#rules170'),why=q('.why170'),credit=q('.credit170'),retry=q('.retry170');
 const refresh=lighting(root,api);
 let index=0,watch;
 const toggler=()=>{
  rules.hidden=!rules.hidden;
  why.setAttribute('aria-expanded',String(!rules.hidden));
  stage.hidden=!rules.hidden;
  q('.meta170').hidden=!rules.hidden;
  q('.hint170').hidden=!rules.hidden;
  if(!rules.hidden)refresh.pause();
  why.lastChild.textContent=rules.hidden?'Редкость':'К карточке';
  if(rules.hidden)refresh(1,false)
 };
 why.onclick=toggler;
 function render(dir=1,animate=true){
  watch?.disconnect();
  const d=cards[index];
  const n=d.ratings.length,own=d.ratings.some(r=>r.author===api.me);
  stage.innerHTML=face(d,api,total);
  q('#rules170 h3').textContent=d.name;
  root.querySelectorAll('#rules170 li').forEach((el,i)=>{
   if(i+1===rarity(n,total))el.setAttribute('aria-current','true');
   else el.removeAttribute('aria-current')
  });
  q('#rules170 p').textContent=n?`Напиток оценили ${n} из ${total} участников рейтинга (${api.num(100*n/total)}%).`:'Редкость появится после первой оценки.';
  if(album){
   q('.count170').textContent=`${index+1} из ${cards.length}`;
   q('.prev170').disabled=q('.next170').disabled=cards.length<2
  }else q('.owned170').textContent=own?'В моей коллекции':'Оцени напиток, чтобы добавить в коллекцию';
  credit.replaceChildren();retry.hidden=true;
  const image=q('.art170');
  if(image){
   image.width=220;image.height=220;
   image.setAttribute('fetchpriority','high');
   const ready=()=>{
    if(!image.isConnected||!image.naturalWidth)return;
    const ratio=image.naturalWidth/image.naturalHeight;
    if(ratio<.78||ratio>1.3){
     // Keep both ends of a tall can or a horizontal bottle inside the round window.
     // The package retains its original aspect ratio and is never clipped to fill it.
     const fit=95/Math.hypot(1,ratio);
     image.style.width=(fit*ratio)+'%';image.style.height=fit+'%';
     image.classList.add('pack170')
    }
    image.classList.add('loaded170');retry.hidden=true;
    const id=api.photoSource(image.getAttribute('src')?.split(',')[1]||'');
    if(id||api.credit?.href){
     const a=document.createElement('a');
     a.href=id?'https://world.openfoodfacts.org/product/'+id:api.credit.href;
     a.target='_blank';a.rel='noopener noreferrer';
     a.textContent=id?'Open Food Facts · CC BY-SA':api.credit.textContent;
     credit.replaceChildren(a)
    }
   };
   const update=()=>{
    if(!image.isConnected)return;
    const failed=image.hasAttribute('data-failed');
    retry.hidden=!failed;
    if(failed)image.classList.remove('loaded170')
   };
   image.onload=ready;
   image.addEventListener('error',()=>{
    if(!image.dataset.photo)credit.textContent='Фото недоступно'
   });
   if(image.dataset.photo){
    watch=new MutationObserver(update);
    watch.observe(image,{attributes:true,attributeFilter:['data-failed']});
    retry.onclick=()=>api.retry(image);
    api.load(image)
   }
   if(image.complete)ready()
  }
  refresh(dir,animate&&api.motion())
 }
 signal.addEventListener('abort',()=>watch?.disconnect(),{once:true});
 if(album){
  const turn=(dir,animate)=>{
   if(cards.length<2)return;
   index=(index+dir+cards.length)%cards.length;render(dir,animate)
  };
  q('.prev170').onclick=e=>turn(-1,e.detail!==0);
  q('.next170').onclick=e=>turn(1,e.detail!==0);
  root.closest('dialog').addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
   e.preventDefault();turn(e.key==='ArrowRight'?1:-1,false)
  },{signal})
 }
 render()
}


const style=`
#cards170 .content170{--size:min(360px,86vw,max(238px,calc(70dvh - 151px)));font-variant-numeric:tabular-nums}
#cards170 .stage170{
 position:relative;container-type:inline-size;width:var(--size);margin:14px auto 0;
 perspective:860px;touch-action:none;user-select:none;-webkit-user-select:none;
 -webkit-touch-callout:none;cursor:grab;
}
#cards170 .stage170:active{cursor:grabbing}
#cards170 .card170{
 display:block;position:relative;box-sizing:border-box;min-height:139cqw;padding:91cqw 6.8cqw 7.5cqw;
 transform-style:preserve-3d;will-change:transform;text-align:center;pointer-events:none;
 color:white;border:none;border-radius:6.4cqw;
 background:linear-gradient(133deg,#fff 1%,var(--d) 9%,var(--a) 25%,#eb9af6 35%,#86eeff 42%,#041534 49%,var(--b) 56%,#fff 74%,var(--b) 83%,#fff 94%);
 box-shadow:0 2px 0 #6689a3,0 4px 0 #263352,0 24px 40px -17px #000b;
}
#cards170 .plate170{
 position:absolute;inset:1.05cqw;border-radius:5.5cqw;overflow:hidden;isolation:isolate;
 background:radial-gradient(ellipse at 50% 37%,var(--b) 0%,var(--d) 24%,transparent 51%),
  linear-gradient(147deg,#142346 1%,#07112a 27%,var(--d) 40%,#070d26 67%,#151f43);
 box-shadow:inset 0 1px 5px #030e26,inset 0 0 0 1px #fff9
}
#cards170 .etch170{position:absolute;inset:0;width:100%;height:100%;max-width:none;overflow:visible}
#cards170 .port170{
 position:absolute;top:21.3cqw;left:18%;width:64%;aspect-ratio:1;border-radius:50%;padding:1.28cqw;
 box-sizing:border-box;background:linear-gradient(146deg,#fff9bd,#5dceee 20%,#fff 34%,var(--d) 46%,#fff 57%,#d1a5ff 75%,var(--a));
 box-shadow:0 0 0 1cqw #091833,0 0 0 1.35cqw var(--b),0 0 0 2.45cqw #08193988,0 5px 35px var(--d)
}
#cards170 .lens170{position:relative;width:100%;height:100%;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 20%,var(--d),#030d25 75%)}
#cards170 .lens170:after{content:'';position:absolute;inset:0;box-shadow:inset 1px 2px 8px #0823506e,inset -2px -3px 4px #fff7;border-radius:50%}
#cards170 .art170{position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:contain;background:#f3f6fe;opacity:0;-webkit-user-drag:none}
#cards170 .art170.loaded170{opacity:1}
#cards170 .art170.pack170{margin:auto;border-radius:12% / 5%;box-shadow:0 6px 12px #0006}
#cards170 .lens170:has(.pack170){background:radial-gradient(ellipse at 42% 42%,var(--b),var(--d) 40%,#030f25 80%)}
#cards170 .lens170:has(.pack170) .blank170{display:none}
#cards170 .blank170{position:absolute;inset:0;display:grid;place-items:center}
#cards170 .blank170 svg{width:37%;height:45%}
#cards170 .photo-retry{display:none}
#cards170 .foil170,#cards170 .glow170{position:absolute;pointer-events:none;will-change:transform}
#cards170 .foil170{
 inset:-67%;opacity:.84;mix-blend-mode:screen;
 background:repeating-linear-gradient(124deg,transparent 0% 6%,#6befff85 11%,#556eff5e 13%,#df62ff94 16%,#fa987c78 19%,#fde79459 21%,#58ffc465 24%,transparent 28% 34%),
  repeating-linear-gradient(60deg,#c1d9ff30 0px,transparent 1px 4px);
 mask-image:radial-gradient(ellipse at 50% 46%,#0002 8%,#000 26%,#0002 38%);
 -webkit-mask-image:radial-gradient(ellipse at 50% 46%,#0002 8%,#000 26%,#0002 38%)
}
#cards170 .glow170{
 inset:-40%;mix-blend-mode:screen;
 background:radial-gradient(ellipse at 33% 32%,#fff 0%,#b1ceff87 8%,transparent 29%),
 linear-gradient(121deg,transparent 33%,#fcfff83a 38%,#fff9 39%,transparent 45%,transparent 56%,#b4fcff64 67%,transparent 68%)
}
#cards170 .line170{position:absolute;top:6.7cqw;left:8cqw;right:8cqw;display:flex;align-items:center;justify-content:space-between;font-size:max(12px,4.5cqw);line-height:1.08;text-shadow:0 2px 5px #00112c}
#cards170 .line170 strong,#cards170 .line170 span{display:inline-flex;align-items:center;gap:1.5cqw}
#cards170 .line170 strong{font-size:5.3cqw;font-weight:940;letter-spacing:-.03em}
#cards170 .line170 span{font-weight:770;color:var(--a)}
#cards170 .line170 svg{width:6cqw;height:6.5cqw}
#cards170 .name170{position:relative;min-height:20cqw;display:flex;flex-direction:column;justify-content:center;text-shadow:0 2px 6px #0009;overflow-wrap:anywhere}
#cards170 .name170 small{font-weight:680;line-height:1.15;font-size:max(12px,4.2cqw);color:var(--a)}
#cards170 .name170 h3{margin:1cqw 0 0;letter-spacing:-.029em;text-wrap:balance;font-size:clamp(20px,7.7cqw,29px);font-weight:865;line-height:1.07;color:#fff}
#cards170 .name170 h3.long170{font-size:max(17px,5.9cqw)}
#cards170 .stats170{position:relative;display:grid;grid-template-columns:repeat(3,1fr);margin:3cqw 0 0;padding-top:3.3cqw;border-top:1px solid #d6ebff69;text-shadow:0 1px 5px #010619;line-height:1.2}
#cards170 .stats170 div+div{border-left:1px solid #d6ebff56}
#cards170 dt{font-size:max(12px,3.8cqw);color:#e2eeff;font-weight:600}
#cards170 dd{font-size:6.2cqw;font-weight:820;margin:.7cqw 0 0}
#cards170 .stats170 div:last-child dd{color:var(--a)}
#cards170 .meta170{margin:12px auto 0;font-size:13px;color:#c6def9}
#cards170 .meta170 a{display:inline-block;color:inherit;text-decoration:underline;padding:8px 0}
#cards170 .foot170,#cards170 .lower170{display:flex;justify-content:center;align-items:center;gap:8px;margin:6px auto 0}
#cards170 .content170 button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:44px;min-width:44px;padding:8px 14px;width:auto;border:1px solid #dae9ff24;background:#9ec8ff14;color:#e3f3ff;border-radius:22px;font-size:15px;line-height:1.25;font-weight:690}
#cards170 .content170 button:disabled{opacity:.5}
#cards170 .content170 button[aria-pressed=true],#cards170 .content170 button[aria-expanded=true]{background:#ade8ff;color:#092646}
#cards170 .content170 button[hidden]{display:none}
#cards170 button svg{width:20px;height:20px;flex:none}
#cards170 .lower170{gap:20px;min-height:36px;font-size:15px;font-weight:640;line-height:1.32}
#cards170 .lower170 button{padding:10px;width:62px;border-radius:22px}
#cards170 .prev170 svg{transform:rotate(180deg)}
#cards170 .count170{min-width:7ch}
#cards170 .hint170{font-size:14px;max-width:34ch;margin:6px auto 0;color:#ccdef4;text-wrap:balance;line-height:1.36}
#cards170 .hint170:empty,#cards170 [hidden],#cards170 .content170:has(#rules170:not([hidden])) button.phone170{display:none}
#cards170 #rules170{margin:12px auto;padding:14px 16px;max-width:360px;background:#142948;border-radius:18px;text-align:left;color:#e7f2ff;line-height:1.45;font-size:15px}
#cards170 #rules170 p{margin:0}
#cards170 #rules170{overflow-wrap:anywhere;box-sizing:border-box;min-height:min(480px,calc(var(--size)*1.39))}
#cards170 #rules170 h3{margin:0 0 8px;color:white;font-size:20px;line-height:1.15}
#cards170 #rules170 ul{list-style:none;padding:0;margin:13px 0}
#cards170 #rules170 li{display:flex;align-items:center;gap:7px;min-height:38px;border-top:1px solid #d5e6ff30}
#cards170 #rules170 li:last-child{border-bottom:1px solid #d5e6ff30}
#cards170 #rules170 svg{width:20px;height:20px;flex-shrink:0}
#cards170 #rules170 li span{flex:1;font-weight:690;color:var(--a)}
#cards170 #rules170 li[aria-current]{background:#ffffff14}
@media (hover:hover){#cards170 .content170 button:hover:not(:disabled){border-color:#b1d5ffb3}}
@media (prefers-reduced-motion:reduce){#cards170 .stage170{cursor:default;touch-action:auto}}
@media (max-height:680px){
 #shell #cards170{padding-block:6px}
 #cards170 .stage170{margin-top:7px}
 #cards170 .meta170{margin-top:8px}
 #cards170 .content170{--size:min(85vw,max(226px,calc(70dvh - 166px)))}
 #cards170 .lower170{margin-top:4px}
}
@media (max-height:510px) and (orientation:landscape){
 #shell #cards170{width:min(96vw,700px)}
 #cards170 .stage170{float:left;--size:max(199px,calc(70dvh - 60px));margin:0 20px 10px 0}
 #cards170 .content170{display:flow-root}
}
`;
