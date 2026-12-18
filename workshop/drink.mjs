// Drink details are loaded only on demand. No account data leaves the app.
const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:1});
const tiers='SABCDF';
const color=['#ff929c','#ffba89','#ffe18e','#97e3b2','#98d5f4','#cdb3ff'];
const percent=(n,count)=>count?fmt(n*100/count)+'%':'—';
const date=t=>new Date(t).toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Moscow'});
const words=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?b:c;
const votes=n=>n+' '+words(n,'оценка','оценки','оценок');

// Reconstruct the running mean of *current* votes only. A timestamp shared by
// several votes is a single observation. Never assign a date to an old vote.
export function trend(rows,time,points){
 const valid=rows.map(r=>({at:time(r),score:points(r.grade)}))
  .filter(x=>Number.isFinite(x.at)&&x.at>=946684800000&&x.at<=Date.now()+86400000)
  .sort((a,b)=>a.at-b.at);
 const result=[];
 let sum=0;
 for(let i=0;i<valid.length;i++){
  const {at,score}=valid[i];
  sum+=score;
  if(at!==valid[i+1]?.at)result.push({at,value:sum/(i+1),count:i+1})
 }
 return result
}
const topics=[
 ['Сладость',/слад|притор|сахар/],['Кислинка',/кисл/],['Горечь',/гореч|горчин|горьк/],
 ['Газ',/газиров|газов|газик|пузыр|шипуч/],['Аромат',/аромат|запах|пахн/],
 ['Послевкусие',/послевкус/],['Освежающий эффект',/освеж/],['Цитрусы',/цитрус|лимон|апельсин|лайм|грейпфрут/],
 ['Ягоды',/ягод|вишн|черешн|малин|земляник|клубник|смородин/],['Тропические фрукты',/манго|маракуй|ананас|тропич/],
 ['Кофе',/кофе|эспрессо/],['Мята',/мятн|мята|мяты|ментол/]
];
export function digest(rows){
 const reviews=rows.filter(r=>r.body?.trim());
 const texts=reviews.map(r=>r.body.toLowerCase().replace(/^по сравнению с «[^»]+»\s*/u,''));
 const mentions=topics.map(([name,pattern])=>({name,n:texts.filter(t=>pattern.test(t)).length}))
  .filter(t=>t.n).sort((a,b)=>b.n-a.n).slice(0,3);
 return {total:reviews.length,high:reviews.filter(r=>'SA'.includes(r.grade)).length,mentions}
}
function overview(d){
 const {total,high,mentions}=digest(d.ratings);
 if(!total)return '<p>Пока нет текстовых отзывов.</p>';
 return '<p>Отзывы с оценкой S или A · '+high+' из '+total+'</p>'+
  (mentions.length?'<div class="topics120">'+mentions.map(({name,n})=>'<span>'+name+' · '+n+'</span>').join('')+
  '</div><small>Сколько отзывов упоминают каждую тему.</small>':'')
}
function graph(list,total,observed){
 const n=list.length;
 const note=observed?'Изменения среднего балла при открытии карточки на этом устройстве. До 32 записей.':
  'Среднее по датам действующих оценок, от 0 до 100. Прошлые версии оценок не учитываются.'+
   (list.at(-1)?.count===total?'':' Записи без достоверной даты пропущены.');
 if(n<2)return '<p>'+(n?'Первая оценка с датой · '+date(list[0].at)+'. ':'')+'График появится, когда будут оценки за разное время.</p>';
 const start=list[0].at,span=list[n-1].at-start;
 const xy=p=>[+(8+280*(p.at-start)/span).toFixed(2),+(94-.84*p.value).toFixed(2)];
 const points=list.map(p=>xy(p).join(',')).join(' ');
 return '<div class="curve120"><output for="point120" id="reading120"></output>'+
  '<svg viewBox="0 0 296 104" aria-hidden="true"><defs><linearGradient id="tint120" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".29"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/></linearGradient></defs>'+
  '<path d="M8 10H288M8 52H288M8 94H288" stroke="currentColor" opacity=".22" stroke-dasharray="3 4"/>'+
  '<polygon points="8,94 '+points+' 288,94" fill="url(#tint120)"/>'+
  '<polyline points="'+points+'" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>'+
  (n<=36?list.map(p=>{const [x,y]=xy(p);return '<circle cx="'+x+'" cy="'+y+'" r="2.6" fill="currentColor"/>'}).join(''):'')+
  '<circle id="dot120" r="5" fill="currentColor" stroke="var(--sky)" stroke-width="2"/></svg>'+
  '<input id="point120" type="range" min="0" max="'+(n-1)+'" value="'+(n-1)+'" aria-label="Рейтинг по датам">'+
  '<div><span>'+date(start)+'</span><span>'+date(list.at(-1).at)+'</span></div></div>'+
  '<small>'+note+'</small>'
}
function wireGraph(root,points){
 const slider=root.querySelector('#point120');
 if(!slider)return;
 slider.oninput=()=>{
  const p=points[slider.valueAsNumber];
  const stamp=date(p.at)+' · '+new Date(p.at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'})+' МСК';
  const score=fmt(p.value)+' / 100';
  const dot=root.querySelector('#dot120');
  dot.setAttribute('cx',8+280*(p.at-points[0].at)/(points.at(-1).at-points[0].at));
  dot.setAttribute('cy',94-.84*p.value);
  slider.setAttribute('aria-valuetext',score+', '+stamp+', '+votes(p.count));
  root.querySelector('output').innerHTML='<b>'+score+'</b><span>'+stamp+'<br>'+votes(p.count)+'</span>'
 };
 slider.oninput()
}
function distribution(d){
 const counts=Array.from(tiers,g=>d.ratings.filter(r=>r.grade===g).length);
 return '<div class="tiers120">'+counts.map((n,i)=>{
  const fraction=n/d.ratings.length*100;
  return '<div style="--ink120:'+color[i]+'"><b>'+tiers[i]+'</b><i aria-hidden="true"><i style="width:'+fraction+'%"></i></i>'+
   '<strong>'+n+'</strong><span>'+percent(n,d.ratings.length)+'</span></div>'
 }).join('')+'</div>'
}

// Open Food Facts normalizes caffeine to grams and uses the _100g field
// for both mass and volume. Never assume a serving size or convert g to ml.
export function nutrients(data,code){
 const p=data?.product,n=p?.nutriments;
 const id=String(p?.code??'');
 if(data?.status!==1||!/^(?:\d{8}|\d{12,14})$/.test(id)||id.padStart(14,'0')!==code.padStart(14,'0')||
    !n||p.data_quality_errors_tags?.length||!['100g','100ml'].includes(p.nutrition_data_per))return null;
 const fields=[['sugars','Сахар','г',1,100],['caffeine','Кофеин','мг',1000,1000],['energy-kcal','Энергия','ккал',1,950]];
 const items=fields.map(([id,label,unit,k,max])=>{
  const raw=n[id+'_100g'],mod=n[id+'_modifier'];
  if(typeof raw!=='number'||!Number.isFinite(raw)||raw<0||raw*k>max||mod&&mod!=='<'&&mod!=='~')return [label,null];
  const amount=raw*k;
  const value=amount>0&&amount<.01?'<0,01':(mod==='~'?'≈':mod||'')+amount.toLocaleString('ru-RU',{maximumFractionDigits:2});
  return [label,value+' '+unit]
 });
 return items.some(([,v])=>v)?{items,unit:p.nutrition_data_per==='100ml'?'100 мл':'100 г'}:null
}
const labels=new Map();
async function lookup(code,signal){
 const url='https://world.openfoodfacts.org/api/v2/product/'+code+'.json?fields=code,nutriments,nutrition_data_per,data_quality_errors_tags';
 const res=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
 if(res.status===404)return null;
 if(!res.ok)throw Error('offline');
 return nutrients(await res.json(),code)
}
function nutrition(host,code,api,life){
 const {esc}=api;
 if(!code){
  host.innerHTML='<p>Чтобы проверить сахар, кофеин и калорийность, отсканируй штрихкод на упаковке.</p>';
  if(api.scan){
   host.insertAdjacentHTML('beforeend','<button class="ghost">Сканировать упаковку</button>');
   host.querySelector('button').onclick=()=>{host.closest('dialog').close();api.scan()}
  }
  return
 }
 const cached=labels.get(code);
 const source='https://world.openfoodfacts.org/product/'+code;
 const render=entry=>{
  const link=api.test?'Тестовая этикетка':'<a rel="noopener noreferrer" target="_blank" href="'+source+'">Open Food Facts · ODbL ↗</a>';
  host.innerHTML=(entry?'<div class="nutrients120">'+entry.items.map(([label,value])=>'<span>'+label+'<b>'+esc(value??'—')+'</b></span>').join('')+
   '</div><small>На '+entry.unit+'. Прочерк означает, что данных нет. Сверь значения с упаковкой.</small>':'<p>Для этой упаковки нет проверяемых данных.</p>')+
   '<small>'+code+' · '+link+'</small>'
 };
 if(cached&&Date.now()-cached.at<3600000)return render(cached.entry);
 host.innerHTML='<p>Сахар, кофеин и калорийность. '+(api.test?'Тестовый штрихкод '+code+'.':'Для проверки отправим штрихкод '+code+' в Open Food Facts.')+'</p>'+
  '<button class="ghost">Проверить этикетку</button><small role="status"></small>';
 const button=host.querySelector('button'),status=host.querySelector('small');
 button.onclick=async()=>{
  if(button.disabled)return;
  button.disabled=true;status.textContent='Проверяем этикетку…';
  const c=new AbortController(),cancel=()=>c.abort();
  const timer=setTimeout(cancel,7500);
  life.addEventListener('abort',cancel,{once:true});
  try{
   const entry=await (api.test?api.test(code,c.signal).then(result=>nutrients(result,code)):lookup(code,c.signal));
   if(!host.isConnected||life.aborted)return;
   if(entry){if(labels.size>=32)labels.delete(labels.keys().next().value);labels.set(code,{at:Date.now(),entry})}
   render(entry)
  }catch{
   status.textContent='Не удалось проверить этикетку. Проверь связь и попробуй снова.';
   button.disabled=false;button.textContent='Повторить'
  }finally{clearTimeout(timer);life.removeEventListener('abort',cancel)}
 }
}

function sheet(title,api){
 const dialog=document.createElement('dialog'),controller=new AbortController();
 dialog.className='surface taste-sheet sheet120';
 dialog.setAttribute('aria-labelledby','title120');
 dialog.innerHTML='<div class="picker-head"><h2 id="title120">'+api.esc(title)+'</h2>'+
  '<button class="dismiss" aria-label="Закрыть" autofocus>'+api.close+'</button></div><div class="paper120"></div>';
 api.shell.append(dialog);
 const close=()=>{controller.abort();dialog.remove();api.life.removeEventListener('abort',close)};
 api.life.addEventListener('abort',close,{once:true});
 dialog.onclose=close;
 if(api.motion())api.present(dialog);
 else{
  dialog.showModal();
  dialog.querySelector('.dismiss').onclick=()=>dialog.close()
 }
 return {dialog,root:dialog.lastElementChild,life:controller.signal}
}
function report(d,code,api){
 const {root,life}=sheet(d.name,api);
 const points=trend(d.ratings,api.time,api.points);
 const tabs=api.observed.length>1?'<div role="group" aria-label="Источник данных" class="scope period120">'+
  '<button aria-pressed="true">По оценкам</button><button aria-pressed="false">На устройстве</button></div>':'';
 root.innerHTML='<h3>Динамика рейтинга</h3>'+tabs+'<div class="history120"></div>'+
  '<h3>Оценки по тирам</h3>'+distribution(d)+
  '<h3>Коротко об отзывах</h3>'+overview(d)+
  '<h3>Пищевая ценность</h3><div class="label120"></div>';
 const chart=root.querySelector('.history120'),choices=[...root.querySelectorAll('.period120 button')];
 const draw=observed=>{
  const data=observed?api.observed:points;
  chart.innerHTML=graph(data,d.ratings.length,observed);
  wireGraph(chart,data);
  choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(observed))))
 };
 choices.forEach((b,i)=>b.onclick=()=>draw(!!i));
 draw(points.length<2&&!!tabs);
 nutrition(root.lastElementChild,code,api,life)
}
function compare(d,api){
 const {root}=sheet('Сравнить напитки',api);
 const {esc,me,img,badge,all,model,axes}=api;
 const choices=all.find(g=>g.name===d.cat)?.items.filter(r=>r!==d)||[];
 if(!choices.length){root.innerHTML='<p>В категории «'+esc(d.cat)+'» пока один напиток.</p>';return}
 const forecast=model();
 const mine=row=>row.ratings.find(r=>r.author===me)?.grade;
 const priority=row=>mine(row)?-1:forecast.predict(row).value;
 const ranks=new Map(choices.map(r=>[r,priority(r)]));
 const first=choices.reduce((a,b)=>ranks.get(a)>=ranks.get(b)?a:b);
 const rows=choices.slice().sort((a,b)=>a.name.localeCompare(b.name,'ru'));
 root.innerHTML='<label>Второй напиток · '+esc(d.cat)+'<select id="rival120">'+
  rows.map((r,i)=>'<option value="'+i+'"'+(r===first?' selected':'')+'>'+esc(r.name)+'</option>').join('')+
  '</select></label><div class="duo120" aria-live="polite"></div>';
 const select=root.querySelector('select'),panel=root.lastElementChild;
 let grades=null,motion;
 const draw=(animate=false)=>{
  const pair=[d,rows[Number(select.value)]];
  const cards=pair.map((item,i)=>{
   const own=mine(item);
   return '<div class="side120">'+img(item.cover,'thumb')+'<b>'+esc(item.name)+'</b>'+
    '<strong>'+badge(item.tier)+fmt(item.points)+'</strong><small>'+votes(item.ratings.length)+'</small>'+
    '<span>'+(own?'Твоя оценка · '+own:'Не пробовал')+'</span><div class="people120" data-side120="'+i+'"></div></div>'
  });
  const vectors=pair.map(row=>row.ratings.map(r=>r.taste).filter(api.complete));
  const stats=vectors.every(v=>v.length)?'<h3>Вкус по анкетам</h3>'+axes.map(([key,title])=>{
   const values=vectors.map(list=>list.reduce((sum,t)=>sum+t[key],0)/list.length);
   return '<div class="axis120"><b>'+fmt(values[0])+'</b><span>'+esc(title)+'</span><b>'+fmt(values[1])+'</b></div>'
  }).join('')+'<small>Средние баллы из 5 по заполненным анкетам.</small>':'';
  const picks=pair.filter(row=>!mine(row)).map(row=>forecast.predict(row)).filter(p=>p.personal||p.choice).sort((a,b)=>b.value-a.value);
  const tie=picks.length===2&&Math.abs(picks[0].value-picks[1].value)<1;
  const note=pair.every(mine)?'Оба напитка уже оценены.':tie?'Оба вкуса подходят тебе примерно одинаково.':
   picks.length?'<b>Попробуй «'+esc(picks[0].d.name)+'»</b>'+esc(picks[0].reason):'Пока мало данных для личного совета.';
  panel.innerHTML='<div class="columns120">'+cards.join('')+'</div><div class="pick120">'+note+'</div>'+stats;
  api.load(panel);
  const friends=get=>{
   grades=get;
   pair.forEach((row,i)=>{
    const list=get(row);
    panel.querySelector('[data-side120="'+i+'"]').innerHTML=list.length?'<small>Друзья</small>'+
     list.map(r=>'<span>'+esc(r.name)+' '+badge(r.grade)+'</span>').join(''):''
   })
  };
  if(grades)friends(grades);
  else{
   const firstSide=panel.querySelector('.people120');
   api.friends(firstSide,friends)
  }
  motion?.cancel();
  if(animate&&api.motion()){
   const el=panel.querySelector('.side120:last-child');
   motion=api.tween(el,[{opacity:.36,transform:'translateX(9px)'},{opacity:1,transform:'none'}],190,'cubic-bezier(.23,1,.32,1)')
  }
 };
 draw();select.onchange=()=>draw(true)
}

