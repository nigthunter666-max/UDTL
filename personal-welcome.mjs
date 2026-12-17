// The same sky and shells are used by the full-screen greeting and its miniature.
const {sin,cos,PI,exp}=Math,turn=PI*2;
const unit=x=>Math.max(0,Math.min(1,x));
const gold='#ffae32',pink='#ff497c',blue='#23ceff',violet='#ac7cff';
const night='#050d2b',duration=4.6;
function ramp(g,...colors){
 colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
 return g
}
function disc(c,x,y,r,color){
 c.beginPath();c.arc(x,y,r,0,turn);c.fillStyle=color;c.fill()
}
function glow(c,x,y,r,color){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,color+'c0');g.addColorStop(.24,color+'52');g.addColorStop(1,color+'00');
 c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}
function star(c,x,y,r,color='#fff9da'){
 c.beginPath();
 for(let i=0;i<4;i++){
  const a=i*PI/2;
  c.lineTo(x+r*cos(a)*.78,y+r*sin(a));
  c.quadraticCurveTo(x,y,x-r*sin(a)*.78,y+r*cos(a))
 }
 c.fillStyle=color;c.fill()
}
// Fixed spray directions keep the same trajectories across frame rates and resizes.
const sparks=Array.from({length:128},(_,i)=>{
 const a=i*2.39996,r=Math.sqrt(1-(i*43%127/127)**2)*(.91+.09*sin(i*123));
 return {dx:r*cos(a),dy:r*sin(a),life:.95+.62*r+.23*sin(77*i),phase:i*31}
});
function burst(c,x,y,r,color,t,mini=false){
 if(t<0||t>1.8||!c.globalAlpha)return;
 c.save();c.translate(x,y);
 c.globalCompositeOperation='lighter';
 const power=c.globalAlpha;
 c.globalAlpha=power*(.35*unit(1.2-t)+.65*exp(-t*9));
 glow(c,0,0,r*.95,color);
 const radius=age=>r*(1-exp(-age*3.1));
 const tail=Math.max(0,t-.11-.22*t),reach=radius(t),base=radius(tail);
 const drop=r*.19*t*t,fall=r*.19*tail*tail;
 c.lineCap='round';
 const count=mini?32:sparks.length;
 for(let i=0;i<count;i++){
  const {dx,dy,life,phase}=sparks[i],fade=unit((life-t)*1.8);
  if(!fade)continue;
  const px=dx*reach,py=dy*reach+drop;
  c.globalAlpha=power*fade*(.55+.38*sin(phase+t*9));
  c.strokeStyle=color;c.lineWidth=mini?1.1:1.7;
  c.beginPath();c.moveTo(dx*base,dy*base+fall);
  c.quadraticCurveTo(dx*(base+reach)*.5,dy*(base+reach)*.5+fall,px,py);c.stroke();
  c.globalAlpha=power*fade;
  c.fillStyle=i%3?'#fff5cd':color;
  const s=mini?1.05:1.55+.7*sin(phase+t*12);
  c.fillRect(px-s*.5,py-s*.5,s,s);
  if(!mini&&i%3===0){
   c.globalAlpha*=.6;
   c.fillRect(dx*base,dy*base+fall,1,1);
   c.fillRect(dx*(base*.4+reach*.6),dy*(base*.4+reach*.6)+fall*.6+drop*.4,1,1)
  }
  if(i%8===0){
   glow(c,px,py,mini?3:7,color);
   if(!mini)star(c,px,py,s*1.9)
  }
 }
 c.restore()
}
function sky(c,w,h){
 c.fillStyle=ramp(c.createLinearGradient(0,0,0,h),night,'#101d56','#332365','#a05484');
 c.fillRect(0,0,w,h);
 c.save();c.globalAlpha=.5;
 glow(c,w*.17,h*.48,h*.65,'#143ea3');
 glow(c,w*.72,h*.42,h*.46,'#612495');
 c.restore();
 for(let i=0;i<240;i++){
  const x=(.5+.5*sin(i*2341.75))*w,y=(i*163%241)/241*h;
  if(i%14===0)star(c,x,y,1.8+(i%5)*.51);
  else disc(c,x,y,.35+(i%7)*.09,i%2?'#ffffff82':'#89cdff99')
 }
}
function hills(c,w,h){
 for(let i=0;i<3;i++){
  c.beginPath();c.moveTo(0,h);
  for(let x=0;x<=w+3;x+=3){
   const f=x/w,a=12*f+i*7;
   const ridge=.047+.021*sin(a)+.008*sin(3*a)+.002*sin(17*a)+.001*sin(x);
   c.lineTo(x,h-h*(ridge*(1.9-i*.46)*(.4+Math.abs(f-.5)*1.5)))
  }
  c.lineTo(w,h);c.fillStyle=['#492c68','#211c49','#0d1533'][i];c.fill()
 }
}
// Draw the reflective metal lettering at its final size once, then animate the plate.
function title(scale){
 const canvas=document.createElement('canvas');
 canvas.width=390*scale;canvas.height=262*scale;
 const c=canvas.getContext('2d');
 c.scale(scale,scale);c.translate(195,0);c.lineJoin='round';
 c.textAlign='center';c.font='1000 100px system-ui, sans-serif';
 function line(word,y,width,height,colors,edge){
  c.letterSpacing=word.length===5?'9px':'5px';
  const m=c.measureText(word);
  c.save();c.translate(0,y);
  c.scale(width/m.width,height/(m.actualBoundingBoxAscent||74));
  c.strokeStyle='#0a133f';c.lineWidth=12;
  c.strokeText(word,0,5);c.strokeText(word,0,0);
  c.strokeStyle=edge;c.lineWidth=4;c.strokeText(word,0,5);
  c.fillStyle=ramp(c.createLinearGradient(0,-75,0,0),...colors);
  c.lineWidth=2;c.strokeStyle=colors[0];c.strokeText(word,0,0);c.fillText(word,0,0);
  c.restore()
 }
 glow(c,0,48,48,'#ed803c');
 const metal=ramp(c.createLinearGradient(0,14,0,74),'#fffacf','#ffca44','#ff9424','#ffe76c');
 const crown=new Path2D('M-42 28 L-19 42 L0 15 L19 42 L42 28 L33 61 Q0 55 -33 61Z M-32 66 Q0 60 32 66 L31 72 Q0 68 -31 72Z');
 c.fillStyle=metal;c.fill(crown);c.lineWidth=1.6;c.strokeStyle='#fff4a8';c.stroke(crown);
 for(const x of [-43,0,43])disc(c,x,x?26:13,4.4,'#ffe997');
 const jewel=new Path2D('M0 33 L8 43 L0 54 L-8 43Z');
 c.fillStyle=ramp(c.createLinearGradient(-7,38,7,48),'#e0fffe','#35d8ff','#1262d9');
 c.fill(jewel);c.stroke(jewel);
 line('ЗАХАР',154,300,66,['#ffffff','#ffffff','#badaff','#f4faff'],'#497ad4');
 line('РЕСПЕКТ',219,339,49,['#fffbd4','#ffed83','#ffbe32','#ffe776'],'#c85812');
 for(const d of [-1,1]){
  star(c,d*66,50,5);star(c,d*83,40,2.6);
  const beam=c.createLinearGradient(d*15,0,d*110,0);
  beam.addColorStop(0,'#ffdb68');beam.addColorStop(1,'#ffdb6800');
  c.fillStyle=beam;c.fillRect(d*15,245,d*95,1.5)
 }
 star(c,0,246,9,'#ffdf67');
 return canvas
}

