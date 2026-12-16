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
 function actions(){
  return '<div id="demo-actions">'+
   '<button class="primary" id="demo-watch">'+play+(reduced()?'Рассмотреть в 3D':'Смотреть анимацию')+'</button>'+
   '<button id="demo-gallery" class="ghost">'+grid+'Галерея</button></div>'
 }
 function markup(p){
  const remaining=max-p.xp,full=p.next===null;
  const amount=full?0:p.next-p.xp;
  const next=full?'':'<button id="demo-next" class="ghost">'+up+'До уровня '+(p.level+1)+'<b>+'+amount+' XP</b></button>';
  const manual=full?'':'<form id="demo-grant"><label><input id="demo-amount" type="number" inputmode="numeric" required min="1" step="1" max="'+remaining+'" value="'+Math.min(10,remaining)+'" aria-label="Сколько XP добавить"><span>XP</span></label>'+
   '<button class="ghost" type="submit">'+plus+'Добавить</button></form>';
  const all=full?(reduced()?'<small>Чтобы посмотреть анимации, отключи уменьшение движения на устройстве.</small>':'<button class="primary" id="demo-all">'+play+'Смотреть все '+cupLevels.max+'</button>'):
   '<button id="demo-max">Открыть все '+cupLevels.max+'<b>+'+remaining+' XP</b></button>';
  return '<section id="demo-cups" class="surface"><div class="demo-heading">'+xpCoin+'<h2>Опыт в демо</h2>'+
   '<button id="demo-reset">'+undo+'Сбросить</button></div>'+next+manual+all+'</section>'
 }
 function bind(from){
  const p=myProgress();
  const top=()=>main.scrollTop;
  const refresh=()=>profile(top(),from);
  function grant(value){
   if(!Number.isSafeInteger(value)||value<1||value>max-p.xp)return;
   save(bonus+value);
   const now=myProgress();
   for(let n=p.level+1;n<=now.level;n++)if(!cupView(n))setCupView(n,'new');
   refresh();notifyProgress(p,now)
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
 return {get bonus(){return bonus},actions,markup,bind}
}
const css=`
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
 inject('function playerProgress(rows){','const demoCups=('+cupDemo.toString()+')();\nfunction playerProgress(rows,bonus=demoCups.bonus){');
 inject('const {totals:xpTotals,tasks,xp}=udtlXP.calculate(eligible,xpClock(),canonical,rows);',
  'const {totals:xpTotals,tasks,xp:earned}=udtlXP.calculate(eligible,xpClock(),canonical,rows);const xp=earned+bonus;');
 html=html.replaceAll('playerProgress(ratings)','playerProgress(ratings,0)');
 inject("const ledger=ledgerKeys.map","const ledger=(demoCups.bonus?'<div class=\"xp-sum\"><span class=\"grow\">Опыт в демо</span><b>'+demoCups.bonus+' XP</b></div>':'')+ledgerKeys.map");
 // Keep the profile's own level row and its 3D button in place.
 inject(`id="achievements" class="surface level-card">'+row+`,`id="achievements" class="surface level-card">'+row+demoCups.actions()+`);
 inject('identityCard(nick(),state.avatar,progress,true)+shortcuts(lists)',
  'identityCard(nick(),state.avatar,progress,true)+demoCups.markup(progress)+shortcuts(lists)');
 inject("$('profile-level').onclick=$('achievements')","demoCups.bind(from);\n $('achievements')");
 inject('else rank();\nrefreshDirectory(true);','else profile();\nrefreshDirectory(true);');
 return html
};
