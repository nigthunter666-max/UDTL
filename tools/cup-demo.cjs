// Included only by the offline --cups build. Use the same progress calculation,
// promotion notice, gallery, player and per-level history as the signed-in app.
function cupDemo(){
 const key='udtl-demo-cups-xp-v1',max=levelStart(cupLevels.max);
 let bonus=0;
 try{
  const saved=Number(localStorage.getItem(key));
  if(Number.isSafeInteger(saved)&&saved>0)bonus=Math.min(max,saved)
 }catch{}
 const save=value=>{
  bonus=value;
  try{localStorage.setItem(key,String(bonus))}catch{}
 };
 const play=glyph('M7 4v16l13-8Z');
 const grid=glyph('M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z');
 const undo=glyph('M4 5v6h6M4 11a8 8 0 1 1 2 7');
 const plus=glyph('M5 12h14M12 5v14');
 const up=glyph('M5 17l7-7 7 7M5 10l7-7 7 7');
 const rotate=glyph('M5 8C1 9 1 14 5 15C9 17 20 17 22 13Q23 10 18 8M7 12l-3 3 3 4');
 let canvas,studio;
 function stage(){
  return '<div id="demo-stage"><canvas id="demo-model" aria-label="Стаканчик. Проведи по горизонтали для поворота."></canvas>'+
   '<span class="demo-version">Демо 1.10.13</span><span class="demo-rotate">'+rotate+'Вращай</span></div>'
 }
 function release(){
  studio?.destroy();studio=null;canvas=null
 }
 lifetime.signal.addEventListener('abort',release,{once:true});
 function display(p){
  const mount=$('demo-model');
  if(canvas)mount.replaceWith(canvas);
  else{
   canvas=mount;
   for(const event of ['pointerdown','touchstart']){
    canvas.addEventListener(event,e=>e.stopPropagation(),{passive:true})
   }
   try{
    const size=Math.round(Math.min(800,Math.max(448,canvas.clientWidth*Math.min(devicePixelRatio,2))));
    studio=cupStudio.attach(canvas,{size,quiet:true})
   }catch{
    const fallback=document.createElement('canvas');
    fallback.id=canvas.id;fallback.width=fallback.height=cupBadges.size;
    canvas.replaceWith(fallback);canvas=fallback
   }
  }
  if(studio)studio.update(p);
  else{
   canvas.setAttribute('aria-label',cupName(p.level));
   $('demo-stage').classList.add('flat');
   cupBadges.paint(canvas,p.level)
  }
  // Reuse the GPU context across synchronous XP updates. On leaving
  // the profile it must not retain textures or a pending frame.
  cleanupScreen=()=>queueMicrotask(()=>{if(!canvas?.isConnected)release()})
 }
 function actions(){
  return '<div id="demo-actions">'+
   '<button class="primary" id="demo-watch">'+play+(reduced()?'Рассмотреть':'Анимация')+'</button>'+
   '<button id="demo-gallery" class="ghost">'+grid+'Галерея</button></div>'
 }
 // The collection is a contact sheet, independent of the earned gallery.
 // Use the real model player without touching the visitor's XP or badges.
 function collection(){
  const max=cupLevels.max;
  const tiles=Array.from({length:max},(_,i)=>{
   const level=i+1,name=cupName(level);
   return '<button class="surface cup-tile" data-sample="'+level+'" aria-label="Уровень '+level+'. '+name+'">'+
    levelCup(level,max,false)+'<span class="cup-number">'+level+'</span><span class="cup-title">'+name+'</span>'+
    '<small>'+levelStart(level)+' XP</small></button>'
  });
  show(3,back('К демо с XP','id="demo-return"')+'<section id="demo-collection">'+
   '<h1>Стаканчики</h1><p>Выбери уровень и поверни стаканчик пальцем. Опыт в демо сохранится.</p>'+
   (reduced()?'':'<button id="demo-series" class="primary">'+play+'Смотреть все '+max+' подряд</button>')+
   '<div class="cup-grid">'+tiles.join('')+'</div></section>',1);
  $('demo-return').onclick=()=>profile();
  for(const tile of $('demo-collection').querySelectorAll('[data-sample]')){
   tile.onclick=()=>cupPreview(myProgress(),Number(tile.dataset.sample),tile,'sample')
  }
  const series=$('demo-series');
  if(series)series.onclick=()=>cupPreview(myProgress(),1,series,'sample-series')
 }
 function fillControl(dialog,player){
  const row=dialog.querySelector('.cup-goal');
  row.classList.add('sample-fill');
  row.setAttribute('role','group');row.setAttribute('aria-label','Наполнение стаканчика');
  const values=['Пустой','Половина','Полный'];
  const select=i=>{
   Array.from(row.children).forEach((el,k)=>el.setAttribute('aria-pressed',String(i===k)));
   player.preview(i/2)
  };
  values.forEach((text,i)=>{
   const button=document.createElement('button');
   button.textContent=text;button.onclick=()=>select(i);row.append(button)
  });
  select(0)
 }
 function markup(p){
  const remaining=max-p.xp,full=p.next===null;
  const amount=full?0:p.next-p.xp;
  const next=full?'':'<button id="demo-next" class="ghost">'+up+'До уровня '+(p.level+1)+'<b>+'+amount+' XP</b></button>';
  const manual=full?'':'<form id="demo-grant"><label><input id="demo-amount" type="number" inputmode="numeric" required min="1" step="1" max="'+remaining+'" value="'+Math.min(10,remaining)+'" aria-label="Сколько XP добавить"><span>XP</span></label>'+
   '<button class="primary" type="submit">'+plus+'Добавить XP</button></form>';
  const all=full?(reduced()?'<small>Чтобы посмотреть анимации, отключи уменьшение движения на устройстве.</small>':'<button class="primary" id="demo-all">'+play+'Смотреть все '+cupLevels.max+'</button>'):
   '<button id="demo-max">Открыть все '+cupLevels.max+'<b>+'+remaining+' XP</b></button>';
  return '<section id="demo-cups" class="surface"><div class="demo-heading">'+xpCoin+'<h2>Опыт в демо</h2>'+
   '<button id="demo-reset">'+undo+'Сбросить</button></div>'+manual+next+all+
   '<button id="demo-browse" class="ghost">'+grid+'Все стаканчики без XP</button></section>'
 }
 function bind(from){
  const p=myProgress();
  display(p);
  $('demo-browse').onclick=collection;
  const top=()=>main.scrollTop;
  function grant(value){
   if(!Number.isSafeInteger(value)||value<1||value>max-p.xp)return;
   save(bonus+value);
   const now=myProgress();
   for(let n=p.level+1;n<=now.level;n++)if(!cupView(n))setCupView(n,'new');
   profile(now.level===p.level?top():0,from);notifyProgress(p,now)
  }
  $('demo-watch').onclick=()=>cupPreview(myProgress(),p.level,$('demo-watch'),'replay');
  $('demo-gallery').onclick=$('profile-level').onclick=()=>{
   const saved=top();$('xp-notice')?.remove();
   levelGallery(myProgress(),'Профиль',()=>profile(saved,from),1)
  };
  if($('demo-next')){
   $('demo-amount').onfocus=e=>e.target.select();
   $('demo-next').onclick=()=>grant(p.next-p.xp);
   $('demo-grant').onsubmit=e=>{e.preventDefault();grant($('demo-amount').valueAsNumber)};
   $('demo-max').onclick=()=>grant(max-p.xp)
  }
  if($('demo-all'))$('demo-all').onclick=()=>{
   $('xp-notice')?.remove();cupPreview(myProgress(),1,$('demo-all'),'series')
  };
  $('demo-reset').onclick=()=>{
   endCupReturn?.();$('xp-notice')?.remove();save(0);sessionViews.clear();
   try{for(let n=1;n<=cupLevels.max;n++)localStorage.removeItem(cupViewPrefix+n)}catch{}
   profile(0,from);toast('Опыт в демо сброшен')
  }
 }
 return {get bonus(){return bonus},stage,actions,markup,bind,collection,fillControl}
}
const css=`
#demo-layout{display:flex;flex-direction:column;max-width:460px;margin:auto}
#demo-layout .account{order:3;margin-top:14px}
#demo-layout #achievements{display:contents}
#demo-stage{
 order:-4;position:relative;isolation:isolate;overflow:hidden;
 border-radius:24px 24px 0 0;background:var(--ice);aspect-ratio:1.09
}
#demo-model{position:absolute;top:50%;left:0;transform:translateY(-50%);width:100%;height:auto;aspect-ratio:1;display:block;touch-action:pan-y;cursor:grab}
#demo-model:active{cursor:grabbing}
#demo-stage.flat #demo-model{position:static;transform:none;width:auto;height:100%;margin:auto;padding:16px;cursor:auto}
#demo-stage.flat .demo-rotate{display:none}
#demo-stage span{
 position:absolute;display:flex;align-items:center;gap:5px;pointer-events:none;
 font-size:12px;line-height:1;font-weight:650;color:white;background:#0a2141b8;
 padding:7px 10px;border-radius:20px;box-shadow:inset 0 0 0 1px #fff3
}
.demo-version{top:12px;left:12px}
.demo-rotate{right:12px;top:12px}
.demo-rotate svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.8}
#demo-layout .level-row{order:-3;background:var(--paper);padding:11px 15px}
#demo-layout .cup-badge{width:60px;margin-bottom:1px}
#demo-layout .level-info{display:grid;grid-template-columns:minmax(0,1fr) max-content;align-items:center;column-gap:5px}
#demo-layout .level-line{display:contents}
#demo-layout .level-material{font-weight:780;font-size:19px;letter-spacing:-.03em;color:var(--ink);grid-area:1/1}
#demo-layout .level-line span{font-size:15px;grid-area:1/2}
#demo-layout .level-line b{grid-area:3/1;font-size:13px;font-weight:600;letter-spacing:0;color:var(--dim)}
#demo-layout .level-info .meter{grid-area:2/1/3/3;height:7px;margin:8px 0}
#demo-layout .level-info small{grid-area:3/1/4/3;text-align:right;padding-left:77px}
#demo-layout .level-link,#demo-layout #xp-profile{background:var(--paper);border:none;min-height:44px}
#demo-layout .level-link{margin-top:14px;border-radius:20px 20px 0 0}
#demo-layout #xp-profile{border-top:1px solid var(--panel-edge);border-radius:0 0 20px 20px}
#demo-layout #demo-actions{order:-2;background:var(--paper);border-radius:0 0 24px 24px}
#demo-layout #demo-cups{order:-1}
#demo-layout #demo-actions #demo-watch{background:var(--ice);color:var(--blue);box-shadow:none}
#demo-layout #demo-grant .primary{padding:10px 4px;background:var(--action)}
#demo-layout #demo-grant{margin-top:3px;grid-template-columns:minmax(0,.82fr) minmax(0,1.3fr)}
#demo-layout #demo-grant input{width:100%}
#demo-layout #demo-cups #demo-next{padding-block:8px;margin-top:8px}
#demo-layout #demo-cups #demo-max{margin-top:4px;padding-block:6px}
@media(max-width:350px){
 #demo-layout .level-material{font-size:16px}
 #demo-layout .cup-badge{width:48px}
 #demo-layout .level-info small,#demo-layout .level-line b{font-size:11px}
 #demo-layout #demo-grant .primary{font-size:14px}
}
#demo-actions{display:grid;grid-template-columns:1fr auto;gap:8px;padding:0 14px 14px}
#demo-cups{padding:9px 14px 14px;margin-top:14px}
:is(#demo-actions,#demo-cups) button{display:flex;align-items:center;justify-content:center;gap:7px;min-height:44px;font-size:16px;line-height:1.2}
:is(#demo-actions,#demo-cups) button svg{flex:none;width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
#demo-actions #demo-watch svg,#demo-cups #demo-all svg{fill:currentColor;stroke:none}
:is(#demo-actions,#demo-cups) .primary{margin:0;padding:12px 8px;border-radius:16px;color:white;background:linear-gradient(112deg,#0879df,#045fc2);box-shadow:inset 0 1px 0 #ffffff42}
#demo-actions button{font-size:14px;padding:10px 12px;gap:5px}
#demo-cups .demo-heading{display:flex;align-items:center;gap:8px;margin-bottom:7px}
#demo-cups h2{margin:0;flex:1}
#demo-cups .demo-heading button{font-size:14px;width:auto;gap:6px}
#demo-cups .demo-heading .xp-coin{width:32px;transform:rotate(-10deg)}
#demo-cups #demo-reset{color:var(--dim);padding:5px 0 5px 4px;background:none}
#demo-cups #demo-next,#demo-cups #demo-max{justify-content:flex-start;padding:12px 14px}
#demo-cups b{font-variant-numeric:tabular-nums}
#demo-next b,#demo-max b{margin-left:auto}
#demo-cups #demo-max{color:var(--blue);background:transparent;padding-bottom:7px;font-size:15px}
#demo-browse{width:100%;margin-top:7px}
#demo-collection{max-width:760px;margin:auto}
#demo-collection h1{margin:0 0 6px}
#demo-collection p{color:var(--dim);font-size:15px;line-height:1.4;margin:0 0 16px}
#demo-series{display:flex;align-items:center;justify-content:center;gap:8px;margin:0 0 16px;min-height:48px}
#demo-series svg{width:18px;height:18px;stroke:none;fill:currentColor}
#demo-collection .cup-tile{grid-column:auto;grid-template-columns:100%;grid-template-rows:auto 1fr auto;gap:5px;padding:12px 3px}
#demo-collection .level-cup{grid-row:1;width:min(78%,103px);margin:2px auto}
#demo-collection .cup-title{align-self:center;line-height:1.12;font-size:clamp(12px,3.54vw,15px)}
#demo-collection small{align-self:center;font-size:12px;color:var(--dim)}
#demo-collection .cup-number{color:var(--blue);background:var(--ice)}
.cup-dialog .sample-fill{display:grid;grid-template-columns:1fr 1.24fr 1fr;border-radius:16px;background:var(--ice);padding:3px}
.sample-fill button{background:transparent;color:var(--dim);font-size:clamp(12px,3.55vw,15px);font-weight:650;min-height:42px;padding:3px 1px;border-radius:13px}
.sample-fill button[aria-pressed=true]{color:var(--blue);background:var(--paper);box-shadow:0 2px 6px #03173516}
#demo-grant{display:grid;grid-template-columns:1fr 1.3fr;gap:10px;margin:10px 0 0}
#demo-grant label{margin:0;min-width:0;display:flex;align-items:center;border-radius:15px;border:1px solid var(--panel-edge);padding:0 12px;color:var(--dim);font-weight:750}
#demo-grant label:focus-within{outline:2px solid var(--blue)}
#demo-grant input{border:0;margin:0;padding:10px 0;background:none;color:var(--ink);font-weight:750;outline:none;border-radius:0;font-size:17px}
#demo-grant button{padding:10px}
@media(max-width:350px){
 #demo-cups h2{font-size:16px}
 #demo-cups .demo-heading .xp-coin{width:26px}
 #demo-cups .demo-heading button{font-size:13px}
 #demo-cups .demo-heading{gap:4px}
 #demo-actions button{font-size:13px;padding:8px}
 #demo-actions button svg{display:none}
 #demo-cups #demo-next,#demo-cups #demo-max{font-size:14px}
}`;
module.exports=function buildCupDemo(html){
 function inject(match,value){
  if(!html.includes(match))throw Error('Missing cup demo hook '+match);
  html=html.replace(match,()=>value)
 }
 inject('</head>','<link rel="icon" href="data:,"><style>'+css+'</style></head>');
 html=html.replaceAll('offline-demo','offline-cups-v55');
 inject("localStorage.removeItem('udtl-library-v1:offline-cups-v55');","localStorage.removeItem('udtl-library-v1:offline-cups-v55');localStorage.removeItem('udtl-demo-cups-xp-v1');");
 inject("лайм.','self'","лайм.'");inject("'COLD','','self'","'COLD'");
 inject('function playerProgress(rows,self=false){','const demoCups=('+cupDemo.toString()+')();\nfunction playerProgress(rows,self=false){');
 inject('const xp=earned+bonus;','const xp=earned+bonus+(self?demoCups.bonus:0);');
 inject("const ledger=ledgerKeys.map","const ledger=(demoCups.bonus?'<div class=\"xp-sum\"><span class=\"grow\">Опыт в демо</span><b>'+demoCups.bonus+' XP</b></div>':'')+ledgerKeys.map");
 // Keep the profile's own level row and its 3D button in place.
 inject(`id="achievements" class="surface level-card">'+row+`,`id="achievements" class="surface level-card">'+demoCups.stage()+row+demoCups.actions()+`);
 inject("identityCard(nick(),state.avatar,progress,true,'',null,shortcuts(lists),drink)",
  `'<div id="demo-layout">'+identityCard(nick(),state.avatar,progress,true,'',null,'',drink)+demoCups.markup(progress)+'</div>'+shortcuts(lists)`);
 inject("$('profile-level').onclick=$('achievements')","demoCups.bind(from);\n $('achievements')");
 inject('openLink();\ninstallAndroidBack();',
  "if(new URLSearchParams(location.search).get('collection')==='1')demoCups.collection();\nelse profile();\ninstallAndroidBack();");
 // Only the offline --cups bundle recognises the two sample modes.
 inject('const limit=Math.min(p.level,myProgress().level,cupLevels.max);',
  "const sample=mode==='sample'||mode==='sample-series';\n const limit=sample?cupLevels.max:Math.min(p.level,myProgress().level,cupLevels.max);");
 inject("if(!reverse&&cupView(ended)!=='seen')","if(!sample&&!reverse&&cupView(ended)!=='seen')");
 inject("dialog.querySelector('.cup-goal').innerHTML=",
  "if(!sample)dialog.querySelector('.cup-goal').innerHTML=");
 inject('onEnd:advance,progress:p});syncSound();',
  'onEnd:advance,progress:sample?null:p});syncSound();\n  if(sample)demoCups.fillControl(dialog,studio);');
 inject("if(mode==='series'&&auto&&!motion.matches)","if((mode==='series'||mode==='sample-series')&&auto&&!motion.matches)");
 inject("else render(false,mode==='replay'||cupView(level)!=='seen',opening)",
  "else render(false,sample||mode==='replay'||cupView(level)!=='seen',opening)");
 return html
};