// Time, position relative to the sky, radius and colour of each shell.
const shells=[
 [.23,.25,.23,104,gold],[.48,.78,.31,98,pink],[.79,.58,.14,80,blue],
 [1.01,.14,.81,88,blue],[1.27,.85,.77,94,gold],[1.73,.46,.25,118,violet],
 [2.03,.86,.19,88,blue],[2.25,.04,.37,106,pink],[2.66,.35,.79,82,gold],
 [2.91,.73,.75,109,pink],[3.16,.52,.18,111,gold],[3.41,.12,.27,85,blue],
 [3.58,.91,.32,106,violet]
];
function rocket(c,x,y,ground,color,t){
 const p=1+t/.51;
 if(p<0)return;
 const head=ground+(y-ground)*(1-(1-p)**2);
 const trail=c.createLinearGradient(0,head,0,head+90);
 trail.addColorStop(0,'#fffada');trail.addColorStop(.15,color);trail.addColorStop(1,color+'00');
 c.fillStyle=trail;c.fillRect(x-1,head,2,90);glow(c,x,head,14,color);star(c,x,head,5)
}
function scene(canvas){
 const c=canvas.getContext('2d',{alpha:false});
 const scale=Math.min(2.5,devicePixelRatio,Math.sqrt(1700000/(canvas.clientWidth*canvas.clientHeight)));
 canvas.width=Math.round(canvas.clientWidth*scale);canvas.height=Math.round(canvas.clientHeight*scale);
 const {width,height}=canvas,s=Math.min(width/390,height/540);
 const w=width/s,h=height/s,horizon=Math.round(height*.84),ground=horizon/s;
 const backdrop=document.createElement('canvas');
 backdrop.width=width;backdrop.height=horizon;
 const bg=backdrop.getContext('2d');bg.scale(s,s);sky(bg,w,ground);
 const plate=title(Math.max(2,s));
 // Read back a single small texture. Copying a canvas onto itself for each
 // ripple forces a full-size snapshot per strip on some mobile browsers.
 const lake=document.createElement('canvas');
 lake.width=Math.ceil(width/2);lake.height=height-horizon;
 const reflection=lake.getContext('2d',{alpha:false});
 const water=ramp(c.createLinearGradient(0,horizon,0,height),'#874d86','#242055','#071534');
 return t=>{
  c.drawImage(backdrop,0,0);
  c.save();c.scale(s,s);
  for(const [when,x,y,r,color] of shells){
   const age=t-when;
   if(age<0)rocket(c,x*w,y*ground,ground,color,age);
   else burst(c,x*w,y*ground,r,color,age)
  }
  hills(c,w,ground);
  c.restore();
  // Mirror the bright trails in irregular, gently shifting bands on the lake.
  reflection.drawImage(canvas,0,0,width,horizon,0,0,lake.width,lake.height);
  c.fillStyle=water;c.fillRect(0,horizon,width,height-horizon);
  c.globalAlpha=.48;
  for(let y=horizon;y<height;){
   const p=(y-horizon)/(height-horizon),dy=Math.ceil(s*(.55+p*1.6));
   const shift=s*(1+9*p)*sin(y*35+t*3);
   c.drawImage(lake,0,Math.max(0,height-y-dy),lake.width,dy,shift-12*s,y,width+24*s,dy);
   y+=dy
  }
  c.globalAlpha=1;
  c.save();c.scale(s,s);c.translate(w/2,h*.492);
  const a=unit((t-.18)/.55),pop=1+2.7*(a-1)**3+1.7*(a-1)**2;
  c.globalAlpha=unit(a*2.7);
  const z=.62+.38*pop;
  c.scale(z,z);c.drawImage(plate,-195,-131,390,262);
  for(const [x,y,phase] of [[-125,-38,0],[96,46,2],[36,-103,4],[-154,83,5]]){
   const strength=unit(sin(4*t+phase))**3;
   if(strength){glow(c,x,y,18*strength,'#fff2a1');star(c,x,y,12*strength,'#fff')}
  }
  c.restore()
 }
}

