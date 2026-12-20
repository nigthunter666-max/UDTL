import {beginStory,storyTime} from './cup-story.mjs?v=1.10.0-story';
// Apply the new selection synchronously. The artwork can keep moving after a tap.
// No screen captures, cloned controls, IDs or interaction delays.
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const running=new Set();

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
function track(effect){
 if(!effect)return;
 running.add(effect);
 const done=()=>running.delete(effect);
 effect.addEventListener('finish',done,{once:true});
 effect.addEventListener('cancel',done,{once:true})
}

function dissolve({host,copy,kind},duration){
 if(!host.isConnected)return;
 copy.className='flow190 flow-'+kind;
 copy.setAttribute('aria-hidden','true');
 copy.inert=true;
 const layers=host.querySelectorAll(':scope > .flow-'+kind);
 // An opaque layer already covers the previous target. Keep its current
 // timeline on rapid taps, instead of flashing an intermediate selection.
 if(layers.length&&Number(getComputedStyle(layers[0]).opacity)>.9)return;
 if(layers.length>=2)layers[layers.length-1].remove();
 host.insertBefore(copy,layers[0]||null);
 const frames=kind==='sky'?[
  {opacity:1,transform:'none'},
  {opacity:.88,transform:'scale(1.09)',offset:.21},
  {opacity:0,transform:'scale(1.28)',offset:.58},
  {opacity:0,transform:'scale(1.28)'}
 ]:[{opacity:1},{opacity:1,offset:.12},{opacity:0,offset:.76},{opacity:0}];
 const effect=copy.animate(frames,{duration,easing:'ease-in-out',fill:'forwards'});
 effect.onfinish=effect.oncancel=()=>copy.remove();
 track(effect)
}

export function changeLook({scene,frame,cup,level},paint,motion=true){
 if(!motion||reduce.matches||document.hidden||!Element.prototype.animate){
  stop();
  return paint()
 }
 const play=scene&&beginStory(scene,cup);
 const layers=[scene&&backdrop(scene),frame&&portrait(frame)];
 paint();
 const duration=storyTime(scene,cup);
 for(const layer of layers)if(layer)dissolve(layer,duration);
 if(play)track(play(level))
}
