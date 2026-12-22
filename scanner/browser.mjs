// Loaded only when this panel opens. Session state stays in the caller.
export function browseDrinks(api,initial='',saved=null){
 const {$,xIcon,searchMark,glyph,marks100,categories,approvedNames,esc,flavourGroups,shell,
  present,me,useClub110,matchesCategory140,lineup140,page,lists,addPage,rank,open100,
  browseDrinks,recentQueries,limitedHardware,lifetime,fitWindow,openScanner,plural,
  canonical,drinkKey,editionTag,cataloguePhoto,categoryStill,showPackage,packageVolume,packageName,
  barsIcon,tween,shift,chevron,keepIndex,takeIndex}=api;
 if($('drink-search'))return;
 const dialog=document.createElement('dialog');
 dialog.id='drink-search';dialog.setAttribute('aria-labelledby','search-title');
 dialog.innerHTML='<div class="picker-head"><h2 id="search-title">Каталог напитков</h2>'+
  '<button class="dismiss" aria-label="Закрыть" autofocus>'+xIcon+'</button></div>'+
  '<div class="filter-row140"><label class="picker-search">'+searchMark+'<input type="search" name="drink-search" autocomplete="off" spellcheck="false" enterkeyhint="search" maxlength="90" placeholder="Название или код…" aria-label="Поиск напитка"></label>'+
  '<button data-tune disabled aria-label="Фильтры каталога">'+glyph(marks100.layout)+'</button></div>'+
  '<div class="catalogue-filters"><select aria-label="Категория"><option value="">Все категории</option>'+
  categories.filter(c=>!approvedNames.has(c)).sort((a,b)=>a.localeCompare(b,'ru')).map(c=>'<option>'+esc(c)+'</option>').join('')+
  '</select><button aria-pressed="false" aria-label="Рынок РФ" title="По данным магазинов, производителей и Open Food Facts или по бренду и названию из справочника штрихкодов">'+glyph('M5 12l5 5L19 7')+'<span class="market-label">Рынок </span>РФ</button></div><small class="active140" hidden></small>'+
  '<div class="query-history" hidden></div><small role="status">Загружаем каталог…</small><div class="picker-list"></div>'+
  '<small><span class="code-tip">Для оценки отсканируй код с упаковки.</span><br>UDTL, Barcode-list и Open Food Facts · <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL</a></small>';
 const input=dialog.querySelector('input'),cat=dialog.querySelector('select'),ru=dialog.querySelector('[aria-pressed]');
 const list=dialog.querySelector('.picker-list'),status=dialog.querySelector('[role=status]');
 const foot=dialog.lastElementChild,tip=foot.querySelector('.code-tip'),hint=tip.textContent;
 const compact=matchMedia('(max-height:500px),(max-width:19em)');
 function positionFoot(){
  if(compact.matches)list.append(foot);
  else dialog.append(foot)
 }
 compact.addEventListener('change',positionFoot);positionFoot();
 const groups=new Map(),products=new Map();
 let worker,timer,serial=0,filterChange=0,appear,additions;
 input.value=initial;
 const tune=dialog.querySelector('[data-tune]'),summary=dialog.querySelector('.active140');
 let constraints={},brands=[],sheet;
 function describe(){
  const labels=[constraints.brand,constraints.taste,sugar[constraints.sugar],origins[constraints.origin],
   editions[constraints.edition],constraints.photo&&'С фото'].filter(Boolean);
  summary.hidden=!labels.length;
  summary.textContent=labels.join(' · ');
  tune.classList.toggle('selected',!!labels.length);
  tune.setAttribute('aria-label',labels.length?'Фильтры · '+labels.join(', '):'Фильтры каталога')
 }
 const sugar={zero:'Без сахара',added:'Без добавленного сахара',less:'Меньше сахара'};
 const origins={local:'Россия',import:'Импорт'};
 const editions={limited:'Лимитированная серия',discontinued:'Снят с производства'};
 tune.onclick=()=>{
  if(sheet?.isConnected)return;
  sheet=document.createElement('dialog');sheet.id='filters140';sheet.className='surface taste-sheet';
  sheet.setAttribute('aria-labelledby','filters-title');
  function select(key,label,items){
   return '<label>'+label+'<select name="'+key+'"><option value="">Любой вариант</option>'+
    items.map(([id,text])=>'<option value="'+esc(id)+'"'+(id===constraints[key]?' selected':'')+'>'+esc(text)+'</option>').join('')+'</select></label>'
  }
  sheet.innerHTML='<div class="picker-head"><h2 id="filters-title">Фильтры каталога</h2><button class="dismiss" aria-label="Закрыть">'+xIcon+'</button></div>'+
   '<form>'+select('brand','Бренд',brands.slice().sort((a,b)=>a.localeCompare(b,'ru')).map(x=>[x,x]))+
   select('taste','Вкус',flavourGroups.map(([name])=>[name,name]))+select('sugar','Сахар',Object.entries(sugar))+
   select('edition','Выпуск',Object.entries(editions))+
   '<fieldset><legend>Производство</legend><div class="origin-options">'+
    Object.entries({'':'Все',...origins}).map(([id,text])=>'<label><input type="radio" name="origin" value="'+id+'"'+
     (id===(constraints.origin||'')?' checked':'')+'><span>'+text+'</span></label>').join('')+'</div></fieldset>'+
   '<label class="photo-option"><input name="photo" type="checkbox" value="yes"'+(constraints.photo?' checked':'')+'>Только с фото упаковки</label>'+
   '<p class="hint">Страна и выпуск известны для части упаковок. Вкус и сахар определяем по названию.</p>'+
   '<div class="filter-actions"><button class="quiet-action" type="button" aria-label="Сбросить фильтры">Сбросить</button><button class="primary" type="submit">Применить</button></div></form>';
  const apply=value=>{
   constraints=value;describe();sheet.close();request(0,true);
   tune.focus({preventScroll:true})
  };
  sheet.querySelector('form').onsubmit=e=>{e.preventDefault();apply(Object.fromEntries(new FormData(e.target)))};
  sheet.querySelector('.quiet-action').onclick=()=>{cat.value='';ru.setAttribute('aria-pressed','false');apply({})};
  sheet.onclose=()=>sheet.remove();
  shell.append(sheet);present(sheet,api.keyboardAction?null:tune)
 };
 function brandResult(data){
  if(data.offset||!Number.isInteger(data.line)||data.line<0||me==='preview')return;
  const target=document.createElement('div');list.prepend(target);
  useClub110(c=>{
   if(!target.isConnected||data.id!==serial)return;
   const g=c.groups().find(g=>g.idx===data.line);
   if(!g||!matchesCategory140(g,cat.value))return;
   target.innerHTML=lineup140(c,g);
   target.querySelector('button').onclick=()=>{
    if(list.hasAttribute('aria-busy'))return;
    const restore=page===1?lists:page===2?addPage:rank;
    const saved={text:input.value,category:cat.value,market:ru.getAttribute('aria-pressed'),constraints};
    dialog.close();
    open100('collections',()=>{restore();browseDrinks(saved.text,saved)},'К поиску',page,{idx:g.idx})
   }
  })
 }
 if(saved){
  cat.value=saved.category;ru.setAttribute('aria-pressed',saved.market);constraints=saved.constraints;describe()
 }
 const historyBar=dialog.querySelector('.query-history');
 const historyUI=recentQueries(historyBar,input);
 function cleanup(){
  historyUI.save();
  sheet?.remove();compact.removeEventListener('change',positionFoot);
  clearTimeout(timer);appear?.cancel();
  if(worker&&!limitedHardware&&!navigator.connection?.saveData&&!lifetime.signal.aborted&&!document.hidden&&!list.hasAttribute('aria-busy')){
   keepIndex(worker)
  }else worker?.terminate();
  worker=null;dialog.remove();fitWindow();
  lifetime.signal.removeEventListener('abort',cleanup)
 }
 dialog.onclose=cleanup;
 lifetime.signal.addEventListener('abort',cleanup,{once:true});
 if(!initial&&!saved&&page===2){
  dialog.querySelector('.dismiss').removeAttribute('autofocus');input.autofocus=true
 }
 shell.append(dialog);present(dialog);
 if(input.autofocus&&document.activeElement!==input)input.focus({preventScroll:true});
 // Snapshot only session UI. A return to the catalogue never carries a verified barcode.
 function source(row){
  const state={text:input.value,category:cat.value,market:ru.getAttribute('aria-pressed'),
   constraints:{...constraints},top:list.scrollTop,code:row.code,count:products.size};
  const restore=page===1?lists:page===2?addPage:rank;
  return {type:'catalogue',tab:page,restore(){restore();browseDrinks(state.text,state)}}
 }
 function edit(shown,row){
  if(list.hasAttribute('aria-busy'))return;
  const drink=api.ownDrink(shown);
  if(!drink)return;
  const origin=source(row);
  historyUI.save();dialog.close();api.openRating(drink,origin)
 }
 function scan(row){
  historyUI.save();
  // Keep the original result list, filters and worker alive under the scanner.
  // Native dialog return focus restores the selected package, including later pages.
  if(row)list.querySelector('[data-code="'+row.code+'"]')?.focus({preventScroll:true});
  openScanner({selection:row,catalogue:dialog,origin:row?source(row):undefined})
 }
 function failed(){
  worker?.terminate();worker=null;list.removeAttribute('aria-busy');
  status.textContent='Каталог не загрузился. Повтори поиск или отсканируй код.';
  list.innerHTML='<button data-retry>Повторить поиск</button><button data-scan>Сканировать упаковку</button>';positionFoot()
 }
 function countCodes(n){
  return plural(n,'код','кода','кодов').replace(/^\d+/,n.toLocaleString('ru-RU'))
 }
 function digits(code){
  const end='<b>'+esc(code.slice(-4))+'</b>';
  // Use the spacing on an EAN-13. Preserve leading zeros and the full
  // uninterrupted number for copying, accessible names and selection.
  const start=code.length===13?'<span>'+esc(code[0])+'</span><span>'+esc(code.slice(1,7))+'</span>'+esc(code.slice(7,9)):esc(code.slice(0,-4));
  return '<span class="gtin">'+start+end+'</span>'
 }
 function addResults(items){
  // Build new groups off screen. Existing groups retain their position
  // when the next page adds another package of the same drink.
  const changed=new Set(),batch=document.createDocumentFragment();
  for(const row of items){
   const shown=canonical(row.cat,row.name);
   // One search card for equivalent verified flavours, with all exact codes intact.
   const id=row.pack&&shown.cat===row.cat&&shown.name===row.name?
    'series:'+row.pack.brand+'/'+row.pack.flavour:drinkKey(shown.cat,shown.id);
   if(!groups.has(id)){
    const el=document.createElement('div');el.dataset.drink='';
    // Preserve the canonical key and any explicit moderation decision.
    const same=shown.cat===row.cat&&(shown.name===row.name||shown.name===packageName(row.name));
    const display=row.ml&&row.display?packageName(row.display):row.display;
    const view=display&&same?{...shown,name:display}:shown;
    groups.set(id,{el,shown:view,rows:[]});batch.append(el)
   }
   const group=groups.get(id);
   products.set(row.code,row);group.rows.push(row);changed.add(group)
  }
  for(const {el,shown,rows} of changed){
   const multi=rows.length>1;
   rows.sort((a,b)=>(a.ml||Infinity)-(b.ml||Infinity)||a.code.localeCompare(b.code));
   const label=esc(shown.name),cat=esc(shown.cat),
    cover=rows.find(r=>r.front&&r.thumbnail)||rows.find(r=>r.front),
    art=cataloguePhoto(cover,categoryStill(shown.cat,shown.name));
   const focus=el.contains(document.activeElement)?document.activeElement:null;
   el.replaceChildren();
   const preview=document.createElement('button');
   preview.className='peek';preview.setAttribute('aria-label','Обзор · '+shown.name);
   preview.innerHTML=glyph('M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0')+'Обзор';
   preview.onclick=()=>{
    if(list.hasAttribute('aria-busy'))return;
    historyUI.save();showPackage(shown,rows,scan,cover,()=>edit(shown,rows[0]))
   };
   if(multi){
    tip.textContent='Сверь объём и последние 4 цифры кода.';
    el.setAttribute('role','group');el.setAttribute('aria-label',shown.name+', '+shown.cat);
    el.innerHTML='<div class="code-heading">'+art+'<span class="grow">'+label+'<small>'+cat+'</small></span></div>';
    el.firstChild.append(preview)
   }else el.append(preview)
   let group;
   for(const [index,row] of rows.entries()){
    const button=document.createElement('button');
    button.dataset.code=row.code;
    const number=digits(row.code);
    const size=packageVolume(row.ml);
    const detail=[row.country,row.status].filter(Boolean).join(' · ');
    const info=editionTag([!multi&&size,row.country,row.status].filter(Boolean).join(' · '));
    const volume='<span class="volume">'+(size||'Объём не указан')+info+'</span>';
    button.innerHTML=(multi?volume+number:art+'<span class="grow">'+label+'<small>'+cat+'</small>'+info+number+'</span>')+barsIcon;
    button.setAttribute('aria-label',[shown.name,shown.cat,size,detail,row.code].filter(Boolean).join(', ')+'. Сканировать код');
    if(size&&(rows[index-1]?.ml===row.ml||rows[index+1]?.ml===row.ml)){
     if(rows[index-1]?.ml!==row.ml){
      group=document.createElement('div');group.className='same-volume';
      group.setAttribute('role','group');group.setAttribute('aria-label',size);
      group.innerHTML='<span class="volume">'+size+'</span>';
      el.append(group)
     }
     button.innerHTML=(info?'<span>'+info+number+'</span>':number)+barsIcon;
     group.append(button)
    }else el.append(button)
   }
   if(api.ownDrink(shown)){
    const own=document.createElement('button');
    own.className='edit-own';own.textContent='Изменить мою оценку';
    own.onclick=()=>edit(shown,rows[0]);
    el.append(own)
   }
   if(focus){
    const code=focus.dataset.code;
    const target=code?el.querySelector('[data-code="'+CSS.escape(code)+'"]'):preview;
    target?.focus({preventScroll:true})
   }
  }
  list.append(batch)
 }
 let returning=saved?.code?saved:null;
 function showPage({data}){
  if(data.id!==serial||!dialog.open)return;
  if(data.error)return failed();
  list.removeAttribute('aria-busy');
  if(data.brands){brands=data.brands;tune.disabled=false}
  const filtered=cat.value||ru.getAttribute('aria-pressed')==='true'||Object.values(constraints).some(Boolean);
  status.textContent=data.total?(input.value.trim()||filtered?'Найдено · ':'В поиске · ')+countCodes(data.total):'Совпадений нет';
  if(!data.offset){
   appear?.cancel();
   groups.clear();products.clear();tip.textContent=hint;
   list.replaceChildren();list.scrollTop=0;
   if(data.id===filterChange)appear=tween(list,[{opacity:.6,transform:shift(0,3)},{opacity:1,transform:'none'}],175)
  }
  const notes=data.preparations;
  if(data.references?.length){
   const ref=document.createElement('details');ref.className='preparations';
   ref.open=!data.total;
   ref.innerHTML='<summary>Ждём штрихкод · '+data.references.length+chevron+'</summary>'+
    '<p>Эти вкусы можно будет оценить после проверки упаковки. Для медалей они не нужны.</p>'+
    data.references.map(name=>'<div class="reference">'+esc(name)+'</div>').join('');
   list.append(ref);
   if(!data.total){
    status.textContent='Нашли в справочнике вкусов';
    list.insertAdjacentHTML('beforeend','<button data-scan>Сканировать упаковку</button>');
    return
   }
  }
  function showReference(){
   if(!notes?.length)return;
   const box=document.createElement('details');box.className='preparations';
   box.open=!!input.value.trim()&&!data.total;
   box.innerHTML='<summary>Растворимый цикорий · '+notes.length+chevron+'</summary>'+
    '<p>Эти смеси нужно разводить. В рейтинг входят только готовые напитки.</p>'+
    notes.map(item=>'<div class="reference">'+esc(item.name)+digits(item.code)+'</div>').join('');
   list.append(box)
  }
  if(!data.total){
   if(data.world){
    status.textContent='В подборке РФ совпадений нет';
    list.innerHTML='<div class="empty-market">'+(cat.value?categoryStill(cat.value):'')+
     '<p>Во всём каталоге '+countCodes(data.world)+' по этому запросу.</p>'+
     '<button data-world>Показать все страны</button></div>';
    showReference();
    list.insertAdjacentHTML('beforeend','<button data-scan>Сканировать упаковку</button>');
    return
   }
   if(notes?.length){
    status.textContent='Нашли цикорий для приготовления';
    showReference();
    list.insertAdjacentHTML('beforeend','<button data-scan>Сканировать другую упаковку</button>');
    return
   }
   list.innerHTML=(filtered?'<p>Попробуй тот же запрос без фильтров.</p><button data-unfilter>Сбросить фильтры</button>':
    '<p>Проверь название или отсканируй код. Если напитка ещё нет, его можно предложить для каталога.</p>')+
    '<button data-scan>Сканировать упаковку</button>';
   if(!filtered)brandResult(data);
   return
  }
  brandResult(data);
  addResults(data.items);
  showReference();
  const next=data.offset+data.items.length;
  if(returning&&next>data.offset&&next<Math.min(returning.count,data.total)){request(next);return}
  if(next<data.total){
   const more=document.createElement('button');more.textContent='Показать ещё';
   more.onclick=()=>{if(data.id===serial){more.remove();request(next)}};list.append(more)
  }
  if(returning){
   const row=returning.code&&list.querySelector('[data-code="'+CSS.escape(returning.code)+'"]');
   list.scrollTop=returning.top;
   if(row)row.focus({preventScroll:true});
   returning=null
  }
 }
 function request(offset=0,changed=false){
  clearTimeout(timer);
  // A native <summary> can expand even when the delegated click handler
  // ignores a stale result. Retire old references when switching filters.
  if(changed||returning&&input.value!==returning.text)returning=null;
  if(changed)list.querySelectorAll('details.preparations').forEach(el=>el.remove());
  list.setAttribute('aria-busy','true');
  if(changed)filterChange=serial+1;
  try{
   if(!worker){
    worker=takeIndex();
    worker.onmessage=e=>{showPage(e);positionFoot()};worker.onerror=failed
   }
   worker.postMessage({...constraints,id:++serial,query:input.value,cat:cat.value,ru:ru.getAttribute('aria-pressed')==='true',offset,additions});
   additions=undefined
  }catch{failed()}
 }
 list.onclick=e=>{
  if(list.hasAttribute('aria-busy')){e.preventDefault();return}
  const item=products.get(e.target.closest('[data-code]')?.dataset.code);
  if(item)return scan(item);
  if(e.target.closest('[data-world]')){
   ru.setAttribute('aria-pressed','false');request(0,true);
   ru.focus({preventScroll:true});return
  }
  if(e.target.closest('[data-unfilter]')){
   constraints={};describe();cat.value='';ru.setAttribute('aria-pressed','false');request(0,true);
   cat.focus({preventScroll:true})
  }
  if(e.target.closest('[data-scan]'))scan();
  if(e.target.closest('[data-retry]'))request()
 };
 input.oninput=()=>{
  historyUI.render();
  serial++;clearTimeout(timer);list.setAttribute('aria-busy','true');
  status.textContent='Ищем напитки…';
  timer=setTimeout(request,input.value.trim()?85:0)
 };
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.repeat){e.preventDefault();historyUI.save();input.blur();request()}};
 cat.onchange=()=>request(0,true);
 ru.onclick=()=>{ru.setAttribute('aria-pressed',String(ru.getAttribute('aria-pressed')!=='true'));request(0,true)};
 request();
 // Keep the bundled catalogue usable offline. Refresh new moderated codes
 // once per opening, never on every keystroke or application start.
 if(me!=='preview'&&api.catalogueAction)api.catalogueAction({op:'catalogue_additions'}).then(({items})=>{
  if(!dialog.open||!Array.isArray(items)||!items.length)return;
  // A late refresh must not take the reader back to the first package.
  if(!returning&&!list.hasAttribute('aria-busy')&&products.size){
   const active=document.activeElement;
   returning={text:input.value,top:list.scrollTop,count:products.size,
    code:list.contains(active)?active.dataset.code:null}
  }
  additions=items;request()
 }).catch(()=>{})
}
