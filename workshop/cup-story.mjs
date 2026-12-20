// Coordinates are in CSS pixels. The two orbiting shapes share a perimeter
// so e.g. a bean can unfold into a compass and then grow into an amethyst.
const {sin,cos,PI}=Math,turn=PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
function smooth(t,a,b){
 const v=Math.max(0,Math.min(1,(t-a)/(b-a)));
 return v*v*(3-2*v)
}
const circle=(x=1,y=1)=>Array.from({length:40},(_,i)=>[x*sin(i*turn/40),-y*cos(i*turn/40)]);
const star=(count,inner)=>Array.from({length:count*2},(_,i)=>{
 const a=i*PI/count,r=i%2?inner:1;
 return [sin(a)*r,-cos(a)*r]
});
const shapes={
 bean:circle(1,.68),foam:circle(),slice:circle(),pearl:circle(),planet:circle(),chrome:circle(),seal:circle(),
 glass:[[0,-1],[.89,-1],[1,-.8],[.77,.88],[.56,1],[-.56,1],[-.77,.88],[-1,-.8],[-.89,-1]],
 patch:[[0,-.52],[.82,-.52],[1,-.35],[1,.35],[.82,.52],[-.82,.52],[-1,.35],[-1,-.35],[-.82,-.52]],
 heart:[[0,-.43],[.37,-.82],[.8,-.72],[1,-.32],[.89,.1],[0,1],[-.89,.1],[-1,-.32],[-.8,-.72],[-.37,-.82]],
 drop:[[0,-1.22],[.58,-.34],[.79,.15],[.69,.55],[.42,.84],[0,.94],[-.42,.84],[-.69,.55],[-.79,.15],[-.58,-.34]],
 shard:[[0,-1.36],[.57,-.55],[.52,.68],[.03,1.22],[-.54,.66],[-.6,-.52]],
 tube:[[0,-1.28],[.28,-1.24],[.31,1.21],[0,1.28],[-.31,1.21],[-.28,-1.24]],
 jelly:[[0,-.94],[.34,-.88],[.62,-.72],[.84,-.46],[.95,-.18],[1,.18],[.79,.27],[.58,.2],[.39,.32],[.18,.24],[0,.35],[-.18,.24],[-.39,.32],[-.58,.2],[-.79,.27],[-1,.18],[-.95,-.18],[-.84,-.46],[-.62,-.72],[-.34,-.88]],
 peak:[[0,-1.08],[.38,-.14],[.68,-.59],[1.22,.65],[.55,.72],[0,.81],[-.57,.71],[-1.22,.65],[-.75,-.38],[-.53,-.18]],
 city:[[0,-.95],[.28,-.95],[.28,.07],[.44,.07],[.44,-.48],[.89,-.48],[.89,.81],[0,.81],[-.98,.81],[-.98,-.25],[-.71,-.25],[-.71,-.61],[-.38,-.61],[-.38,-.1],[-.19,-.1],[-.19,-.95]],
 point:star(8,.42),frost:star(6,.52),hex:star(3,.866),sapphire:star(8,.72),
 ruby:[[0,-.73],[.57,-.73],[1,-.2],[0,1],[-1,-.2],[-.57,-.73]],
 crown:[[0,-1],[.27,-.23],[.53,-.68],[.6,-.12],[1,-.48],[.75,.65],[0,.58],[-.75,.65],[-1,-.48],[-.6,-.12],[-.53,-.68],[-.27,-.23]]
};
const tokens='- bean patch bean heart slice seal foam drop chrome glass tube frost point shard hex planet ruby pearl sapphire crown'.split(' ');
const scenery={
 ocean:['drop','017cff:62ffff:001567'],sunset:['slice','f1795f:ffd7a3:69095a'],
 grove:['drop','11b095:6effdb:054b4f'],citrus:['slice','dfab2a:f2ff8a:5a7902'],
 peaks:['peak','699fde:c7e9ff:18216b'],deep:['jelly','039ac5:8effe4:01385e'],
 space:['planet','905bdc:ffb9e8:210948'],neon:['city','eb438a:ffbc70:230a53'],
 ice:['peak','409ddc:bffeff:10255c'],marble:['ruby','bd7c26:fff5ac:171008']
};
// Use the cover hues, including the red velvet behind the platinum crown.
const inks='- be6125:e49445:451a19 e79b45:ffe290:622916 e9943a:ffe7a4:5d281b ae5126:ffdc93:5c2518 ff610d:ffdb61:9c2c14 128de1:ffdc83:022966 00b8ed:94ffff:003c9d 017cff:62ffff:001567 915afc:53fcff:341277 199efa:bbffff:034886 277aff:adf7ff:05236c 6095fa:d6ffff:122957 3d70c3:c0e7ff:071f54 a64cff:ffb9ff:371161 575395:c0c0ff:100d33 a39cde:f6f4ff:211956 e80039:ffbf67:610227 c63162:fff4ec:460f31 1264fc:82faff:07144e e9224c:ffdf7b:2b0d45'.split(' ');
const rgb=hex=>hex.match(/../g).map(v=>parseInt(v,16));
const blend=(a,b,u)=>a.map((v,i)=>mix(v,b[i],u));
const color=(v,a=1)=>'rgba('+v.map(Math.round).join(',')+','+a+')';
function outline(key){
 const path=shapes[key],count=path.length;
 return Array.from({length:48},(_,i)=>{
  const t=i*count/48,j=Math.floor(t);
  return blend(path[j],path[(j+1)%count],t-j)
 })
}
function theme(n){
 const [key,palette]=scenery[n]||[tokens[n]||'drop',inks[n]||inks[8]];
 return {key,points:outline(key),colors:palette.split(':').map(rgb)}
}
export function themeOf(host){
 if(host.classList.contains('scene-level'))return Number(host.closest('[data-cup-finish]')?.dataset.cupFinish)||8;
 const name=[...host.classList].find(c=>c.startsWith('scene-'));
 return name?.slice(6)||'ocean'
}
function gradient(g,...stops){
 stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v));
 return g
}
function oval(c,x,y,w,h,paint){
 c.fillStyle=paint;c.beginPath();c.ellipse(x,y,w,h,0,0,turn);c.fill()
}
function glint(c,x,y,size,ink){
 c.save();c.translate(x,y);c.scale(size,size);
 c.fillStyle=ink;c.fill(new Path2D('M0 -1Q.08 -.08 .78 0Q.08 .08 0 1Q-.08 .08 -.78 0Q-.08 -.08 0 -1'));
 c.restore()
}
function detail(c,key){
 c.strokeStyle='#ffffffcf';c.lineWidth=.055;
 switch(key){
  case 'jelly':
   c.lineWidth=.025;
   c.stroke(new Path2D('M-.73 .32Q-.75-.31 0-.96Q.75-.31 .73 .32M-.25 .32Q-.3-.51 0-.96Q.3-.51 .25 .32'));
   c.stroke(new Path2D('M-1 .04Q0 .25 1 .04M-.76-.48Q-.55-.82-.09-.84'));break;
  case 'city':
   c.fillStyle='#ffdf9d';c.fillRect(-1,.71,2,.05);
   for(let j=0;j<7;j++)for(let i=0;i<8;i++){
    if((i+j*3)%4)c.fillRect(i*.25-.91,j*.19-.66,.115,.074)
   }
   break;
  case 'peak':
   c.fillStyle='#1024548c';c.fill(new Path2D('M0-1.08L.57 .74L0 .81ZM-.75-.38L-.35 .77L-.85 .74ZM.68-.59L1.22 .65L.64 .72Z'));
   c.fillStyle='#f0ffff';c.fill(new Path2D('M-.35-.39L.33-.56L0-1.08Z M-.98-.03L-.47-.19L-.76-.39Z M.35-.16L.9-.04L.67-.62Z'));break;
  case 'planet':
   c.rotate(-.29);c.lineWidth=.034;
   for(const y of [-.61,-.53,.03,.33,.41,.69]){
    c.beginPath();c.moveTo(-1,y);c.quadraticCurveTo(0,y+.14,1,y);c.stroke()
   }
   break;
  case 'bean':
   c.lineWidth=.13;c.strokeStyle='#41150f';
   c.stroke(new Path2D('M-1 .08C-.42-.54 .39 .44 1-.08'));
   break;
  case 'patch':
   c.setLineDash([.12,.09]);c.strokeRect(-.88,-.41,1.76,.82);
   c.fillStyle='#ffda8b';c.fillRect(-.34,-.42,.68,.84);break;
  case 'slice':case 'seal':
   c.beginPath();c.arc(0,0,.82,0,turn);c.stroke();
   if(key==='seal')c.stroke(new Path2D('M-.34-.23L-.24 .4H.24L.34-.23ZM.09-.12V-.5L.39-.63'));
   else for(let j=0;j<10;j++){c.rotate(PI/5);c.fillStyle='#fff5bc';c.fillRect(-.02,.1,.04,.68)}
   break;
  case 'tube':case 'glass':
   c.stroke(new Path2D(key==='tube'?'M-.19-1V.92M.17-1V1':'M-.81 .41V-.78H.43M-.47 .82H.67L.79-.38'));
   break;
  case 'crown':
   c.strokeStyle='#ffe292';c.lineWidth=.13;c.stroke(new Path2D('M-1-.3Q0 .2 1-.3M-.87 .37H.88'));
   oval(c,0,0,.19,.24,'#ff1541');break;
  default:
   if(['ruby','shard','point','hex','frost','sapphire'].includes(key)){
    c.fillStyle='#fff9';c.fill(new Path2D('M-1-.28L.18-.31L0-1.42Z M0 .98L.12-.32L1-.42Z'));
    c.fillStyle='#05143c7a';c.fill(new Path2D('M-.85-.4L0 1L-.31-.29Z M.17-.3L1-.46L.34-1Z'));
    c.stroke(new Path2D('M-.99-.35L.16-.3L0 1.17M.16-.3L.97-.42'))
   }else{
    c.stroke(new Path2D('M-.63 .08Q-.61-.47-.2-.63M.31 .73Q.69 .53 .73 .13'));
    oval(c,-.38,-.37,.14,.08,'#fffe')
   }
 }
}
function ornament(c,look,from,to,t,x,y,r,a){
 const [body,light,dark]=look.colors;
 c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);
 const p=new Path2D();
 for(const pt of look.points)p.lineTo(...pt);
 p.closePath();
 const prism=from==='chrome'||to==='chrome';
 c.fillStyle=gradient(c.createLinearGradient(-.5,-1,.49,1),'#fff',color(light),color(body),color(dark),prism?'#fa8bf8':color(light));
 c.fill(p);c.strokeStyle=color(light);c.lineWidth=.056;c.stroke(p);
 c.save();c.clip(p);
 for(const [key,alpha] of [[from,1-t],[to,t]]){
  if(alpha<.02)continue;
  c.save();c.globalAlpha*=alpha;detail(c,key);c.restore()
 }
 c.restore();
 if(from==='jelly'||to==='jelly'){
  c.save();c.globalAlpha*=from===to?1:from==='jelly'?1-t:t;
  c.strokeStyle=color(light);c.lineWidth=.033;
  for(let i=-3;i<=3;i++){
   const x=i*.215,bend=.24*sin(i*1.6+a*8);
   c.beginPath();c.moveTo(x,.23);c.bezierCurveTo(x+bend,.57,x-bend,.98,x+bend,1.28-.06*i*i);c.stroke()
  }
  c.restore()
 }
 if(from==='planet'||to==='planet'){
  c.globalAlpha*=from===to?1:from==='planet'?1-t:t;
  c.beginPath();c.ellipse(0,0,1.57,.29,-.32,0,turn);c.lineWidth=.1;c.strokeStyle='#ffffffdd';c.stroke()
 }
 c.restore()
}

