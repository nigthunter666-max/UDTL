// Shared with profile-style so a collection has the same boundaries when pinned.
import {collections,fold,names,gradeFor,complete,attach,flavourKey} from '../supabase/functions/profile-style/collections.mjs?v=1.3.0';
import {labelInfo} from '../scanner/labels130.mjs?v=1.3.0';
export {collections};

function passportCard(name,x,axes){
 const c=document.createElement('canvas');c.width=1080;c.height=1350;
 const g=c.getContext('2d');
 function text(str,x,y,size,color='#fff',align='left',max=936){
  g.font='750 '+size+'px system-ui, sans-serif';g.textAlign=align;g.fillStyle=color;g.fillText(str,x,y,max)
 }
 const bg=g.createLinearGradient(0,0,1000,1300);
 bg.addColorStop(0,'#06376f');bg.addColorStop(.54,'#103477');bg.addColorStop(1,'#042449');
 g.fillStyle=bg;g.fillRect(0,0,1080,1350);
 for(let i=0;i<32;i++){
  g.beginPath();g.moveTo(-50,800+i*7);g.bezierCurveTo(420,1090-i*12,820,70+i*21,1150,400-i*6);
  g.lineWidth=2;g.strokeStyle='#69ebff35';g.stroke()
 }
 text('UDTL',64,99,53);text('Паспорт вкуса',1016,97,37,'#a4e7ff','right');
 text(name,64,201,43,'#a4e7ff');text(x.title,60,294,71);
 const points=[[0,-1],[1,0],[0,1],[-1,0]];
 g.save();g.translate(540,656);
 for(const [a,b] of points){
  g.beginPath();g.moveTo(0,0);g.lineTo(a*230,b*230);g.strokeStyle='#ccefff7e';g.lineWidth=2;g.stroke()
 }
 for(let i=1;i<=6;i++){
  g.beginPath();g.arc(0,0,44*i,0,2*Math.PI);
  if(i===6){g.setLineDash([2,10]);g.lineWidth=14}
  g.stroke()
 }
 g.setLineDash([]);g.lineWidth=6;
 if(x.values.length){
  const vertices=points.map(([a,b],i)=>[a*2.2*x.values[i],b*2.2*x.values[i]]);
  g.beginPath();vertices.forEach(([a,b])=>g.lineTo(a,b));g.closePath();g.fillStyle='#37fbd457';g.fill();g.strokeStyle='#62ffe2';g.stroke();
  for(const [a,b] of vertices){g.beginPath();g.arc(a,b,13,0,2*Math.PI);g.fillStyle='#fff';g.fill()}
 }
 points.forEach(([a,b],i)=>{
  const y=b*(b>0?316:299);
  text(axes[i][1],a*403,y-9,28,'#b7dffc','center',236);text(x.values.length?x.values[i]+'%':'—',a*403,y+44,46,'white','center')
 });
 g.restore();
 text('Любимая категория',64,1131,32,'#a4e7ff');text(x.cats[0]?.[0]||'Пока нет',64,1196,47,'#fff','left',640);
 text('Оценок',1016,1131,32,'#a4e7ff','right');text(x.rows.length,1016,1196,47,'#fff','right');
 text('Любимый напиток',64,1291,31,'#a4e7ff');text(x.favorite?.d.name||'Пока нет',1016,1291,38,'#fff','right',595);
 return c
}