function poster(d,image,credit){
 const c=document.createElement('canvas');c.width=1080;c.height=1350;
 const g=c.getContext('2d'),accent=color[tiers.indexOf(d.tier)];
 const sky=g.createRadialGradient(170,245,0,290,430,980);
 sky.addColorStop(0,'#224c70');sky.addColorStop(.58,'#112740');sky.addColorStop(1,'#081524');
 g.fillStyle=sky;g.fillRect(0,0,1080,1350);
 const box=(x,y,w,h,r,fill)=>{g.fillStyle=fill;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()};
 const text=(s,x,y,px,weight,fill='#f3f9ff',limit=932)=>{
  g.fillStyle=fill;g.font=weight+' '+px+'px system-ui, sans-serif';g.fillText(s,x,y,limit)
 };
 for(let i=0;i<5;i++){
  g.beginPath();g.ellipse(340,466,291+i*30,280+i*31,0,0,Math.PI*2);g.strokeStyle='#b7dfff16';g.lineWidth=2;g.stroke()
 }
 text('UDTL',72,112,64,900,'#99dafa');
 g.textAlign='right';text(d.cat,1008,104,34,600,'#c5dff2',690);g.textAlign='left';
 const hasPhoto=image?.naturalWidth&&image.complete&&!image.hasAttribute('data-failed');
 if(hasPhoto){
  g.save();box(72,196,514,570,56,'#09192c');g.clip();
  const scale=Math.min(514/image.naturalWidth,570/image.naturalHeight);
  const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
  g.drawImage(image,329-w/2,481-h/2,w,h);g.restore()
 }else{
  g.textAlign='center';text(d.tier,329,640,470,950,accent,490);g.textAlign='left'
 }
 const badgeX=672;
 box(badgeX,222,174,174,48,accent);g.textAlign='center';text(d.tier,badgeX+87,352,122,900,'#102137');g.textAlign='left';
 text(fmt(d.points),665,558,134,850,'#fff',333);
 text('из 100',676,619,46,600,'#b4d7f0');
 text(votes(d.ratings.length),676,721,40,630,'#b4d7f0',336);
 const title=d.name.trim().replace(/\s+/g,' ');
 let lines=[];
 for(let px=82;px>=44;px-=2){
  g.font='800 '+px+'px system-ui, sans-serif';lines=[''];
  for(const word of title.split(' ')){
   const current=lines.at(-1),phrase=(current+' '+word).trim();
   if(current&&g.measureText(phrase).width>932)lines.push(word);else lines[lines.length-1]=phrase
  }
  if(lines.length<=2&&lines.every(s=>g.measureText(s).width<=932)||px===44){
   if(lines.length>2){lines=lines.slice(0,2);lines[1]+='…'}
   lines.forEach((s,i)=>text(s,72,(lines.length===1?950:897)+i*98,px,800));break
  }
 }
 const counts=Array.from(tiers,t=>d.ratings.filter(r=>r.grade===t).length);
 let x=72;
 for(const [i,n] of counts.entries()){
  if(!n)continue;
  const width=936*n/d.ratings.length;
  box(x,1075,Math.max(1,width-3),19,8,color[i]);x+=width
 }
 counts.forEach((n,i)=>{
  const left=72+i*159;
  box(left,1133,60,60,17,color[i]);g.textAlign='center';text(tiers[i],left+30,1179,40,830,'#0c2036');
  g.textAlign='left';text(String(n),left+72,1178,38,690,'#fff',78)
 });
 text('Universal Drink Tier List',72,1290,29,640,'#9cc8e7');
 if(hasPhoto&&credit){g.textAlign='right';text(credit,1008,1290,24,500,'#aed2ed',545)}
 return c
}

export function openDrink(action,d,code,api){
 if(action==='info')report(d,code,api);
 else if(action==='compare')compare(d,api);
 else if(action==='nutrition'){
  const {root,life}=sheet('Пищевая ценность',api);
  nutrition(root,code,api,life)
 }else if(action==='share'){
  const credit=api.image?.closest('.drink-main')?.querySelector('.catalog-credit:not([hidden])');
  const label=credit?.href?'Open Food Facts · CC BY-SA · '+credit.href.split('/').pop():credit?.textContent;
  api.share(()=>poster(d,api.image,label))
 }
}
