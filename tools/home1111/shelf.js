// The same shelf handles catalogue covers, transparent artwork and photos.
// Packaging is optional. It can change the light and tilt, never the crop.
function createShelf1111({front,pack,bubbles,colour}){
 const limit=7;
 let selected=new URLSearchParams(location.search).get('drink');
 const key=d=>d.post?.sampleKey||d.post?.catalogueCode||drinkKey(d.cat,d.id);
 const kinds=['bottle','carton','cup','dairy','pouch','can'];
 function kindOf(d){
  const hint=d.post?.packaging||d.packaging;
  if(kinds.includes(hint))return hint;
  const name=d.name.toLowerCase();
  if(/дой.?пак|пауч|пакетик/.test(name))return 'pouch';
  if(/картон|тетрапак|пачк/.test(name))return 'carton';
  if(/стакан/.test(name))return 'cup';
  if(/бутыл|пэт/.test(name))return 'bottle';
  if(/банка|ж\/б/.test(name))return 'can';
  if(['Молочные коктейли','Молоко','Кисломолочные напитки'].includes(d.cat))return 'dairy';
  return 'auto'
 }
 function markup(rows){
  const items=rows.slice(0,limit);
  const title=glyph('M5 12h14m-6-6 6 6-6 6');
  const placeholder=glyph('M12 2C10 6 4.5 11 4.5 15A7.5 7.5 0 0 0 19.5 15C19.5 11 14 6 12 2ZM8 15q0 3 3 3');
  const slides=items.map(({d,reason},i)=>{
   const f=front(d),kind=kindOf(d);
   // Only the original OFF file may use its prepared can artwork.
   const prepared=f&&d.post?.catalogueCode===f[0]&&kind==='can';
   const image=prepared?pack(d):d.cover?img(d.cover,'h11-source'):'';
   const parts=d.name.match(/^([A-Za-z][A-Za-z0-9.-]{1,11})\s+(.+)$/u);
   const name=f?f[1]:parts?parts[1]:d.name;
   const variant=f?f[2]:parts?.[2];
   const fizzy=kind==='can'||d.cat==='Газированные напитки'||d.cat==='Вода';
   return `<button type="button" class="h11-slide" data-product="${i}" data-drink="${esc(key(d))}" data-kind="${kind}"
       style="${colour(d)}" aria-label="${i+1} из ${items.length}. ${esc(d.name)}. ${esc(reason)}. О напитке">
     <span class="h11-pack" aria-hidden="true">${fizzy?bubbles():''}
      <span class="h11-empty">${placeholder}</span>
      <span class="h11-asset">${image}</span></span>
     <span class="h11-text"><strong class="${name.length>10?'long':''}">${esc(name)}</strong>${variant?`<b>${esc(variant)}</b>`:''}
      <small>${esc(reason)}</small><span class="h11-link">О напитке ${title}</span></span></button>`
  }).join('');
  return `<div class="h11-showcase"><div class="choice-rail h11-scenes" aria-label="Рекомендации" role="group">${slides}</div>
   ${items.length>1?`<div class="h11-pages"><div aria-hidden="true">${items.map(()=>'<i></i>').join('')}</div>
    <button type="button" id="home-next" aria-label="Следующий напиток">${chevron}</button></div>`:''}</div>`
 }

 // Read only a tiny, local thumbnail. Ignore neutral pixels and weight
 // saturated label colours above white lettering, reflections and shadows.
 function analyse(image){
  const n=48,canvas=document.createElement('canvas');
  canvas.width=canvas.height=n;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,0,0,n,n);
  const data=ctx.getImageData(0,0,n,n).data;
  const weights=new Float32Array(24);
  // On phone photos a hand, table or shop sign often fills the edges.
  // A cutout already isolates the drink, so retain the entire label there.
  const opaque=[0,n-1,n*n-n,n*n-1].every(p=>data[p*4+3]===255);
  let left=n,top=n,right=0,bottom=0;
  for(let p=0;p<n*n;p++){
   const k=p*4,x=p%n,y=Math.floor(p/n);
   if(data[k+3]<28)continue;
   left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom);
   const r=data[k],g=data[k+1],b=data[k+2],hi=Math.max(r,g,b),delta=hi-Math.min(r,g,b);
   if(delta<22||hi<52)continue;
   const h=hi===r?(g-b)/delta:hi===g?(b-r)/delta+2:(r-g)/delta+4;
   const distance=((2*x+1)/n-1)**2+((2*y+1)/n-1)**2;
   weights[Math.round(h*4+24)%24]+=delta*data[k+3]/(opaque?(1+4*distance)**2:1)
  }
  if(left>right)return null;
  const best=Math.max(...weights);
  const hue=best?weights.indexOf(best)*15:null;
  // Include a transparent safety margin for highlights along the perimeter.
  const x=Math.max(0,left-1)/n,y=Math.max(0,top-1)/n;
  const w=Math.min(n,right+2)/n-x,h=Math.min(n,bottom+2)/n-y;
  return {x,y,w,h,hue,opaque}
 }
 function reveal(image){
  const slide=image.closest('.h11-slide');
  if(!slide?.isConnected||!image.naturalWidth)return;
  if(image.classList.contains('h11-source')){
   try{
    const box=analyse(image);
    if(!box)return;
    const {x,y,w,h,hue,opaque}=box;
    image.classList.toggle('h11-photo-frame',opaque);
    // Keep contain scaling. Align transparent margins without touching the
    // actual file or changing the aspect ratio, including wide photos.
    if(opaque)image.removeAttribute('style');
    else Object.assign(image.style,{left:-100*x/w+'%',top:-100*y/h+'%',width:100/w+'%',height:100/h+'%',
     objectPosition:`${100*(x+w/2)}% ${100*(y+h/2)}%`});
    if(hue!==null){
     const milk=slide.dataset.kind==='dairy';
     slide.style.setProperty('--lit',`hsl(${hue} 85% ${milk?'79%':'60%'})`);
     slide.style.setProperty('--base',`hsl(${hue} 72% 25%)`)
    }
   }catch{/* A restricted canvas still gets the intact photo and default palette. */}
  }
  slide.classList.add('pictured')
 }
 function bind(rail){
  const items=[...rail.children],dots=rail.parentNode.querySelectorAll('.h11-pages i');
  const start=Math.max(0,items.findIndex(el=>el.dataset.drink===selected));
  const next=$('home-next');
  let current=-1,target=null;
  function sync(){
   if(!rail.isConnected||!rail.clientWidth)return;
   const index=bound(Math.round(rail.scrollLeft/rail.clientWidth),0,items.length-1);
   if(target!==null&&Math.abs(rail.scrollLeft-target*rail.clientWidth)<1)target=null;
   if(index===current)return;
   current=index;selected=items[index].dataset.drink;
   items.forEach((el,i)=>el.classList.toggle('is-current',i===index));
   dots.forEach((el,i)=>el.classList.toggle('current',i===index))
  }
  rail.querySelectorAll('img').forEach(image=>{
   image.draggable=false;
   image.addEventListener('load',()=>reveal(image));
   image.addEventListener('error',()=>image.closest('.h11-slide').classList.remove('pictured'));
   if(image.complete&&image.naturalWidth)reveal(image)
  });
  rail.scrollLeft=start*rail.clientWidth;
  sync();rail.onscroll=sync;
  rail.onpointerdown=rail.onwheel=()=>{target=null};
  function move(delta,instant){
   target=((target??current)+delta+items.length)%items.length;
   const jump=Math.abs(target-current)>1;
   rail.scrollTo({left:rail.clientWidth*target,behavior:!instant&&!jump&&activeMotion()?'smooth':'instant'});
   sync()
  }
  if(next)next.onclick=e=>move(1,e.detail===0);
  rail.onkeydown=e=>{
   if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
   e.preventDefault();move(e.key==='ArrowRight'?1:-1,true);
   items[current].focus({preventScroll:true})
  }
 }
 return {markup,bind}
}