export function start(api){
 const {root,main,route,source,tab,returnTo,title,back,all,me,esc,glyph,img,badge,chevron,marks100,nick,toast,
  progressBar,lines100,compass100,myRatings100,flavours100,tasteAxes,compareTastes,gradePoints,
  canonical,drinkById,detail,loadImages,selection,tasteModel,layout100,pref100,block100,confirmPulse,activeMotion,
  render,rpc100,awardImage,inspectAward,mint,weeklyAward,profile,insights,addPage,exportCard,categoryStill}=api;
 const x=flavours100(myRatings100());
 const groups=collections(all,me);
 const list=all.flatMap(c=>c.items).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
 const keys=new Map(list.map((d,i)=>[d,i]));
 const picker=d=>d.ratings.find(r=>r.image?.length===36)?.image;
 const full=()=>root.isConnected;
 const backText=label=>back.textContent='‹ '+label;
 const home=()=>render(route,returnTo,source,tab);
 const nav=(id,text)=>'<button class="row100" data-next="'+id+'">'+glyph(marks100[id])+'<span>'+text+'</span>'+chevron+'</button>';
 const act=(id,label,style='ghost')=>'<button class="'+style+'" data-do="'+id+'">'+label+'</button>';
 const pack=d=>img(d.cover,'thumb');
 const drink=(d,sub='',extra='')=>'<button class="row100 product100" data-product="'+keys.get(d)+'">'+pack(d)+
  '<span>'+esc(d.name)+'<small>'+esc(sub||d.cat)+'</small></span>'+extra+chevron+'</button>';
 const say=t=>'<p class="note100">'+t+'</p>';
 function display(html,move=true,deferIcons=false){
  if(!full())return;
  root.innerHTML=html;if(!deferIcons)mint(root);loadImages();
  if(move)main.scrollTop=0
 }
 const move=()=>{if(activeMotion())root.firstElementChild?.animate([{opacity:.3,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:192,easing:'cubic-bezier(.15,.75,.22,1)'})};
 let data,reading=0,busy=false,pair='',group=null,step=0,axis=0,choice='',order=layout100();
 const friend=()=>data?.people.find(p=>p.pair===pair);
 const serial=n=>String(n).padStart(5,'0');
 const first=api.founder102;
 const prize=g=>api.club.prize(g);
 const medalRow=(a,copy,extra,op)=>'<button class="row100 medal100" data-do="'+op+'" aria-haspopup="dialog">'+awardImage(a)+
  '<span>'+copy+'<small>'+extra+'</small></span>'+chevron+'</button>';
 function founderView(){
  const n=data?.serial;
  if(!n)return say('Эта медаль доступна участникам, зарегистрированным до выхода UDTL 1.0.');
  return medalRow(first(n),'Основатель UDTL','№ '+serial(n)+' · Рассмотреть в 3D','founder')
 }
 function passport(){
  const {values,title:label,cats,favorite,rows,filled}=x;
  const axisText=()=>tasteAxes[axis][2]+' — '+tasteAxes[axis][3].toLocaleLowerCase('ru')+'. В среднем '+(values[axis]/20).toLocaleString('ru',{maximumFractionDigits:2})+' из 5.';
  display('<article class="license100">'+lines100()+'<div class="top100"><strong>UDTL</strong><span>'+esc(nick())+'</span></div>'+
   '<h2>'+label+'</h2><div class="map100">'+compass100(values)+
   (values.length?tasteAxes.map(([,name],i)=>'<button data-axis100="'+i+'" aria-pressed="'+(i===axis)+'">'+name+'<b>'+values[i]+'%</b></button>').join(''):'')+
   '</div>'+(values.length?'<p role="status" id="explain100">'+axisText()+'</p>':'<p>Поставь S или A и оцени четыре характеристики напитка. Они появятся на диаграмме.</p>')+
   '<div class="foot100">Оценок · '+rows.length+'<span>Анкеты S и A · '+filled.length+'</span></div></article>'+
   (values.length?act('share','Поделиться паспортом','primary'):act('add','Оценить напиток','primary'))+
   '<section class="surface slab100"><h2>Твой выбор</h2>'+
   (favorite?drink(favorite.d,'Любимый напиток',badge(favorite.r.grade))+
    cats.slice(0,3).map(([name,n])=>'<div class="row100 cat100"><span>'+esc(name)+'</span>'+progressBar(n,x.best.length)+'<b>'+n+'</b></div>').join(''):
    say('Любимые категории появятся после первой оценки S или A.'))+
   '<details><summary>Как считается паспорт</summary>'+say('По каждому признаку берём среднее из полных анкет с тирами S и A. Пять баллов — 100%. Если признаки отличаются меньше чем на 18 процентных пунктов, титул — «Мастер баланса». Иначе титул зависит от самого выраженного признака. В категориях считаем оценки S и A, а при равном тире выбираем последний оценённый напиток.')+'</details></section>'+
   '<section class="surface slab100" id="early100"><p role="status">Проверяем награды…</p></section>'+
   '<section class="surface slab100">'+nav('collections','Коллекции')+nav('together','Вкусы друзей')+act('insights','Статистика по месяцам')+'</section>');
  const clear=()=>{
   for(const node of root.querySelectorAll('[data-dot100]'))node.setAttribute('r',Number(node.dataset.dot100)===axis?'8':'5')
  };
  root.querySelectorAll('[data-axis100]').forEach((el,i)=>el.onclick=()=>{
   axis=i;for(const b of root.querySelectorAll('[data-axis100]'))b.setAttribute('aria-pressed',el===b);
   root.querySelector('#explain100').textContent=axisText();clear()
  });
  clear();
  if(activeMotion())root.querySelector('.plot100')?.animate([{transform:'scale(.64)',opacity:.15},{transform:'scale(1)',opacity:1}],{duration:280,easing:'cubic-bezier(.16,.76,.22,1)'});
  read('brief')
 }
 function guide(){
  const pages=[
   ['Соки','Начни с напитка','Отсканируй штрихкод или найди напиток по названию. Для поиска камера не нужна.'],
   ['Газированные напитки','От F до S','Выбери тир от F до S. Для любимых напитков заполни четыре характеристики, чтобы увидеть паспорт вкуса.'],
   ['Энергетики','Попробуйте вместе','Добавь друга по ID. Вы сможете сравнивать коллекции, советовать напитки и вести общий список.']
  ];
  const [cat,h,p]=pages[step];
  display('<section class="surface slab100 tour100">'+categoryStill(cat)+'<small>Шаг '+(step+1)+' из 3</small><h2>'+h+'</h2>'+say(p)+
   progressBar(step+1,3)+act(step===2?'scan':'more',step===2?'К сканеру':'Дальше','primary')+
   (step?act('less','Назад'):'')+act('skip',step===2?'Готово':'Пропустить','plain100')+'</section>');
  back.onclick=()=>finish(false);move()
 }
 function finish(scan){
  try{localStorage.setItem(pref100('guide'),'1')}catch{}
  if(scan)addPage();else returnTo()
 }
 function layout(){
  display('<section class="surface slab100"><h2>Порядок блоков</h2>'+say('Расположи блоки на главной так, как удобно тебе. Порядок сохранится на этом устройстве.')+
   order.map((k,i)=>'<div class="row100 sort100"><span>'+block100[k]+'</span>'+[-1,1].map(n=>
    '<button data-shift="'+n+'" data-id="'+k+'" aria-label="'+block100[k]+(n<0?' выше':' ниже')+'" '+(order[i+n]?'':'disabled')+'>'+
    glyph(n<0?'M5 15l7-7 7 7':'M5 9l7 7 7-7')+'</button>').join('')+'</div>').join('')+
   act('save','Сохранить','primary')+act('reset','По умолчанию','plain100')+'</section><section class="surface slab100">'+nav('guide','Знакомство с UDTL')+'</section>',false)
 }
 function peersSelect(allowSolo=false){
  return '<label class="picker100">'+(allowSolo?'Сравнить с другом':'Выбери друга')+'<select id="peer100">'+
   (allowSolo?'<option value="">'+(group?'Только я':'Только мои оценки')+'</option>':'')+data.people.map(p=>'<option value="'+esc(p.pair)+'" '+(pair===p.pair?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>'
 }
 const initialBrand=route==='collections'?new URLSearchParams(location.search).get('brand'):null;
 let query=api.resume?.query??initialBrand?.slice(0,70)??'',listY=api.resume?.listY||0;
 // Render only the medals near the viewport. The SVG stays visible until minting.
 const nearby=route==='collections'&&'IntersectionObserver' in window?new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries)if(isIntersecting&&target.isConnected){
   nearby.unobserve(target);mint(target)
  }
 },{root:main,rootMargin:'330px'}):null;
 let view=0,term='',limit=24,packList=[],requests=0;
 const bookmark=glyph('M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z');
 function lineSummary(g){
  if(g.energy&&g.rows.length<2)return api.club.available(g)?'Медаль сохранена':
   g.rows.length?'В РФ подтверждён один вкус':'Пока нет вкусов для зачёта';
  return g.done+' из '+g.rows.length+(complete(g)?' · Собрано':api.club.available(g)?' · Награда сохранена':g.energy?' · РФ':'')
 }
 // Keep the enamel and the silhouette of each medal, even before canvas minting.
 function banner(g){
  const art=api.art.get(g.label),{base,halo,accent}=art;
  const motif={
   Burn:'<path fill="currentColor" d="M92 172C37 102 126 86 110 15Q151 46 141 98C183 34 202 72 187 -25Q246 6 214 86Q249 59 246 36Q282 130 207 171L160 179Q205 122 182 88Q179 126 138 153Q139 101 120 94Q127 138 92 172Z"/>',
   'Monster Energy':'<path fill="currentColor" d="M85 169L154 40L153 31L202 -19L168 60L164 58Z M130 173L202 44L199 43L246 -15L212 71L211 62Z M175 171L249 36L247 33L292 -14L253 75L252 67Z"/>',
   'Adrenaline Rush':Array.from({length:10},(_,i)=>'<path d="M-5 '+(92+i*8)+' Q84 '+(17+i*3)+' 167 '+(67+i*5)+' T355 '+(-45+i*11)+'" stroke="currentColor" stroke-width="'+(i%3?1:3)+'" fill="none"/>').join('')
  }[g.label]||'<g transform="translate(206 79) scale(1.46)">'+art.layers.map(l=>'<path d="'+l.d+'" fill="currentColor"/>').join('')+'</g>';
  const total=g.rows.length,ready=total>=2;
  const visual='<svg aria-hidden="true" viewBox="0 0 300 150" preserveAspectRatio="xMaxYMid slice"><g>'+motif+'</g></svg>';
  return '<button data-do="award" aria-haspopup="dialog" class="banner130 medal100" style="--base130:'+base+';--halo130:'+halo+';--metal130:'+accent+'">'+
   visual+'<span><b>'+(ready?g.done+' из '+total:api.club.available(g)?'Медаль сохранена':'Вне зачёта')+'</b>'+
   '<small>'+(ready?(complete(g)?'Коллекция собрана':g.energy?'Вкусы линейки РФ':'Твоя коллекция'):total?'Подтверждён один вкус в РФ':'Нет подтверждённых вкусов в РФ')+'</small>'+
   (ready?progressBar(g.done,total):'')+'</span>'+awardImage(prize(g))+'</button>'
 }
 const rowName=row=>row.name||row.d.name;
 const packages=row=>(row.packs?.split(' ')||[]).map(value=>{
  const [code,ml]=value.split(':');
  return {name:row.name,cat:'Энергетики',code,ml:Number(ml)||null,...labelInfo(code)}
 });
 // A flavour can span several labels and GTINs. Use the same account library as the drink card.
 function wishRefs(row){
  const ids=(row.matches||[row.d]).filter(Boolean).map(d=>api.wishKey(d.cat,d.name));
  if(row.name)ids.push(api.wishKey('Энергетики',row.name));
  return [...new Set(ids)]
 }
 function flavour(row,saved){
  const {d,mine}=row,peer=friend(),grade=gradeFor(row,peer);
  const own=mine?'Ты · '+mine.grade:'Не пробовал';
  const sub=own+(peer?'　'+peer.name+' · '+(grade?.grade||'—'):'');
  const idx=packList.push(row)-1,name=esc(rowName(row)),packs=packages(row);
  const edition=api.edition(packs.find(r=>r.status)?.status);
  const front=packs.find(r=>r.front),on=wishRefs(row).some(k=>saved.has(k));
  const wish='<button class="wish130" data-wish="'+idx+'" aria-pressed="'+on+'" aria-label="Хочу попробовать · '+name+'">'+bookmark+'</button>';
  const barcode=glyph('M3 4v16M7 4v16M10 4v16M15 4v16M17 4v16M21 4v16');
  const thumb=api.front(front,categoryStill('Энергетики'));
  let product;
  if(row.unverified){
   product='<div class="row100 waiting121"><span>'+name+'<small>Ждём подтверждения штрихкода</small></span></div>'
  }else if(d&&view!==4){
   product='<button class="row100 product100" data-product="'+keys.get(d)+'">'+(d.cover?pack(d):thumb)+
    '<span>'+esc(d.name)+edition+'<small>'+esc(sub)+'</small></span>'+chevron+'</button>'
  }else{
   const hint=view===4?'<bdi>'+packs[0].code+'</bdi> · '+row.region:packs.length===1?'Выбрать упаковку':'Упаковок · '+packs.length;
   product='<button class="row100 product100 code121" data-pack121="'+idx+'">'+(front?thumb:barcode)+
    '<span>'+name+edition+'<small>'+hint+'</small></span>'+chevron+'</button>'
  }
  return '<div class="taste130">'+product+(view===4?'':wish)+'</div>'
 }

 async function outside(g){
  if(g.optional)return g.optional;
  const {series,pending,packaging,additional}=await import('./energy-other121.mjs?v=1.3.0');
  g.packaging=packaging;
  g.additional=(additional[g.idx]||[]).map(([name,packs])=>({name,packs}));
  const index=new Map(),rows=[];
  for(const [idx,name] of pending)if(g.idx===idx)rows.push({name,unverified:true});
  for(const [name,packs,aliases=[]] of series[g.idx]){
   const row={name,packs};
   for(const k of [flavourKey(name),...aliases])index.set(k,row);
   rows.push(row)
  }
  for(const d of g.other){
   const key=flavourKey(d.name);
   if(!index.has(key)){
    const row={name:d.name};index.set(key,row);rows.push(row)
   }
   attach(index.get(key),d,me)
  }
  return g.optional=rows
 }
 async function fillLine(){
  const target=root.querySelector('#flavours121'),g=group,request=++requests;
  if(!target||!g)return;
  const side=view===2,wanted=view===3,byCode=view===4;
  let retry='';
  if(g.energy&&view>=2&&!g.optional){
   target.innerHTML='<p class="note100" role="status">Загружаем вкусы…</p>';
   try{await outside(g)}catch{
    retry='<p class="note100" role="alert">Другие вкусы не загрузились. Проверь связь.</p>'+act('retry-list','Повторить')
   }
   if(!target.isConnected||group!==g||request!==requests)return
  }
  const q=flavourKey(term),saved=api.wishKeys(),others=g.optional||[];
  let rows=side?others:wanted||byCode?[...g.rows,...others]:g.rows;
  if(byCode)rows=[...rows,...(g.additional||[])].flatMap(row=>row.packs?.split(' ').map(packs=>{
   const [label,country]=g.packaging?.[packs.split(':')[0]]||[];
   const region=({KZ:'Казахстан',BY:'Беларусь'})[country]||(g.rows.includes(row)?'РФ':'Вне зачёта');
   return {name:label||row.name,flavour:row.name,packs,region}
  })||[]);
  const matches=rows.filter(row=>(view!==1||!row.mine)&&(!wanted||wishRefs(row).some(k=>saved.has(k)))&&
   (!q||flavourKey(rowName(row)).includes(q)||row.flavour&&flavourKey(row.flavour).includes(q)||row.packs?.includes(q)));
  const size=matches.length;
  const empty=term?'Совпадений нет.':wanted?'Добавляй вкусы закладкой рядом с названием. Они появятся здесь.':
   side?'Других вкусов пока нет.':!g.rows.length?'Пока нет подтверждённых в РФ вкусов.':'Ты уже оценил все вкусы этой коллекции.';
  packList=[];
  target.innerHTML=(size?matches.slice(0,limit).map(row=>flavour(row,saved)).join(''):retry?'':say(empty))+
   (limit<size?act('more-list','Показать ещё · '+(size-limit)):'')+retry;
  loadImages()
 }
 function toggleWant(el){
  const idx=+el.dataset.wish,row=packList[idx];
  if(!row)return;
  const saved=api.wishKeys(),ids=wishRefs(row),active=ids.filter(id=>saved.has(id));
  if(active.length)active.forEach(id=>api.wish(id,false));
  else api.wish(ids[0],true);
  el.setAttribute('aria-pressed',String(!active.length));
  if(view===3&&active.length)fillLine().then(()=>{
   const buttons=root.querySelectorAll('[data-wish]');
   (buttons[idx]||buttons[idx-1]||root.querySelector('[data-filter="3"]'))?.focus({preventScroll:true})
  })
 }

 function openLine(g){
  if(!g)return;
  group=g;view=g.rows.length?0:2;term='';limit=24;catalogue();
  if(activeMotion())root.querySelector('.banner130>svg>g')?.animate(
   [{transform:'translateX(10px)',opacity:.5},{transform:'translateX(0)',opacity:1}],
   {duration:255,easing:'cubic-bezier(.2,.8,.2,1)'})
 }

 function filterBrands(){
  const term=fold(query).replaceAll(' ','');
  let count=0;
  for(const row of root.querySelectorAll('[data-line]')){
   row.hidden=!names[row.dataset.line].some(s=>s.replaceAll(' ','').includes(term));
   if(!row.hidden)count++
  }
  root.querySelector('#line-count').textContent=count?'Линейки · '+count:'Ничего не найдено';
  root.querySelector('#line-empty').hidden=!!count
 }
 root.oninput=e=>{
  if(e.target.id==='taste121'){term=e.target.value;limit=24;fillLine();return}
  if(e.target.id==='line-query'){query=e.target.value;filterBrands()}
 };
 function catalogue(reset=true){
  const peer=friend(),count=g=>g.rows.filter(row=>gradeFor(row,peer)).length;
  const button=g=>'<div class="line100" data-line="'+g.idx+'">'+
   '<button class="medal100" data-award="'+g.idx+'" aria-haspopup="dialog" aria-label="Медаль '+esc(g.label)+' в 3D">'+awardImage(prize(g))+'</button>'+
   '<button class="row100 brand100" data-group="'+g.idx+'">'+
   '<span><b>'+esc(g.label)+'</b><small>'+lineSummary(g)+'</small>'+(g.rows.length>1?progressBar(g.done,g.rows.length):'')+
   (peer&&g.rows.length>1?'<small>'+esc(peer.name)+' · '+count(g)+' из '+g.rows.length+'</small>'+progressBar(count(g),g.rows.length):'')+'</span>'+
   chevron+'</button></div>';
  const top=data?.people.length?peersSelect(true):!data?'<div role="status" id="reading100">Загружаем друзей…</div>':'';
  title.textContent=group?group.label:'Коллекции';
  backText(group?'Коллекции':source);
  back.onclick=group?()=>{
   const idx=group.idx;group=null;view=0;limit=24;term='';catalogue();main.scrollTop=listY;
   root.querySelector('[data-group="'+idx+'"]')?.focus({preventScroll:true})
  }:returnTo;
  nearby?.disconnect();
  if(!group){
   const caret=document.activeElement?.id==='line-query'?document.activeElement.selectionStart:null;
   display(api.club.overview(groups,peer)+top+(groups.length?'<label class="picker-search">'+glyph('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6')+
    '<input type="search" id="line-query" maxlength="70" enterkeyhint="search" placeholder="Найти бренд" aria-label="Найти бренд"></label>'+
    '<section class="surface slab100"><h2 id="line-count" role="status"></h2>'+
    '<div id="line-empty" hidden>'+say('Попробуй другое название бренда.')+act('clear','Показать все')+'</div>'+
    groups.map(button).join('')+'</section>'+
    say('У энергетиков в зачёт идут только подтверждённые в РФ вкусы. Остальные можно посмотреть отдельно.'):
    '<section class="surface slab100"><h2>Собери свою первую коллекцию</h2>'+say('Здесь появятся бренды с двумя и более вкусами в рейтинге.')+act('add','Оценить напиток','primary')+'</section>'),reset,!!nearby);
   const input=root.querySelector('#line-query');
   if(input){
    input.value=query;filterBrands();mint(root.querySelector('.vault110'));
    if(caret!==null){input.focus({preventScroll:true});input.setSelectionRange(caret,caret)}
    if(nearby){
     let warm=4;
     for(const el of root.querySelectorAll('[data-award]')){
      if(!el.parentNode.hidden&&warm>0){mint(el);warm--}else nearby.observe(el)
     }
    }
   }
   return
  }
  const g=group,ready=g.rows.length>=2;
  const options=g.energy?['Для медали','Осталось','Другие']:['Все','Не пробовал'];
  const description=view===3?'Закладки этой линейки. Для зачёта нужна оценка.':view===4?'Все страны. Разные упаковки одного вкуса не дают дополнительных баллов.':
   view===2?'Зарубежные выпуски и вкусы без подтверждения для РФ. Для медали они не нужны.':
   !ready?'Для медали нужны минимум два подтверждённых в РФ вкуса.':
   'Оцени все вкусы линейки РФ. Разные объёмы одного вкуса считаются один раз.';
  const filter=(i,label)=>'<button data-filter="'+i+'" aria-pressed="'+(view===i)+'">'+label+'</button>';
  display('<section class="surface slab100 head130">'+banner(g)+api.club.focus(g,peer)+
   (peer&&ready?say(esc(peer.name)+' · '+count(g)+' из '+g.rows.length)+progressBar(count(g),g.rows.length):'')+
   (top?'<div class="peer130">'+top+'</div>':'')+'</section>'+
   '<div class="scope flavours121" role="group" aria-label="Вкусы">'+options.map((s,i)=>filter(i,s)).join('')+'</div>'+
   '<div class="tools130">'+filter(3,bookmark+'<span>Хочу попробовать</span>')+
   (g.energy?'<button data-do="suggest" aria-haspopup="dialog">'+glyph('M5 12h14M12 5v14')+'<span>Предложить вкус</span></button>':'')+'</div>'+
   (g.energy||view===3?say(description):'')+
   (g.energy||g.rows.length>18?'<label class="picker-search">'+glyph('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6')+
    '<input id="taste121" type="search" maxlength="70" enterkeyhint="search" aria-label="Вкус или штрихкод" placeholder="Вкус или штрихкод" value="'+esc(term)+'"></label>':'')+
   (g.energy?'<div class="packs130">'+filter(4,view===4?'Вернуться к вкусам':'Все упаковки по штрихкодам')+'</div>':'')+
   '<section id="flavours121" class="surface slab100" aria-label="Список вкусов"></section>'+
   (g.energy?say('Данные · UDTL, Barcode-list и <a href="https://world.openfoodfacts.org/" target="_blank" rel="noopener noreferrer">Open Food Facts</a> · ODbL. Фото Open Food Facts · <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 3.0</a>.'):''),
   reset);
  fillLine()
 }

 function indexPeers(){
  const photoToPeer=new Map(),seen=new Set();
  for(const p of data.people){
   p.grades=new Map();
   for(const id of new Set(p.images))photoToPeer.set(id,photoToPeer.has(id)?null:p)
  }
  for(const r of api.state.entries20){
   if(seen.has(r.image))photoToPeer.delete(r.image);
   seen.add(r.image)
  }
  for(const d of list)for(const r of d.ratings){
   const peer=photoToPeer.get(r.image);
   if(peer&&r.author!==me)peer.grades.set(d,r)
  }
  for(const p of data.people)p.score=compareTastes([...p.grades].map(([d,r])=>({d,r,cat:d.cat})));
  data.people.sort((a,b)=>(b.score.percent??-1)-(a.score.percent??-1)||b.score.shared.length-a.score.shared.length||a.name.localeCompare(b.name,'ru'))
 }
 // Rank unrated drinks by both players' category preferences and public scores.
 function joint(peer){
  const tastes=rows=>{
   const sums=new Map();
   for(const {cat,r} of rows){
    const a=sums.get(cat)||[0,0];a[0]+=gradePoints(r.grade);a[1]++;sums.set(cat,a)
   }
   return cat=>{const [s,n]=sums.get(cat)||[0,0];return n?s/n:null}
  };
  const mine=tastes(x.rows),theirs=tastes([...peer.grades].map(([d,r])=>({cat:d.cat,r})));
  return selection(tasteModel()).filter(({d})=>!peer.grades.has(d)&&picker(d)).map(({d})=>{
   const a=mine(d.cat),b=theirs(d.cat);
   return {d,score:a===null||b===null?d.points*.35:Math.min(a,b)*.7+d.points*.3,
    hint:a>=70&&b>=70?'Обоим нравится эта категория':'Вы ещё не оценивали этот напиток'}
  }).sort((a,b)=>b.score-a.score).slice(0,3)
 }
 const lookup=item=>{
  const d=canonical(item.cat,item.name);return drinkById(all,d.cat,d.id)
 };
 function together(reset=true){
  if(!data.people.length){
   display('<section class="surface slab100"><h2>С кем сравнить вкусы?</h2>'+say('Добавь друга по ID в профиле. Сравнение откроется после подтверждения дружбы.')+act('friends','Добавить друга','primary')+'</section>');return
  }
  const who=friend();
  if(!who){
   let last=null,pos=0;
   const ranking=data.people.map((p,i)=>{
    const {shared,percent}=p.score;
    const inbox=data.items.filter(x=>x.pair===p.pair&&x.kind==='send'&&!x.mine).length;
    if(last!==percent){last=percent;pos=i+1}
    return '<button class="row100 peer100" data-person="'+esc(p.pair)+'"><b>'+(shared.length?pos:'—')+'</b>'+
     '<span>'+esc(p.name)+'<small>'+(shared.length?'Общих оценок · '+shared.length:'Пока нет общих оценок')+(inbox?' · Советов '+inbox:'')+'</small></span>'+
     '<strong>'+(percent===null?'—':percent+'%')+'</strong>'+chevron+'</button>'
   }).join('');
   display('<section class="surface slab100"><h2>Совместимость</h2>'+say('Чем ближе ваши тиры за одни и те же напитки, тем выше процент. Разница в один тир даёт 80% за напиток.')+ranking+'</section>'+
    say('Выбери друга, чтобы найти напиток для двоих, отправить совет или открыть общий список.')+
    '<section class="surface slab100">'+nav('collections','Сравнить коллекции')+act('reload','Обновить','plain100')+'</section>',reset);
   return
  }
  title.textContent=who.name;backText('Вкусы друзей');
  back.onclick=()=>{pair='';title.textContent='Вкусы друзей';backText(source);back.onclick=returnTo;together()};
  const our=data.items.filter(x=>x.pair===pair);
  const items=kind=>our.filter(x=>x.kind===kind);
  const section=kind=>items(kind).map(item=>{
   const d=lookup(item);
   const person=item.mine?'От тебя':'От друга';
   const done=d&&d.ratings.some(r=>r.author===me)&&who.grades.has(d);
   return '<div class="item100">'+(d?drink(d,kind==='want'&&done?'Оба оценили':person):'<span>'+esc(item.name)+'</span>')+
    '<button data-remove="'+item.id+'" aria-label="Убрать '+esc(item.name)+'">'+glyph('M6 6l12 12M6 18 18 6')+'</button></div>'
  }).join('');
  const allowed=list.filter(picker);
  if(!allowed.some(d=>picker(d)===choice))choice=picker(allowed[0]||{ratings:[]});
  const flagged=kind=>items(kind).some(t=>lookup(t)===allowed.find(d=>picker(d)===choice)&&(kind==='want'||t.mine));
  const buttons='<div class="actions100">'+act('send',flagged('send')?'Отправлено':'Посоветовать','primary')+act('want',flagged('want')?'Уже в списке':'В общий список')+'</div>';
  const suggestions=joint(who);
  const {percent,shared}=who.score;
  display('<section class="surface slab100"><div class="fit100"><strong>'+(percent===null?'—':percent+'%')+'</strong><span>Совместимость<small>Общих оценок · '+shared.length+'</small></span></div>'+
   (shared.length?progressBar(percent,100):say('Оцените один и тот же напиток, чтобы увидеть процент.'))+act('compare','Сравнить коллекции','plain100')+'</section>'+
   '<section class="surface slab100"><h2>Попробуйте вместе</h2>'+
   (suggestions.map(({d,hint})=>'<div class="item100">'+drink(d,hint)+'<button data-choose="'+keys.get(d)+'" aria-label="Выбрать '+esc(d.name)+'">'+glyph('M12 4v15M5 12l7 7 7-7')+'</button></div>').join('')||say('Вы уже попробовали все напитки из рейтинга.'))+
   (allowed.length?'<label class="picker100">Напиток<select id="choose100">'+allowed.map(d=>'<option value="'+esc(picker(d))+'" '+(choice===picker(d)?'selected':'')+'>'+esc(d.name+' · '+d.cat)+'</option>').join('')+'</select></label>'+buttons:'')+
   '<p role="status" id="pair-status100"></p></section>'+
   '<section class="surface slab100"><h2>Хотим попробовать</h2>'+(section('want')||say('Общий список пока пуст. Оба участника могут добавлять и убирать напитки.'))+'</section>'+
   '<section class="surface slab100"><h2>Советы друг другу</h2>'+(section('send')||say('Здесь будут ваши рекомендации друг другу.'))+act('reload','Обновить','plain100')+'</section>'+
   say('Этот список и советы видите только вы вдвоём. Они удаляются при прекращении дружбы.'),reset);
  for(const op of ['want','send']){
   const b=root.querySelector('[data-do="'+op+'"]');if(b)b.disabled=flagged(op)
  }
 }
 async function read(op='list',payload={}){
  if(busy)return;
  const n=++reading,writing=['want','send','remove'].includes(op);
  busy=true;root.setAttribute('aria-busy','true');
  const status=root.querySelector('#pair-status100');
  if(status)status.textContent=writing?'Сохраняем…':'Обновляем…';
  try{
   const [next]=await Promise.all([rpc100(op,payload),route==='collections'?api.club.sync().catch(()=>null):null]);
   if(!full()||n!==reading)return;
   if(op!=='brief'&&(!Array.isArray(next.people)||!Array.isArray(next.items)))throw Error();
   data=next;
   if(route==='passport'||route==='founder'){
    const el=root.querySelector('#early100');
    if(el){el.innerHTML=founderView();mint(el)}
    else{
     display('<section class="surface slab100">'+founderView()+'</section>');
     if(data.serial)inspectAward(first(data.serial),true)
    }
   }else{
    indexPeers();
    if(route==='collections')catalogue(false);
    else{
     if(pair&&!friend()){pair='';home();return}
     together(false);
     if(writing){confirmPulse();toast(op==='send'?'Совет отправлен':op==='want'?'В общем списке':'Убрано')}
    }
   }
  }catch(e){
   if(!full()||n!==reading)return;
   const text=({friend:'Проверь, что вы всё ещё друзья.',drink:'Обнови каталог и выбери доступный напиток.',limit:'В списке уже 100 напитков. Убери один из них.'})[e.message]||'Нет связи. Проверь интернет.';
   const field=root.querySelector('#early100,#reading100,#pair-status100')||root;
   field.innerHTML=say(text)+act('reload','Обновить')
  }finally{busy=false;root.removeAttribute('aria-busy')}
 }
 root.onchange=e=>{
  if(e.target.id==='peer100'){pair=e.target.value;catalogue(false);root.querySelector('#peer100').focus({preventScroll:true})}
  if(e.target.id==='choose100'){choice=e.target.value;together(false);root.querySelector('#choose100').focus({preventScroll:true})}
 };
 root.onclick=e=>{
  const el=e.target.closest('button');
  if(!el||el.disabled)return;
  const {do:op,product,group:idx,award,person,choose,remove,shift,id,next,filter}=el.dataset;
  if(el.hasAttribute('data-fav110'))return api.club.favorite(el,group);
  if(el.hasAttribute('data-board110'))return render('collectors',()=>render(route,returnTo,source,tab,{pair,query,y:main.scrollTop}),title.textContent,tab);
  if(el.hasAttribute('data-jump110')){
   listY=main.scrollTop;return openLine(groups.find(g=>g.idx===+el.dataset.jump110))
  }
  if(next){render(next,home,title.textContent,tab);return}
  if(el.dataset.wish!==undefined)return toggleWant(el);
  if(op==='suggest'){
   const resume={pair,idx:group.idx,view,term,limit,query,listY,y:main.scrollTop};
   return api.suggest(group.label,{type:'discovery',label:group.label,restore:()=>render(route,returnTo,source,tab,resume)})
  }
  if(el.dataset.pack121!==undefined){
   const row=packList[Number(el.dataset.pack121)];
   if(row?.packs)api.packages(row.name,packages(row));
   return
  }
  if(op==='retry-list')return fillLine();
  if(op==='more-list'){
   const n=limit;limit+=24;
   return fillLine().then(()=>root.querySelectorAll('#flavours121 .taste130')[n]?.querySelector('button')?.focus({preventScroll:true}))
  }
  if(product!==undefined){
   const d=list[+product],y=main.scrollTop;
   return detail(d.cat,d.id,{type:'discovery',label:title.textContent,restore:()=>render(route,returnTo,source,tab,{pair,idx:group?.idx,view,term,limit,query,listY,y})})
  }
  if(shift){
   const i=order.indexOf(id),j=i+Number(shift);
   if(!order[j])return;
   [order[i],order[j]]=[order[j],order[i]];layout();confirmPulse();
   const options=[...root.querySelectorAll('[data-id="'+id+'"]')];
   (options.find(b=>b.dataset.shift===shift&&!b.disabled)||options.find(b=>!b.disabled))?.focus();
   return
  }
  if(award!==undefined){const a=prize(groups.find(g=>g.idx===+award));return inspectAward(a,a.earned)}
  if(idx!==undefined){listY=main.scrollTop;return openLine(groups.find(g=>g.idx===+idx))}
  if(filter!==undefined){
   const again=view===4&&filter==='4';
   view=again?(group.rows.length?0:2):Number(filter);
   if(filter!=='4')term='';
   limit=24;catalogue(false);
   root.querySelector('[data-filter="'+filter+'"]').focus({preventScroll:true});return
  }
  if(person){pair=person;choice='';together();move();return}
  if(choose!==undefined){
   choice=picker(list[+choose]);together(false);
   root.querySelector('#choose100').focus();root.querySelector('.actions100').scrollIntoView({block:'center'});return
  }
  if(remove)return read('remove',{pair,id:remove});
  switch(op){
   case 'friends':profile();document.getElementById('friends-area')?.scrollIntoView();return;
   case 'founder':return inspectAward(first(data.serial),true);
   case 'award':return inspectAward(prize(group),api.club.available(group));
   case 'share':exportCard(()=>passportCard(nick(),x,tasteAxes));return;
   case 'add':return addPage();
   case 'insights':return insights(tab,home);
   case 'more':step++;guide();return;
   case 'less':step--;guide();return;
   case 'skip':case 'scan':finish(op==='scan');return;
   case 'reset':order=Object.keys(block100);layout();return;
   case 'save':
    try{localStorage.setItem(pref100('blocks'),JSON.stringify(order))}
    catch{toast('Не удалось сохранить порядок на этом устройстве');return}
    confirmPulse();returnTo();return;
   case 'clear':{
    const input=root.querySelector('#line-query');
    input.value=query='';filterBrands();input.focus();return
   }
   case 'reload':return read(['passport','founder'].includes(route)?'brief':'list');
   case 'compare':return render('collections',()=>render(route,returnTo,source,tab,{pair}),friend().name,tab,{pair});
   case 'send':case 'want':return read(op,{pair,photo:choice})
  }
 };
 if(api.resume){pair=api.resume.pair||'';group=groups.find(g=>g.idx===api.resume.idx);view=api.resume.view??(group&&!group.rows.length?2:0);limit=api.resume.limit||24;term=api.resume.term||''}
 switch(route){
  case 'passport':passport();break;
  case 'layout':layout();break;
  case 'guide':guide();break;
  case 'founder':read('brief');break;
  case 'collections':catalogue();read().then(()=>{if(full()&&api.resume?.y)main.scrollTop=api.resume.y});break;
  case 'together':read().then(()=>{if(full()&&api.resume?.y)main.scrollTop=api.resume.y});break
 }
 return ()=>nearby?.disconnect()
}