export function showWelcome(app,theme,finished){
 const layer=document.createElement('button'),canvas=document.createElement('canvas');
 layer.type='button';layer.id='personal-welcome';
 layer.setAttribute('aria-label','ЗАХАР РЕСПЕКТ. Закрыть');
 layer.style.cssText='position:fixed;inset:calc(0px - var(--safe-top,0px)) 0 0;z-index:10000;width:100%;height:auto;margin:0;padding:0;border:0;border-radius:0;overflow:hidden;background:#050d2b;color:#ffe27d;font:bold 9vmin system-ui;transform:none;transition:none;touch-action:manipulation';
 layer.textContent='ЗАХАР РЕСПЕКТ';
 canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
 canvas.setAttribute('aria-hidden','true');
 layer.append(canvas);
 const reduce=matchMedia('(prefers-reduced-motion: reduce)'),controller=new AbortController();
 const {signal}=controller,start=performance.now(),previous=app.inert;
 let draw,raf;
 function close(){
  if(signal.aborted)return;
  controller.abort();cancelAnimationFrame(raf);clearTimeout(timer);
  layer.remove();canvas.width=canvas.height=1;
  app.inert=previous;theme.tint('');finished()
 }
 function paint(){
  cancelAnimationFrame(raf);
  const t=(performance.now()-start)/1000;
  if(t>=duration||document.hidden||!app.isConnected){close();return}
  try{
   draw(reduce.matches?1.13:t);
   layer.style.opacity=reduce.matches?'1':String(unit((duration-t)/.4));
   if(!reduce.matches)raf=requestAnimationFrame(paint)
  }catch{canvas.remove()}
 }
 function resize(){
  try{draw=scene(canvas);paint()}catch{canvas.remove()}
 }
 const timer=setTimeout(close,duration*1000);
 layer.onclick=close;
 window.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close()}},{signal});
 window.addEventListener('resize',resize,{signal});
 window.addEventListener('pagehide',close,{signal});
 document.addEventListener('visibilitychange',close,{signal});
 reduce.addEventListener?.('change',paint,{signal});
 document.body.append(layer);app.inert=true;theme.tint(night);
 layer.focus({preventScroll:true});resize();
 return close
}

