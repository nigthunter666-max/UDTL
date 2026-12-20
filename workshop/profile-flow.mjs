// The new look is live immediately. Only outgoing artwork is kept for the dissolve.
// No screen captures, cloned controls, IDs or interaction delays.
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const running=new Set();
const duration=280,easing='cubic-bezier(.29,.48,.21,1)';
function stop(){
 for(const effect of running)effect.cancel()
}
reduce.addEventListener('change',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});

function surface(style){
 const node=document.createElement('span');
 Object.assign(node.style,{
  position:'absolute',inset:'0',borderRadius:style.borderRadius,
  backgroundColor:style.backgroundColor,backgroundImage:style.backgroundImage,
  backgroundPosition:style.backgroundPosition,backgroundSize:style.backgroundSize,backgroundRepeat:style.backgroundRepeat,
  maskImage:style.maskImage,maskPosition:style.maskPosition,maskSize:style.maskSize,maskRepeat:style.maskRepeat,
  opacity:style.opacity,filter:style.filter,boxShadow:style.boxShadow
 });
 return node
}
function accent(node,side){
 const style=getComputedStyle(node,side);
 if(style.content==='none'||style.display==='none')return;
 const mark=surface(style);
 mark.style.inset=style.inset;
 return mark
}
// Freeze the illustration and its masks, including the tint under the profile.
function backdrop(host){
 const copy=surface(getComputedStyle(host));
 const before=accent(host,'::before');
 if(before)copy.append(before);
 for(const part of host.querySelectorAll(':scope > .p19-sky,:scope > .p19-depth,:scope > .art1100,:scope > .look-scene')){
  const section=part.matches('.p19-sky,.p19-depth');
  const box=section?surface(getComputedStyle(part)):copy;
  if(section){
   Object.assign(box.style,{top:part.offsetTop+'px',height:part.offsetHeight+'px',bottom:'auto',overflow:'hidden'});
   copy.append(box)
  }
  const art=section?part.querySelector('.art1100,.look-scene'):part;
  if(!art)continue;
  const css=getComputedStyle(art);
  if(art.matches('.art1100')){
   const ink=surface(css);
   ink.style.transform=css.transform;
   ink.style.inset=css.inset;
   ink.style.width=css.width;
   ink.style.marginInline='auto';
   for(const side of ['::before','::after']){
    const mark=accent(art,side);
    if(mark)ink.append(mark)
   }
   box.append(ink)
  }else{
   const lines=art.cloneNode(true);
   lines.removeAttribute('class');
   Object.assign(lines.style,{position:'absolute',inset:'0',color:css.color,opacity:css.opacity,width:css.width,height:css.height});
   box.append(lines)
  }
  if(section){
   const shade=accent(part,'::after');
   if(shade)box.append(shade)
  }
 }
 return {host,copy,kind:'sky'}
}
function inset(node,style){
 Object.assign(style,{left:node.offsetLeft+'px',top:node.offsetTop+'px',right:'auto',bottom:'auto',
  width:node.offsetWidth+'px',height:node.offsetHeight+'px'})
}
function portrait(frame){
 const face=frame.matches('.avatar')?frame:frame.querySelector('.avatar,#preview');
 const host=frame.offsetParent;
 if(!face||!host)return;
 const copy=surface(getComputedStyle(frame));
 inset(frame,copy.style);
 const rim=accent(frame,'::before'),css=getComputedStyle(face);
 const tile=face===frame?copy:surface(css);
 if(tile!==copy){inset(face,tile.style);copy.append(tile)}
 Object.assign(tile.style,{display:'grid',placeItems:'center',color:css.color,font:css.font,lineHeight:css.lineHeight});
 const picture=face.matches('img')?face:face.querySelector('img,.camera-art');
 if(picture){
  const photo=picture.cloneNode(true);
  photo.removeAttribute('class');
  photo.removeAttribute('id');
  // The original camera icon remains mounted and owns its SVG paint servers.
  photo.querySelector('defs')?.remove();
  Object.assign(photo.style,{width:picture.matches('img')?'100%':'75%',height:picture.matches('img')?'100%':'auto',
   objectFit:'cover',borderRadius:getComputedStyle(picture).borderRadius});
  tile.append(photo)
 }else tile.textContent=face.textContent;
 if(rim)copy.append(rim);
 return {host,copy,kind:'rim'}
}
function badge(cup){
 const host=cup.offsetParent,img=cup.matches('img')?cup:cup.querySelector('img');
 if(!host||!img)return;
 const copy=document.createElement('span');
 copy.style.position='absolute';
 inset(cup,copy.style);
 copy.style.background='center / contain no-repeat url("'+img.src+'")';
 return {host,copy,kind:'cup'}
}

function dissolve({host,copy,kind}){
 if(!host.isConnected)return;
 const wave=kind==='sky';
 const layer=wave?document.createElement('span'):copy;
 layer.className='flow190 flow-'+kind;
 layer.setAttribute('aria-hidden','true');
 layer.inert=true;
 // Insert below still-fading layers. Retaps retain their current opacity and
 // remaining time. Coalesce changes made before the browser paints a frame.
 const layers=host.querySelectorAll(':scope > .flow-'+kind);
 if(layers.length&&!(layers[0].getAnimations()[0]?.currentTime>0))return;
 if(layers.length>=3)layers[layers.length-1].remove();
 host.insertBefore(layer,layers[0]||null);
 const timing={duration,easing,fill:'forwards'};
 // A feathered, curved edge travels up. Counter-move the image inside the
 // double-height mask so only its edge moves, without repainting a gradient.
 if(wave){
  layer.append(copy);
  copy.style.height='50%';
  copy.style.overflow='hidden';
  copy.animate([{transform:'none'},{transform:'translateY(150%) scale(1.025)'}],timing)
 }
 const end=wave?'translateY(-76%)':kind==='cup'?'translateY(-4px) scale(.93)':'none';
 const frames=[{opacity:1,transform:'none'},{opacity:0,transform:end}];
 if(wave)frames.splice(1,0,{opacity:.94,offset:.58});
 const effect=layer.animate(frames,timing);
 running.add(effect);
 effect.onfinish=effect.oncancel=()=>{layer.remove();running.delete(effect)}
}

export function changeLook({scene,frame,cup},paint,motion=true){
 if(!motion||reduce.matches||document.hidden||!Element.prototype.animate){
  stop();
  return paint()
 }
 const layers=[scene&&backdrop(scene),frame&&portrait(frame),cup&&badge(cup)];
 paint();
 for(const layer of layers)if(layer)dissolve(layer)
}
