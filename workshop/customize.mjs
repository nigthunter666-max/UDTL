// Loaded only when this panel opens. Session state stays in the caller.
export function customize(api,top,from,startTab='background'){
 const {profile,show,back,$,loadStyle,profileRecords,customize,catalogueRatings,me,
  playerProgress,availableLook,shelfAwards,drinkSelection,stylePick,inspectMedal,mint,main,
  activeMotion,reveal,gallery102,label102,glyph,tween,esc,outfitCheck,outfitLock,pinMark,
  looks,scenery,framed,photoMarkup,nick,lookTitle,memberBanner,refreshPrismOption,
  defaultLook,xIcon,loadImages,changeSection,styleCall,rememberOwnerStyle,toast,onLeave,
  lock}=api;
 const combined=!!api.identity;
 const restore=()=>profile(top,from);
 show(3,'<div class="look-toolbar">'+back('Профиль','id="style-back"')+
  '<button class="primary" id="style-save" disabled>Сохранить</button></div><div class="look-heading"><h1>'+(combined?'Изменить профиль':'Оформление')+'</h1>'+
  '<button class="quiet-action" id="style-reset" disabled>Сбросить</button></div>'+
  '<div id="style-editor"><div class="surface library-empty" role="status">Загружаем оформление…</div></div>',1);
 const editor=$('style-editor'),saveButton=$('style-save'),reset=$('style-reset');
 if(combined)reset.setAttribute('aria-label','Сбросить оформление');
 $('style-back').onclick=restore;
 Promise.all([loadStyle(),profileRecords().catch(()=>null),combined?styleCall({op:'wardrobe'}):null]).then(([look,records,items])=>{
  if(!editor.isConnected)return;
  edit(look,records,items)
 }).catch(()=>{
  if(!editor.isConnected)return;
  editor.innerHTML='<div class="surface library-empty"><p>Не удалось загрузить оформление. Проверь соединение.</p>'+
   '<button class="ghost">Повторить</button></div>';
  editor.querySelector('button').onclick=()=>customize(top,from,startTab)
 });
 function edit(raw,records,items){
  const rows=catalogueRatings(r=>r.author===me);
  const progress=playerProgress(rows,true);
  progress.records=records;
  const initial=availableLook(raw,progress);
  let choices=shelfAwards(progress,records,initial.badges).sort((a,b)=>Number(b.earned)-Number(a.earned));
  const {month,options:drinks98,chosen}=drinkSelection(rows,initial);
  if(!chosen)delete initial.pick;
  const tabs={background:combined?'Темы':'Фоны',frame:'Рамки',title:'Титулы',badges:'Награды'};
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  let draft=initial,tab=startTab,trial=null,warning='';
  editor.shelf={get:()=>draft.badges,set:badges=>{
   draft={...draft,badges};trial=null;warning='';paint()
  }};
  const selection=(look,id)=>{
   if(tab!=='badges')return {...look,[tab]:id};
   const badges=look.badges.includes(id)?look.badges.filter(key=>key!==id):[...look.badges.slice(0,2),id];
   return {...look,badges}
  };
  editor.innerHTML=(combined?'<div id="error" role="status"></div>':'')+'<div id="style-preview"></div><div id="order102" role="group" aria-label="Поменять медали местами" hidden></div>'+
   '<div id="order-status102" role="status"></div>'+
   (api.state.photoCount>=50?'<button class="ghost" id="style-prism" aria-haspopup="dialog"></button>':'')+
   '<div class="pick-control">'+stylePick(drinks98,chosen)+'</div>'+
   '<div class="scope style-tabs" role="group" aria-label="Что изменить">'+
   Object.entries(tabs).map(([id,label])=>'<button data-style-tab="'+id+'" aria-pressed="'+(id===tab)+'">'+label+'</button>').join('')+
   '</div><div id="style-message" role="status"></div>'+
   '<div id="filter102" hidden><select aria-label="Фильтр наград"></select><span role="status"></span><button hidden>Повторить</button></div>'+
   '<div class="motion-window"><div id="style-options"></div></div>';
  const identity=api.identity?.(editor,saveButton,photo=>{
   if(photo)paint();
   else syncSave()
  },()=>customize(top,from,tab));
  if(combined){
   api.matchCup190(editor,progress.level);
   editor.append(editor.querySelector('.pick-control'))
  }
  // Keep the existing outfit on read, even if a legacy title now has an unlock condition.
  // A name or photo edit alone does not resubmit it.
  function unavailable(){
   if(!combined)return '';
   for(const field of ['title','frame','background']){
    const key=draft[field],item=items[field][key];
    if(item&&!item.earned){
     const label=looks[field].find(([id])=>id===key)[1];
     return '«'+label+'» пока недоступно. Чтобы сохранить новое оформление, выбери другой вариант в разделе «'+tabs[field]+'».'
    }
   }
   return ''
  }
  function syncSave(){
   saveButton.disabled=api.busy||!!trial||!!editor.querySelector('#photo-status button')||(!equal(initial,draft)&&!!unavailable())||
    equal(initial,draft)&&!identity?.changed()
  }
  if($('month-pick98'))$('month-pick98').onchange=e=>{
   const selected=drinks98[e.target.value];
   draft={...draft};delete draft.pick;
   if(selected)draft.pick={month,image:selected.r.image};
   paint()
  };
  if($('style-prism'))$('style-prism').onclick=()=>inspectMedal(50);
  const categories=[
   ['all','Все награды'],['earned','Полученные'],['base','Достижения'],['special','Особые'],['brand','Коллекции'],
   ['race','Рейтинг XP'],['streak','Серии'],['photo','Фотографии']
  ];
  const section=a=>({brand:'brand',founder:'special',streak:'streak',photo:'photo',duel:'special',month:'race',champion:'race',
   laurel99:'special',lens99:'special',target99:'special',ace99:'special'})[a.key]||'base';
  let filter='all',loaded=false,pending=false,partial=false;
  // Render the visible awards first, keeping the SVG fallback for distant rows.
  const lazy110=window.IntersectionObserver?new IntersectionObserver(entries=>{
   for(const e of entries)if(e.isIntersecting&&e.target.isConnected){lazy110.unobserve(e.target);mint(e.target)}
  },{root:main,rootMargin:'220px'}):null;
  onLeave(()=>lazy110?.disconnect());
  function mintOptions(){
   lazy110?.disconnect();mint($('style-preview'));
   if(!lazy110||tab!=='badges')return mint($('style-options'));
   for(const item of editor.querySelectorAll('.for-badges [data-choice]'))lazy110.observe(item)
  }
  const filterBox=$('filter102'),orderBox=$('order102');
  const select=filterBox.querySelector('select');
  const visible=()=>choices.filter(a=>filter==='all'||(filter==='earned'?a.earned:section(a)===filter));
  select.onchange=()=>{
   filter=select.value;warning='';trial=null;paint();
   if(activeMotion())reveal($('style-options'),4,145)
  };
  filterBox.querySelector('button').onclick=()=>fetchAwards();
  function fetchAwards(){
   if(pending||!records)return;
   pending=true;updateTools();
   gallery102().then(({list,incomplete})=>{
    if(!editor.isConnected)return;
    pending=false;loaded=true;partial=incomplete;
    const pool=new Map(choices.map(a=>[a.icon,a]));
    for(const a of list)pool.set(a.icon,a);
    choices=[...pool.values()].sort((a,b)=>Number(b.earned)-Number(a.earned)||
     Number(b.key==='founder')-Number(a.key==='founder')||a.name.localeCompare(b.name,'ru'));
    if(tab==='badges'){
     const active=editor.contains(document.activeElement)?document.activeElement?.dataset.choice:null;
     updateTools();$('style-options').innerHTML=options();mintOptions();
     if(active)editor.querySelector('[data-choice="'+CSS.escape(active)+'"]')?.focus({preventScroll:true})
    }
   })
  }
  function updateTools(){
   const show=tab==='badges';
   filterBox.hidden=!show;
   orderBox.hidden=!show||draft.badges.length<2||!!trial;
   if(!show)return;
   const counts=new Map();
   for(const a of choices)counts.set(section(a),(counts.get(section(a))||0)+1);
   counts.set('all',choices.length);counts.set('earned',choices.filter(a=>a.earned).length);
   select.innerHTML=categories.filter(([k])=>counts.has(k)).map(([k,label])=>
    '<option value="'+k+'">'+label+' · '+counts.get(k)+'</option>').join('');
   select.value=filter;
   filterBox.querySelector('button').hidden=!partial||pending;
   filterBox.querySelector('[role=status]').textContent=pending?'Загружаем медали…':partial?'Не все награды загрузились.':'';
   orderBox.innerHTML=draft.badges.slice(1).map((id,i)=>
    '<button type="button" data-swap="'+i+'" aria-label="Поменять местами '+label102(draft.badges[i])+' и '+label102(id)+'">'+
    (i+1)+glyph('M3 8h18l-5-5M21 16H3l5 5')+(i+2)+'</button>').join('');
   if(!loaded&&!pending&&records)fetchAwards()
  }
  function swap(i){
   if(api.busy||trial||!draft.badges[i+1])return;
   const badges=[...draft.badges],before=Array.from(editor.querySelectorAll('[data-slot]'),b=>b.getBoundingClientRect().left);
   [badges[i],badges[i+1]]=[badges[i+1],badges[i]];
   draft={...draft,badges};warning='';paint();
   if(api.keyboardAction)editor.querySelector('[data-swap="'+i+'"]').focus({preventScroll:true});
   else if(activeMotion())for(const [to,from] of [[i,i+1],[i+1,i]]){
    const node=editor.querySelector('[data-slot="'+to+'"]');
    tween(node,[{transform:'translateX('+(before[from]-node.getBoundingClientRect().left)+'px)'},{transform:'translateX(0)'}],190)
   }
   $('order-status102').textContent='Новый порядок: '+badges.map(label102).join(', ')
  }

  function option(id,label,locked,art){
   const selected=tab==='badges'?draft.badges.includes(id):draft[tab]===id;
   const preview=trial?.id===id;
   return '<button class="surface style-item'+(preview?' trying':'')+'" data-choice="'+esc(id)+'" aria-pressed="'+selected+'" aria-label="'+
    label+(locked?', '+locked:'')+'">'+art+'<span class="style-item-label">'+label+'</span>'+
    (selected?'<span class="style-check">'+(tab==='badges'?draft.badges.indexOf(id)+1:outfitCheck)+'</span>':locked?'<span class="style-locked">'+outfitLock+locked+'</span>':'')+'</button>'
  }
  const rare=['Обычная','Редкая','Эпическая','Легендарная','Уникальная'];
  const grade=(item,field)=>field==='title'?['Обычный','Редкий','Эпический','Легендарный','Уникальный'][item.rarity]:rare[item.rarity];
  const access=(field,id)=>items[field][id]||{earned:true,rarity:0,hint:'Доступно всем'};
  const cupCaption=combined?'Ур. '+progress.level+' · '+api.cupName(progress.level):'';
  function cosmetic(id,label){
   const item=access(tab,id),selected=id===draft[tab],rank=grade(item,tab);
   const mark=selected?outfitCheck:!item.earned?outfitLock:'';
   const avatar=tab==='frame'?photoMarkup(identity.name(),identity.photo()):'';
   const theme='<span class="scene-sample scene-'+id+'">'+(tab==='background'?scenery(id):'')+'</span>';
   const text=tab==='title'&&id!=='none'?lookTitle(id):'<strong>'+esc(label)+'</strong>';
   const art=tab==='background'?theme:tab==='frame'?'<span class="frame-sample">'+framed(avatar,id)+'</span>':'';
   if(id==='level'){
    const sample=tab==='frame'?art:art+api.levelCup(progress.level,progress.level,false);
    return '<button class="surface style-item piece1100 auto-cup" data-choice="level" aria-pressed="'+selected+'" aria-haspopup="dialog">'+
     sample+'<span class="piece-text">'+text+'<small>'+esc(cupCaption)+'</small></span>'+
     (mark?'<span class="piece-mark">'+mark+'</span>':'')+'</button>'
   }
   return '<button class="surface style-item piece1100 rarity-'+item.rarity+'" data-choice="'+id+'" aria-pressed="'+selected+
    '" aria-haspopup="dialog" aria-label="'+esc(label+' · '+rank+(selected?' · Выбрано':'')+(item.earned?'':' · Закрыто. '+item.hint))+'">'+art+
    '<span class="piece-text">'+text+'<small>'+rank+(tab==='title'&&!item.earned&&item.goal>1?' · '+item.current+' из '+item.goal:'')+'</small></span>'+
    (mark?'<span class="piece-mark">'+mark+'</span>':'')+'</button>'
  }
  function tryOn(button,id){
   const field=tab,item=access(field,id),label=looks[field].find(([key])=>key===id)[1];
   const view=selection(draft,id),name=identity.name();
   const dlg=api.detailSheet('try1100',label,button,'fitting1100');
   if(!dlg)return;
   const active=draft[field]===id;
   const auto=id==='level',theme=field==='background';
   const origin=theme?draft.background:view.background;
   const other=theme?'frame':'background';
   const pair=auto&&view[other]!=='level';
   const hint=auto?(theme?'Тема будет меняться':'Рамка будет меняться')+' вместе со стаканчиком при повышении уровня.':item.hint;
   const meter=item.goal>1?'<div class="goal1100"><progress max="'+item.goal+'" value="'+item.current+'" aria-label="Прогресс"></progress><b>'+
    item.current+' из '+item.goal+'</b></div>':'';
   dlg.querySelector('.fitting1100').innerHTML=
    '<section class="sample1100 scene-'+origin+'">'+scenery(origin)+
    '<div class="identity">'+framed(photoMarkup(name,identity.photo()),view.frame)+'<div class="grow"><strong dir="auto">'+esc(name)+'</strong>'+
    lookTitle(view.title)+'<small>Уровень '+progress.level+'</small></div>'+api.levelCup(progress.level,progress.level,false)+'</div></section>'+
    '<div class="benefit1100 rarity-'+item.rarity+(auto?' auto-info':'')+'"><b>'+(auto?esc(cupCaption):grade(item,field))+'</b><span>'+
    (!item.earned?outfitLock+'Закрыто':active?outfitCheck+'Выбрано':outfitCheck+'Доступно')+'</span></div>'+
    '<p>'+esc(hint)+'</p>'+meter+
    (pair?'<label class="pair-cup"><input type="checkbox">Подобрать и '+(theme?'рамку':'тему')+'</label>':'')+
    (item.earned&&!active||pair?'<button class="primary" data-wear>Выбрать</button>':'<button class="ghost" data-dismiss>К оформлению</button>');
   const art=dlg.querySelector('.sample1100');
   api.matchCup190(dlg,progress.level);
   function switchScene(){
    api.flow190({scene:art},()=>{
     art.className='sample1100 scene-'+view.background;
     art.firstElementChild.outerHTML=scenery(view.background);
     api.parallax1100(art,art.querySelector('.scene-space>.art1100'))
    })
   }
   const accept=dlg.querySelector('[data-wear]');
   if(pair){
    const both=dlg.querySelector('.pair-cup input');
    accept.disabled=active;
    both.onchange=()=>{
     view[other]=both.checked?'level':draft[other];
     accept.disabled=active&&!both.checked;
     if(theme){
      const frame=art.querySelector('.look-frame,.avatar');
      api.flow190({frame},()=>{
       frame.outerHTML=framed(photoMarkup(name,identity.photo()),view.frame);
       loadImages(art)
      })
     }else switchScene()
    }
   }
   const close=dlg.onclose;
   let apply=false;
   if(accept)accept.onclick=()=>{
    if(api.busy||apply||dlg.classList.contains('closing'))return;
    apply=true;dlg.querySelector('.dismiss').click()
   };
   dlg.onclose=()=>{
    close();
    if(apply&&editor.isConnected&&tab===field){draft=view;warning='';paint(id)}
   };
   loadImages(dlg);api.present(dlg,button)
   if(origin!==view.background)switchScene();
   else if(view.background==='space')api.parallax1100(art,art.querySelector('.art1100'))
  }
  function options(){
   if(tab==='badges')return visible().map(a=>option(a.icon,a.name,a.earned?'':a.pendingLine?'Вне зачёта':a.count+' / '+a.target,pinMark(a))).join('')||
    '<p class="gallery-empty102">Пока нет полученных наград</p>';
   if(identity)return looks[tab].map(([id,label])=>cosmetic(id,label)).join('');
   return looks[tab].map(([id,label])=>{
    const art=tab==='background'?'<span class="scene-sample scene-'+id+'">'+scenery(id)+'</span>':
     tab==='frame'?'<span class="frame-sample">'+framed(photoMarkup(nick(),api.state.avatar),id)+'</span>':
     '<span class="title-sample title-'+id+'">'+(id==='none'?glyph('M4 20L20 4M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20')+label:lookTitle(id))+'</span>';
    return option(id,label,'',art)
   }).join('')
  }
  function paint(focus){
   const view=trial?selection(draft,trial.id):draft;
   if(identity){
    identity.preview(view);
    $('style-preview').innerHTML=tab==='badges'?api.displayRack(view,progress,true,false):''
   }else $('style-preview').innerHTML=memberBanner(nick(),api.state.avatar,'',null,'',view,progress,true);
   refreshPrismOption();
   if($('month-pick98'))$('month-pick98').value=draft.pick?String(drinks98.findIndex(row=>row.r.image===draft.pick.image)):'';
   updateTools();
   const area=$('style-options');area.className='style-options for-'+tab;area.innerHTML=options();
   editor.querySelectorAll('[data-style-tab]').forEach(button=>button.setAttribute('aria-pressed',button.dataset.styleTab===tab));
   syncSave();
   reset.disabled=equal(draft,defaultLook())&&!trial;
   const message=$('style-message');
   const notice=warning||unavailable();
   message.className=trial?'trial-note':notice?'style-warning':'';
   message.innerHTML=trial?'<span>'+trial.hint+'</span><button aria-label="Закрыть примерку" data-untry>'+xIcon+'</button>':
    notice||(tab==='badges'?(records?'Выбери до трёх медалей. Нажми ещё раз, чтобы снять.':
     'Часть медалей недоступна. Открой оформление заново, чтобы обновить список.'):'');
   loadImages();
   mintOptions();
   if(focus)editor.querySelector('[data-choice="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true})
  }
  function choose(id){
   warning='';
   if(trial?.id===id){trial=null;paint(id);return}
   const medal=tab==='badges'?choices.find(a=>a.icon===id):null;
   trial=medal&&!medal.earned?{id,hint:medal.goal}:null;
   if(!trial){
    if(medal&&draft.badges.length>=3&&!draft.badges.includes(id))warning='На витрине уже три награды. Сними одну, чтобы добавить другую.';
    else draft=selection(draft,id)
   }
   paint(id);
   if(trial||warning)$('style-preview').scrollIntoView({block:'nearest',behavior:activeMotion()?'smooth':'instant'});
   const changed={background:'.look-scene',frame:'.look-scene',title:'.look-title',badges:'.look-rack'};
   const target=(combined&&tab!=='badges'?$('p19-editor'):$('style-preview')).querySelector(changed[tab]);
   if(!warning&&['frame','background'].includes(tab)&&activeMotion())target?.closest('.account')?.classList.add('scene-enter98');
   else if(!warning&&target&&activeMotion())tween(target,[{opacity:.15},{opacity:getComputedStyle(target).opacity}],165)
  }
  editor.onclick=e=>{
   const button=e.target.closest('button');
   if(!button||api.busy)return;
   const {styleTab,choice,slot}=button.dataset;
   if(button.dataset.swap!==undefined)return swap(+button.dataset.swap);
   if(choice)return identity&&tab!=='badges'?tryOn(button,choice):choose(choice);
   if(button.hasAttribute('data-untry')){trial=null;paint();return}
   if(slot!==undefined){
    const pinned=draft.badges[+slot];
    if(pinned&&!trial)draft={...draft,badges:draft.badges.filter(icon=>icon!==pinned)};
    trial=null;warning='';tab='badges';paint();
    if(api.keyboardAction)editor.querySelector('[data-slot="'+slot+'"]')?.focus({preventScroll:true});return
   }
   if(!styleTab||tab===styleTab)return;
   trial=null;warning='';tab=styleTab;
   changeSection(button,'#style-options',paint)
  };
  reset.onclick=()=>{draft=defaultLook();trial=null;warning='';paint()};
  saveButton.onclick=async()=>{
   const styleChanged=!equal(initial,draft),detailsChanged=identity?.changed();
   if(api.busy||trial||styleChanged&&unavailable()||!styleChanged&&!detailsChanged)return;
   saveButton.disabled=true;saveButton.textContent='Сохраняем…';
   if(detailsChanged){
    const ok=await identity.save();
    if(!editor.isConnected)return;
    if(!ok){saveButton.textContent='Сохранить';syncSave();return}
    if(!styleChanged){restore();toast('Профиль сохранён');return}
   }
   lock(true);
   try{
    const confirmed=await styleCall({op:'save',style:draft});
    if(!confirmed||!equal(availableLook(confirmed,progress),draft))throw Error('offline');
    rememberOwnerStyle(confirmed)
   }catch(error){
    if(editor.isConnected){
     warning=error.message==='locked'?'Доступные награды изменились. Открой профиль заново.':'Не удалось сохранить оформление. Попробуй ещё раз.';
     if(detailsChanged)warning='Данные профиля сохранены. '+warning;
     paint();$('style-message').scrollIntoView({block:'nearest'})
    }
    return
   }finally{
    lock(false);saveButton.textContent='Сохранить';syncSave()
   }
   if(editor.isConnected){restore();toast(combined?'Профиль сохранён':'Оформление сохранено')}
  };
  paint()
 }
}