// A stream curls around the cup. Split at the depth crossings so the
// rear arc disappears behind the vessel before coming into the foreground.
function stream(c,x,y,r,clock,amount,colors,front){
 const [body,light,dark]=colors;
 const trace=(s,edge)=>{
  const a=clock-s*4.68;
  const depth=sin(a),span=r*(1+.09*sin(2*a+clock));
  const thickness=(.019+.131*sin(PI*s)**.8)*r*amount*(1+depth*.26);
  return [x+cos(a)*(span+edge*thickness*.42),
   y+depth*span*.21+r*(.7*s-.37+.13*cos(a+.8))+edge*thickness*.48]
 };
 const paint=gradient(c.createLinearGradient(x-r,y-r*.25,x+r,y+r*.25),
  color(light),color(body),color(light),color(body),color(dark),color(light));
 const breaks=[0,1];
 for(let j=Math.floor(clock/PI);j*PI>clock-4.68;j--){
  const s=(clock-j*PI)/4.68;
  if(s>0)breaks.splice(-1,0,s)
 }
 for(let k=1;k<breaks.length;k++){
  const first=breaks[k-1],last=breaks[k];
  if((sin(clock-(first+last)*2.34)>0)!==front)continue;
  const count=Math.ceil(52*(last-first));
  function line(a,b,fill){
   c.beginPath();
   for(let j=0;j<=count;j++)c.lineTo(...trace(mix(first,last,j/count),a));
   for(let j=count;j>=0;j--)c.lineTo(...trace(mix(first,last,j/count),b));
   c.closePath();c.fillStyle=fill;c.fill()
  }
  line(-1,1,paint);line(-1,-.82,'#ffffffcd');line(-.55,-.37,'#ffffff78');
  line(.58,.94,color(dark,.5));line(.91,1,'#ffffffb0')
 }
}
const sequence=new WeakMap();
export function storyTime(scene,cup){
 return cup?1960:scene?scene.classList.contains('sample1100')?1680:1280:560
}
export function beginStory(host,cup){
 const bounds=host.getBoundingClientRect();
 const sky=host.querySelector(':scope > .p19-sky')||host;
 const cover=sky.getBoundingClientRect(),dock=cup?.getBoundingClientRect();
 if(!bounds.width||!cover.height||cover.bottom<0||cover.top>innerHeight)return;
 const previous=sequence.get(host);
 const initial=previous?.state;
 const source=Number(cup?.dataset.level)||themeOf(host);
 const flight=dock&&dock.top>=bounds.top&&dock.top<cover.bottom+24&&dock.width>8&&!cup.matches('.upgrading,.awaiting');
 const start=flight?{x:dock.left-bounds.left+dock.width/2,y:dock.top-bounds.top+dock.height/2,size:dock.width}:null;
 const w=host.clientWidth,h=sky.clientHeight;
 const height=Math.ceil(Math.min(host.clientHeight,Math.max(h,start?start.y+start.size*.58:0)));
 const canvas=document.createElement('canvas'),dpr=Math.min(devicePixelRatio||1,2,900/w);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(height*dpr);
 const c=canvas.getContext('2d');
 if(!c)return;
 canvas.className='flow190 '+(start?'flow-cup':'flow-material');
 canvas.setAttribute('aria-hidden','true');canvas.inert=true;
 canvas.style.height=height+'px';
 const from=initial?.look||theme(source),theta=initial?.theta??-.92;
 const lift0=initial?.lift||0,energy=initial?.energy||0,frac=initial?.frac||0;
 const dockNode=cup?.matches('img')?cup:cup?.parentElement;
 return level=>{
  const target=level||themeOf(host),to=theme(target);
  const badge=start&&(dockNode?.matches('img')?dockNode:dockNode?.querySelector('.level-cup'));
  const hero=badge&&!badge.matches('.upgrading,.awaiting')&&source<=20&&target<=20;
  const fitting=host.classList.contains('sample1100');
  const span=storyTime(host,cup);
  // Stagger the body, lid, straw, inlay and gems. A retap starts with
  // the exact feature values of the last painted frame, even in reverse.
  const pose=new Map(),initialPose=initial?.pose;
  const activity={};
  if(previous)previous.end();
  host.append(canvas);
  if(hero)badge.classList.add('in-flight190');
  const clock=canvas.animate([{opacity:1},{opacity:1}],{duration:span,fill:'forwards'});
  let raf,last;
  function end(){
   cancelAnimationFrame(raf);
   clock.onfinish=clock.oncancel=null;
   clock.cancel();canvas.remove();
   if(sequence.get(host)===activity){
    sequence.delete(host);
    if(hero)badge.classList.remove('in-flight190')
   }
  }
  activity.end=end;
  sequence.set(host,activity);
  function paint(t){
   const u=smooth(t,.23,.76),lift=mix(lift0,1,smooth(t,0,.285))*(1-smooth(t,.72,.991));
   const power=mix(energy,1,smooth(t,0,.26))*(1-smooth(t,.73,1));
   const clockAngle=theta+turn*1.14*t;
   const look={colors:from.colors.map((v,i)=>blend(v,to.colors[i],u)),
    key:u<.5?from.key:to.key,points:from.points.map((v,i)=>blend(v,to.points[i],u))};
   const [body,light,dark]=look.colors;
   const small=host.id==='p19-editor';
   const cx=w*.5,cy=h*(small?.39:.35),r=Math.min(w*.323,h*.432);
   const p=mix(frac,.5,smooth(t,0,.36))*(1-smooth(t,.7,.98));
   // Keep the swirl, expanding edges and bounce continuous across a retap.
   const carry=1-smooth(t,0,.32);
   const rise=.52-1.10*t+((initial?.rise??.52)-.52)*carry;
   const bloom=sin(PI*u)+(initial?.bloom||0)*carry;
   const squash=sin(PI*smooth(t,.20,.31))*.055+sin(PI*smooth(t,.94,1))*.05+(initial?.squash||0)*carry;
   activity.state={look,pose,theta:clockAngle,lift,energy:power,frac:p,rise,bloom,squash};
   c.setTransform(canvas.width/w,0,0,canvas.height/height,0,0);
   c.clearRect(0,0,w,height);c.save();c.lineJoin=c.lineCap='round';
   c.save();c.globalAlpha=power;
   c.translate(cx,cy);c.scale(1.48,1);
   const glow=gradient(c.createRadialGradient(0,0,0,0,0,r*1.86),
     color(light,.98),color(body,.98),color(dark,.98),color(dark,.5),color(dark,0));
   oval(c,0,0,r*1.86,r*1.86,glow);
   c.restore();
   if(hero){
    const n=t>.5?target:source,side=start.size*(1-lift*.22);
    c.save();c.globalAlpha=1-lift;
    c.drawImage(cupBadges.material(n),start.x-side/2,start.y-side/2,side,side);
    c.restore()
   }
   function orbit(front){
    c.save();c.globalAlpha=power;
    stream(c,cx,cy+r*rise,r,clockAngle,p*2,look.colors,front);
    for(let i=0;i<36;i++){
     const a=clockAngle*(.48+i%4*.1)+i*2.4,z=sin(a);
     if((z>0)!==front)continue;
     const radius=(.84+.58*((i*17)%37)/37)*r,sz=r*(.008+i%5*.006)*(1+z*.24);
     const x=cx+cos(a)*radius,y=cy+r*(.64-.19*(i%7))+.22*radius*z;
     if(i%6===0)glint(c,x,y,sz*(1.9+sin(a*4)),color(light));
     else{
      oval(c,x,y,sz,sz,color(body,.65));
      c.strokeStyle=color(light,.85);c.lineWidth=.85;c.stroke();
      oval(c,x-sz*.29,y-sz*.44,sz*.32,sz*.22,'#fff')
     }
    }
    c.restore()
   }
   orbit(false);
   if(hero){
    const k=lift*(1-lift),x=mix(start.x,cx,lift)+r*.53*k;
    const y=mix(start.y,cy,lift)-r*1.22*k+r*.024*sin(clockAngle)*lift;
    const side=mix(start.size,Math.min(w*.565,h*.705),lift)*(1+.045*bloom);
    const time=smooth(t,.15,.85);
    const step=(index,a=.1,b=.81)=>{
     const key=index+':'+a+':'+b;
     const old=initialPose?.get(key)??Number(source>=index),next=Number(target>=index);
     const delay=target>source?(index-source)/(target-source):(source-index)/Math.max(1,source-target);
     const start=.28*Math.min(1,Math.max(0,delay));
     const value=mix(old,next,smooth(time,start+a*.69,start+b*.69));
     pose.set(key,value);return value
    };
    c.save();c.translate(x,y);
    c.scale(side/256*(1+squash),side/256*(1-squash));c.translate(-128,-128);
    cupBadges.drawPose(c,step);
    c.restore()
   }else if(fitting){
    c.save();c.globalAlpha=power;
    ornament(c,look,from.key,to.key,u,cx,cy+r*.055*sin(clockAngle),r*(.32+.25*power+.043*bloom),.09*cos(clockAngle));
    c.restore()
   }
   orbit(true);
   c.globalAlpha=power;
   for(const dir of [-1,1]){
    const a=clockAngle*1.2+dir;
    const x=cx+dir*r*(.91+.13*sin(a)),y=cy+r*(.34*cos(a)-.11*dir);
    ornament(c,look,from.key,to.key,u,x,y,r*(.158+.047*sin(a)+.045*bloom),dir*.34+sin(a)*.35);
    glint(c,x-r*.095,y-r*.13,r*.095*(.58+.42*cos(a*3)),'#fff')
   }
   c.restore()
  }
  function tick(){
   if(!canvas.isConnected||document.hidden){end();return}
   const time=clock.currentTime||0;
   if(last!==time){paint(Math.min(1,time/span));last=time}
   raf=requestAnimationFrame(tick)
  }
  clock.onfinish=clock.oncancel=end;tick();
  return clock
 }
}
