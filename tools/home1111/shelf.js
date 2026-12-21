function createShelf1111({bubbles}){
 const params=new URLSearchParams(location.search);
 const art=name=>art1111.get(name)||art1111.get('*');
 const slug=name=>art1111.has(name)?art(name)[0]:name;
 const palette=name=>{
  const [,lit,base,angle]=art(name);
  return `--lit:${lit};--base:${base};--angle:${angle}deg`
 };
 const picks=rows=>categoryPicks1111(rows,myRatings100(),gradePoints);
 const count=group=>plural(group.rows.length,'напиток','напитка','напитков');
 let selected=params.get('category'),visible=[];
 function illustration(name,priority=false){
  const [id]=art(name);
  const placeholder=glyph('M12 2C10 6 4.5 11 4.5 15A7.5 7.5 0 0 0 19.5 15C19.5 11 14 6 12 2ZM8 15q0 3 3 3');
  return `<span class="h11-pack" aria-hidden="true">
   ${['energy','soda','water','sparkling','mocktail','zero','beer','cider','kvass'].includes(id)?bubbles():''}
   <span class="h11-empty">${placeholder}</span>
   <span class="h11-asset"><img class="h11-source" draggable="false" alt="" decoding="async"
    ${priority?'fetchpriority="high"':'loading="lazy"'} src="./_stage/categories/${id}.webp"></span></span>`
 }
 function pictures(root){
  for(const image of root.querySelectorAll('.h11-source')){
   const reveal=()=>image.closest('.h11-pack').classList.toggle('pictured',image.naturalWidth>0);
   image.onload=image.onerror=reveal;
   if(image.complete)reveal()
  }
 }
 function markup(rows){
  const groups=picks(rows);
  // Preserve old staging links by locating their drink's category.
  if(!selected&&params.has('drink')){
   const old=params.get('drink');
   const group=groups.find(g=>g.rows.some(({d})=>(d.post?.sampleKey||d.post?.catalogueCode)===old));
   if(group)selected=slug(group.name)
  }
  visible=groups.slice(0,7);
  const requested=groups.find(g=>slug(g.name)===selected);
  if(requested&&!visible.includes(requested))visible[visible.length-1]=requested;
  const arrow=glyph('M5 12h14m-6-6 6 6-6 6');
  const slides=visible.map((group,i)=>{
   const {name,favorite}=group;
   const label=favorite?'Твоя любимая категория':group.count?'По твоим оценкам':'Попробуй новое';
   const longest=Math.max(...name.split(' ').map(w=>w.length));
   const size=longest>=13?'long':longest>=11?'wide':longest>=10?'medium':'';
   return `<button type="button" class="h11-slide" data-shelf="${i}" data-category-id="${esc(slug(name))}"
      style="${palette(name)}" aria-label="${i+1} из ${visible.length}. ${label}. ${esc(name)}. ${count(group)}. К подборке">
     ${illustration(name,requested?group===requested:i===0)}
     <span class="h11-text"><span class="h11-kicker">${label}</span>
      <strong class="${size}">${esc(name)}</strong>
      <small>${count(group)} в подборке</small><span class="h11-link">К подборке ${arrow}</span></span></button>`
  }).join('');
  return `<div class="h11-showcase"><div class="choice-rail h11-scenes" aria-label="Подборки по категориям" role="group">${slides}</div>
   ${visible.length>1?`<div class="h11-pages"><div aria-hidden="true">${visible.map(()=>'<i></i>').join('')}</div>
    <button type="button" id="home-next" aria-label="Следующая категория">${chevron}</button></div>`:''}</div>`
 }
 function home(top,fromGallery){
  rank();main.scrollTop=top;
  const el=fromGallery?$('open-picks'):main.querySelector('.h11-slide.is-current');
  el?.focus({preventScroll:true})
 }
 function collection(name,backTo,top=0,focus=null){
  // Re-evaluate after a rating or hide, including the last drink in a group.
  const group=picks(selection(tasteModel())).find(g=>g.name===name);
  const rows=group?.rows||[];
  const items=rows.map(({d,reason},i)=>`<button type="button" data-pick11="${i}">${img(d.cover,'thumb')}
   <span><b>${esc(d.name)}</b><small>${esc(reason)}</small></span>${chevron}</button>`).join('');
  show(0,back(backTo.label,'id="back-shelf"')+
   `<div class="h11-collection"><div class="h11-banner" style="${palette(name)}">
     <div><h1>${esc(name)}</h1><p>${group?count(group)+' в подборке':'Всё просмотрено'}</p></div>${illustration(name,true)}</div>
     <div class="h11-products">${items||'<p class="hint">Пока нет новых напитков в этой категории.</p>'}</div></div>`,backTo.depth);
  pictures(main);
  $('back-shelf').onclick=backTo.restore;
  const buttons=main.querySelectorAll('[data-pick11]');
  buttons.forEach((button,i)=>button.onclick=()=>{
   const {d}=rows[i],scroll=main.scrollTop;
   detail(d.cat,d.id,{type:'discovery',restore:()=>collection(name,backTo,scroll,i)},button)
  });
  main.scrollTop=top;
  if(focus!==null)(buttons[Math.min(focus,buttons.length-1)]||$('back-shelf')).focus({preventScroll:true})
 }
 function gallery(homeTop=0,top=0,focus=null){
  const groups=picks(selection(tasteModel()));
  const byName=new Map(groups.map(g=>[g.name,g]));
  const sections=[...categoryGroups,['Другие категории',null,groups.filter(g=>!categories.includes(g.name)).map(g=>g.name)]];
  const content=sections.map(([title,,names])=>{
   const tiles=names.filter(name=>byName.has(name)).map(name=>{
    const group=byName.get(name);
    return `<button type="button" data-tile11="${esc(name)}" style="${palette(name)}">${illustration(name)}
     <b>${esc(name)}</b><small>${count(group)}</small></button>`
   }).join('');
   return tiles?`<section><h2>${esc(title)}</h2><div class="h11-tiles">${tiles}</div></section>`:''
  }).join('');
  show(0,back('На главную','id="from-gallery"')+`<div class="h11-gallery">
    <div><h1>Подборки</h1><button id="taste11">По вкусу ${chevron}</button></div>
    ${content||'<p class="hint">Пока нет новых рекомендаций. Проверь настройки вкуса и скрытые напитки.</p>'}</div>`,1);
  pictures(main);
  $('from-gallery').onclick=()=>home(homeTop,true);
  $('taste11').onclick=()=>{
   const scroll=main.scrollTop;
   discover(null,{gallery:()=>gallery(homeTop,scroll,'taste')})
  };
  const tiles=[...main.querySelectorAll('[data-tile11]')];
  for(const tile of tiles)tile.onclick=()=>{
   const scroll=main.scrollTop,name=tile.dataset.tile11;
   collection(name,{label:'К подборкам',depth:2,restore:()=>gallery(homeTop,scroll,name)})
  };
  main.scrollTop=top;
  if(focus)(tiles.find(t=>t.dataset.tile11===focus)||$('taste11')).focus({preventScroll:true})
 }
 function bind(rail){
  const items=[...rail.children],dots=rail.parentNode.querySelectorAll('.h11-pages i');
  const start=Math.max(0,items.findIndex(el=>el.dataset.categoryId===selected));
  const next=$('home-next'),step=()=>rail.scrollWidth/items.length;
  let current=-1,target=null;
  function sync(){
   if(!rail.isConnected||!rail.clientWidth)return;
   const width=step(),index=bound(Math.round(rail.scrollLeft/width),0,items.length-1);
   if(target!==null&&Math.abs(rail.scrollLeft-target*width)<1)target=null;
   if(index===current)return;
   current=index;selected=items[index].dataset.categoryId;
   items.forEach((el,i)=>{
    el.classList.toggle('is-current',i===index);
    el.tabIndex=i===index?0:-1
   });
   dots.forEach((el,i)=>el.classList.toggle('current',i===index))
  }
  pictures(rail);
  items.forEach((item,i)=>item.onclick=()=>{
   const top=main.scrollTop;
   selected=item.dataset.categoryId;
   collection(visible[i].name,{label:'На главную',depth:1,restore:()=>home(top,false)})
  });
  rail.scrollLeft=start*step();
  sync();rail.onscroll=sync;
  rail.onpointerdown=rail.onwheel=()=>{target=null};
  function move(delta,instant){
   target=((target??current)+delta+items.length)%items.length;
   const jump=Math.abs(target-current)>1;
   rail.scrollTo({left:step()*target,behavior:!instant&&!jump&&activeMotion()?'smooth':'instant'});
   sync()
  }
  if(next)next.onclick=e=>move(1,e.detail===0);
  rail.onkeydown=e=>{
   if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
   e.preventDefault();move(e.key==='ArrowRight'?1:-1,true);
   items[current].focus({preventScroll:true})
  }
 }
 return {markup,bind,gallery}
}