// This module is requested for one account only. Like the theme, its preference
// belongs to this browser. In private browsing keep the choice for this visit.
const key='udtl-welcome-fireworks-v1';
let preference;
export function enabled(){
 if(preference!==undefined)return preference;
 try{return localStorage.getItem(key)!=='off'}catch{return true}
}
export function setting(){
 return '<button type="button" class="surface" id="welcome-setting" role="switch" aria-checked="'+enabled()+'" aria-label="Салют при входе на этом устройстве">'+
  '<span>Салют при входе<small>На этом устройстве</small></span>'+
  '<span class="theme-landscape" aria-hidden="true"><canvas width="360" height="132"></canvas></span></button>'
}
function miniature(c,p){
 c.save();c.scale(3,3);
 c.fillStyle=ramp(c.createLinearGradient(0,0,0,44),night,'#213972','#97b4ed');
 c.fillRect(0,0,120,44);
 c.globalAlpha=p;
 c.fillStyle=ramp(c.createLinearGradient(0,0,0,44),'#26175e','#763597','#ff9477');
 c.fillRect(0,0,120,44);
 c.globalAlpha=1;
 for(const [x,y] of [[11,19],[38,6],[55,17],[72,10],[85,26],[103,9],[108,21]])star(c,x,y,1.8);
 c.globalAlpha=p;
 burst(c,26,18,19,gold,p*.53,true);
 burst(c,52,10,11,blue,p*.46,true);
 burst(c,69,25,15,pink,p*.42,true);
 c.globalAlpha=1;
 hills(c,120,41);
 c.fillStyle='#192559';c.fillRect(0,41,120,3);
 c.translate(22+76*p,22);
 c.shadowColor='#080a3d99';c.shadowBlur=12;c.shadowOffsetY=3;
 disc(c,0,0,18,'#fff');c.shadowColor='transparent';
 disc(c,0,0,16.7,ramp(c.createLinearGradient(0,-17,0,17),'#f8feff','#94bfff'));
 c.rotate(p*PI*.5);
 c.globalAlpha=1-p;
 c.fillStyle='#395795';
 c.fill(new Path2D('M-3 -10 A10.5 10.5 0 1 0 10 3 A10.5 10.5 0 0 1 -3 -10'));
 star(c,4,-5,4,'#395795');
 c.globalAlpha=p;
 disc(c,0,0,16.7,ramp(c.createLinearGradient(0,-16,0,16),'#fffbb0','#ffc62e','#ff8212'));
 star(c,0,0,13,'#fff');star(c,7,-6,3,'#fff');
 c.restore()
}
export function bindSwitch(button,toast){
 const canvas=button.querySelector('canvas'),c=canvas.getContext('2d');
 const track=canvas.parentElement;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let position=Number(enabled()),drag,raf;
 function draw(p){
  position=p;
  if(c&&typeof Path2D!=='undefined')miniature(c,p);
  else track.textContent=enabled()?'Включён':'Выключен'
 }
 function settle(){
  cancelAnimationFrame(raf);
  const from=position,to=Number(enabled()),start=performance.now();
  function tick(){
   const p=unit((performance.now()-start)/460);
   if(p===1||reduce.matches||!button.isConnected||from===to){draw(to);return}
   draw(from+(to-from)*p*p*(3-2*p));
   raf=requestAnimationFrame(tick)
  }
  tick()
 }
 function choose(value){
  if(value!==enabled()){
   preference=value;
   try{localStorage.setItem(key,value?'on':'off')}
   catch{toast('Не удалось сохранить настройку. Она действует до перезагрузки.')}
   button.setAttribute('aria-checked',String(value))
  }
  settle()
 }
 button.onclick=e=>{if(!e.detail)choose(!enabled())};
 button.onkeydown=e=>{
  if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
   e.preventDefault();choose(e.key==='End'||e.key==='ArrowRight')
  }
 };
 button.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||drag)return;
  button.setPointerCapture(e.pointerId);
  cancelAnimationFrame(raf);
  const {width}=track.getBoundingClientRect();
  drag={id:e.pointerId,x:e.clientX,from:position,travel:width*76/120}
 };
 button.onpointermove=e=>{
  if(e.pointerId!==drag?.id)return;
  const dx=e.clientX-drag.x;
  if(!drag.moved&&Math.abs(dx)<5)return;
  drag.moved=true;
  draw(unit(drag.from+dx/drag.travel))
 };
 button.onpointerup=e=>{
  if(e.pointerId!==drag?.id)return;
  const next=drag.moved?position>=.5:!enabled();
  drag=null;choose(next)
 };
 button.onpointercancel=button.onlostpointercapture=e=>{
  if(e.pointerId===drag?.id){drag=null;settle()}
 };
 draw(position)
}
