// Orthographic, solid medals. We project the bevels, wall mesh and both embossed
// faces on a 2D canvas so that rotation also works without a WebGL context.
(()=>{
 'use strict';
 const pi=Math.PI,tau=2*pi,sin=Math.sin,cos=Math.cos,abs=Math.abs;
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 const bronze=['#592010','#c06e42','#ffc491','#8c4624','#f8ae79','#fff2d6','#b45828'];
 const silver=['#393948','#9898a5','#f6f7ff','#787d8a','#c8cfdf','#ffffff','#757882'];
 const gold=['#85400a','#e49a24','#fff5c3','#ca7513','#ffcc57','#fffde0','#d98911'];
 const titanium=['#181324','#504762','#aba7bc','#312b44','#635780','#b7b3cd','#211f2d'];
 const spectrum=['#ff2598','#ffad35','#fff47d','#55e989','#24cbef','#5556ff','#bc5aff','#ff2598'];
 const palettes=[bronze,silver,gold,titanium,silver];
 const arcs=[['#ff3d15'],['#009dff','#11e4c2'],['#ff5710','#ffa706','#ffdf38'],[],['#ff1688','#a7ff00','#00dffe']];
 const targets=[1,5,10,25,50];
 const outline=(k,t)=>{
  if(k===1){
   const u=(t+pi/2+pi/5+tau)%(tau/5)-pi/5;
   // Rounded pentagon with a tangent circular fillet at every vertex.
   const a=71*cos(u),h=71*sin(u);
   return abs(u)<.16?a+Math.sqrt(25*25-h*h):(71*cos(pi/5)+25)/cos(pi/5-abs(u))
  }
  return k===2?94+2.1*cos(10*t):96
 };
 const meshes=targets.map((_,k)=>Array.from({length:160},(_,i)=>{
  const t=tau*i/160,r=outline(k,t);
  return [r*cos(t),r*sin(t)]
 }));
 const cam=new Path2D('M-46 -25 Q-46 -32 -38 -32 H-22 L-15 -42 Q-13 -45 -9 -45 H9 Q13 -45 15 -42 L22 -32 H38 Q46 -32 46 -25 V24 Q46 32 38 32 H-38 Q-46 32 -46 24Z');
 const glass=new Path2D('M-10 -5 H10 L7 17 H-7 Z M1 -5 L6 -16 Q6 -17 8 -17 L15 -18 L16 -15 L9 -14 L4 -5 Z');
 const blade=new Path2D('M0 -88 A88 88 0 0 1 77 -42 Q37 -66 -29 -52 Z');
 const brushed=new Map();
 function grain(c){
  if(!brushed.size){
   const tile=document.createElement('canvas');tile.width=tile.height=192;
   const g=tile.getContext('2d'),img=g.createImageData(192,192);
   let v=117;
   for(let i=0;i<img.data.length;i+=4){
    v=(v*1664525+1013904223)>>>0;
    img.data[i]=img.data[i+1]=img.data[i+2]=v&64?255:0;img.data[i+3]=(v>>>24)%26
   }
   g.putImageData(img,0,0);brushed.set('metal',tile)
  }
  return c.createPattern(brushed.get('metal'),'repeat')
 }
 const fillStops=(g,col)=>{col.forEach((v,i)=>g.addColorStop(i/(col.length-1),v));return g};
 const circle=r=>{const p=new Path2D();p.arc(0,0,r,0,tau);return p};
 const ring=mesh=>{const p=new Path2D();for(const [x,y] of mesh)p.lineTo(x,y);p.closePath();return p};
 const rims=meshes.map(ring);
 const round=circle(96),lens=circle(23);
 function draw(canvas,goal,yaw=0,pitch=0,lx=0,ly=0){
  const k=targets.indexOf(goal),c=canvas.getContext('2d');
  if(!c||k<0)return;
  // R = Rx(pitch) Ry(yaw). Object coordinates are in hundredths of the radius.
  const a=cos(yaw),b=sin(yaw)*sin(pitch),d=cos(pitch),zx=sin(yaw),zy=-a*sin(pitch);
  const nz=a*d,side=nz>=0?1:-1,px=zx*side,py=zy*side;
  const scale=canvas.width/211;
  const shine=clamp(sin(yaw*2)*.75+lx,-1.6,1.6),lift=clamp(sin(pitch)+ly,-1.2,1.2);
  const theta=-.92+shine*.95+lift*.48;
  const colors=palettes[k],mesh=meshes[k],rim=rims[k];
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);
  c.translate(canvas.width/2,canvas.height/2+(k===1?4*scale:0));c.scale(scale,scale);
  c.lineJoin=c.lineCap='round';
  function metal(pal,r=99,rot=theta){
   const x=r*cos(rot),y=r*sin(rot);
   return fillStops(c.createLinearGradient(-x,-y,x,y),pal)
  }
  function circular(pal,off=0){
   if(!c.createConicGradient)return metal(pal);
   return fillStops(c.createConicGradient(theta+off,0,0),pal)
  }
  function fill(shape,color){c.fillStyle=color;c.fill(shape)}
  function line(shape,color,n){c.strokeStyle=color;c.lineWidth=n;c.stroke(shape)}
  // Both outlines are projected in 3D. Quads with an inward screen normal
  // are occluded. A continuous underlay prevents pinholes along shared edges.
  const depth=8.5,project=([x,y])=>[a*x,y*d+x*b];
  if(abs(nz)<.99996){
   c.save();c.transform(a,b,0,d,-zx*depth,-zy*depth);fill(rim,colors[3]);c.restore();
   const verts=mesh.map(project);
   for(let i=0;i<verts.length;i++){
    const [x,y]=verts[i],[u,v]=verts[(i+1)%verts.length];
    const nx=v-y,ny=x-u;
    if((nx*zx+ny*zy)*side>0)continue;
    const t=i*tau/verts.length,gloss=Math.pow(abs(cos(t+theta+.5)),12);
    const color=colors[i%4===0?0:3];
    c.beginPath();c.moveTo(x-zx*depth,y-zy*depth);c.lineTo(u-zx*depth,v-zy*depth);
    c.lineTo(u+zx*depth,v+zy*depth);c.lineTo(x+zx*depth,y+zy*depth);c.closePath();
    c.strokeStyle=c.fillStyle=color;c.lineWidth=.9;c.stroke();c.fill();
    c.fillStyle='rgba(255,244,218,'+(.055+.56*gloss)+')';c.fill()
   }
  }
  if(abs(nz)<.001)return;
  function plane(z,fn){
   c.save();c.transform(a*side,b*side,0,d,px*z,py*z);fn();c.restore()
  }
  function top(shape,r,pal,angle=0){
   c.save();c.scale(r,r);
   fill(shape,circular(pal,angle));
   line(shape,metal(['#fff9','#fff1','#100912a6','#ffeeca99'],95,theta+pi),1.2);
   c.restore()
  }
  function face(shape,pal,size=105){
   // Satin grain below a softbox reflection. Its position follows the light.
   fill(shape,metal(pal,size));
   const x=-29+shine*66,y=-49+lift*75;
   fill(shape,fillStops(c.createRadialGradient(x,y,0,x,y,size*1.35),['#ffffffe3','#ffffff27','#2616292b','#100d2455']));
   c.save();c.scale(.26,.26);const pat=grain(c);c.restore();
   fill(shape,pat);line(shape,'#ffffff50',.7)
  }
  function emboss(shape,base,h,pal,r,at,texture=true){
   // Side walls of the raised pictogram, then its chamfer and polished face.
   plane(base,()=>{at();c.save();c.translate(1,2.1);line(shape,'#12071866',3);c.restore()});
   for(let z=base;z<base+h;z+=.75)plane(z,()=>{at();fill(shape,pal[0]);line(shape,pal[3],1)});
   plane(base+h,()=>{
    at();line(shape,metal(pal,r,theta+pi),2.6);
    if(texture)face(shape,pal,r);else fill(shape,metal(pal,r));
    line(shape,metal(['#2513069c','#fffa','#fff5','#fff'],r,theta-.34),.84)
   })
  }
  const enamel=(k===4?spectrum:colors.concat(colors));
  plane(depth,()=>{
   top(rim,1,colors.concat(colors),.8);
   top(rim,.981,enamel,.06);
   top(rim,.914,colors,1.2);
   if(k===1)c.translate(0,-1);
   c.scale(.89,.89);
   const p=k===4?['#1b1524','#433f4e','#62606b','#383445','#514d5f','#282834']:k===3?titanium:
    [colors[0],colors[3],colors[4],colors[1],colors[2],colors[3]];
   face(rim,p);
   line(rim,'#241326ab',2);
   if(k===3){
    for(let i=0;i<6;i++){
     c.save();c.rotate(i*pi/3);c.scale(1.065,1.065);
     fill(blade,metal(i%3===0?['#1f1656','#5b3baf','#d995ff','#553595']:['#120f39','#213ea3','#8849b8','#db8aff'],77,theta+i*pi/3+.9));
     line(blade,metal(silver,80),1.35);c.restore()
    }
    line(circle(91),circular(['#7751ff','#21beff','#4335c5','#f34fff','#7751ff']),2)
   }
   if(k===1)c.translate(0,2);
   arcs[k].forEach((col,i)=>{
    const r=(k===1?76:k===2?86:85)-i*(k===1?9.8:9);
    const p=new Path2D();p.arc(0,0,r,-pi/2+.155,pi*1.5-.155);
    line(p,'#fffa',6.9);line(p,'#160d14',6.2);line(p,col,4.7);
    line(p,metal(['#0003','#fff1','#fff6','#fff0','#0003']),3.4)
   })
  });
  const symbol=k>2?silver:colors;
  if(side>0){
   const factor=[1.11,.94,.89,.92,.92][k];
   const center=()=>{c.translate(0,k===1?5:4);c.scale(factor,factor)};
   emboss(cam,8.6,4.5,symbol,52,center);
   const placeLens=()=>{center();c.translate(0,2)};
   plane(13.3,()=>{
    placeLens();fill(lens,fillStops(c.createLinearGradient(0,-20,0,23),['#110e18','#231a23','#494052']));
    line(lens,metal(symbol,28,theta+pi),2.4);line(circle(21.5),'#16101ab3',1)
   });
   emboss(glass,13.4,1.7,symbol,23,()=>{placeLens();c.scale(.85,.85)},false)
  }else{
   plane(9,()=>{
    if(k===1)c.translate(0,5);
    c.textAlign='center';c.textBaseline='middle';
    c.font='900 57px system-ui, sans-serif';c.fillStyle='#1009149c';c.fillText(String(goal),1,0);
    c.fillStyle=k>2?'#e7e6fb':symbol[2];c.fillText(String(goal),0,-2);
    c.font='bold 12px system-ui, sans-serif';c.fillStyle=k>2?'#fff':'#20120c';c.fillText('U D T L',0,32)
   })
  }
  // Narrow travelling highlight, confined to the front BRDF.
  plane(depth+.2,()=>{
   const at=-48+shine*115-lift*42;
   const g=c.createLinearGradient(at-40,-44,at+40,-8);
   fill(rim,fillStops(g,['#fff0','#fff2','#ffffff52','#fff1','#fff0']))
  })
 }
 const atlas=new Map();
 function icon(goal){
  if(!atlas.has(goal)){
   const canvas=document.createElement('canvas');canvas.width=canvas.height=170;
   draw(canvas,goal);atlas.set(goal,canvas.toDataURL('image/png'))
  }
  return atlas.get(goal)
 }
 // One sleeping renderer per open viewer. Drag, keys and flip take over from
 // the current orientation, including mid-reveal, without queuing animations.
 function viewer(canvas,flip,tilt,announce){
  const media=matchMedia('(prefers-reduced-motion: reduce)'),events=new AbortController();
  const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:events.signal});
  let goal,frame,turn,grip,theta=0,phi=0,lx=0,ly=0,sx=0,sy=0,last=0;
  let sensors=false,origin,timeout;
  const device=window.DeviceOrientationEvent;
  function paint(now){
   frame=0;
   if(!canvas.isConnected||document.hidden||events.signal.aborted)return;
   if(turn){
    const t=clamp((now-turn.at)/turn.duration,0,1),k=1-(1-t)**3;
    theta=turn.x+(turn.dest-turn.x)*k;phi=turn.y*(1-k);
    if(media.matches||t===1){theta=turn.dest%tau;phi=0;turn=null}
   }
   const f=1-Math.exp(-clamp(now-last,1,50)/62);last=now;
   lx+=(sx-lx)*f;ly+=(sy-ly)*f;
   const pending=abs(lx-sx)+abs(ly-sy)>.006;
   const limit=grip||turn||pending?430:720;
   const res=Math.min(limit,Math.round((canvas.clientWidth||220)*Math.min(3,devicePixelRatio||1)));
   if(canvas.width!==res)canvas.width=canvas.height=res;
   draw(canvas,goal,theta,phi,lx,ly);
   if(turn||pending)wake()
  }
  function wake(){if(!frame&&!events.signal.aborted)frame=requestAnimationFrame(paint)}
  function reset(){
   grip=turn=null;theta=phi=lx=ly=sx=sy=0;wake()
  }
  function go(dest,duration=330){
   grip=null;
   if(media.matches){turn=null;theta=dest%tau;phi=0}
   else turn={dest,at:performance.now(),duration,x:theta,y:phi};
   wake()
  }
  function select(n,celebrate=false){
   reset();goal=n;
   if(!media.matches&&celebrate){theta=-tau+.48;phi=-.42;go(0,1040)}
  }
  on(canvas,'pointerdown',e=>{
   if(grip||e.button!==0)return;
   turn=null;
   grip={id:e.pointerId,x:e.clientX,y:e.clientY,a:theta,b:phi};
   canvas.setPointerCapture(e.pointerId);wake()
  });
  on(canvas,'pointermove',e=>{
   const r=canvas.getBoundingClientRect();
   if(grip?.id===e.pointerId){
    theta=grip.a+(e.clientX-grip.x)*4.9/r.width;
    phi=clamp(grip.b-(e.clientY-grip.y)*3/r.width,-1.25,1.25);
   }else if(!grip&&!sensors&&e.pointerType==='mouse'&&!media.matches){
    sx=clamp(((e.clientX-r.left)/r.width-.5)*1.8,-1,1);
    sy=clamp(((e.clientY-r.top)/r.height-.5)*1.8,-1,1)
   }else return;
   wake()
  });
  function drop(e){
   if(grip?.id!==e.pointerId)return;
   grip=null;theta%=tau;
   if(abs(cos(theta))<.2)go(Math.round(theta/pi)*pi,260);
   else wake()
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])on(canvas,name,drop);
  on(canvas,'pointerleave',()=>{if(!sensors){sx=sy=0;wake()}});
  on(canvas,'keydown',e=>{
   const n={ArrowLeft:-1,ArrowRight:1,ArrowUp:1,ArrowDown:-1}[e.key];
   if(e.key==='Home')reset();
   else if(e.key==='Enter'||e.key===' '){flip.click()}
   else if(n){
    turn=null;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight')theta+=n*pi/8;
    else phi=clamp(phi+n*pi/8,-1.25,1.25);
    wake()
   }else return;
   e.preventDefault()
  });
  on(flip,'click',()=>go((Math.round((turn?.dest??theta)/pi)+1)*pi,410));
  function orientation(e){
   if(!sensors||!Number.isFinite(e.gamma)||!Number.isFinite(e.beta)||document.hidden)return;
   if(!origin){origin=[e.gamma,e.beta];clearTimeout(timeout);announce('Наклоняй телефон, чтобы перемещать блик.')}
   const x=clamp((e.gamma-origin[0])/24,-1.1,1.1),y=clamp((e.beta-origin[1])/28,-1,1);
   if(abs(x-sx)+abs(y-sy)<.022)return;
   sx=x;sy=y;wake()
  }
  function stopSensor(){
   clearTimeout(timeout);sensors=false;origin=null;
   window.removeEventListener('deviceorientation',orientation);
   tilt.setAttribute('aria-pressed','false');sx=sy=0;wake()
  }
  const availability=()=>{tilt.hidden=!device||!window.isSecureContext||media.matches};
  availability();
  on(tilt,'click',async()=>{
   if(sensors){stopSensor();announce('');return}
   tilt.disabled=true;
   try{
    if(device.requestPermission&&await device.requestPermission()!=='granted')throw Error();
    if(events.signal.aborted||media.matches||!canvas.isConnected)return;
    sensors=true;tilt.setAttribute('aria-pressed','true');announce('Ждём данные датчика…');
    window.addEventListener('deviceorientation',orientation);
    timeout=setTimeout(()=>{stopSensor();announce('Датчик недоступен. Вращай медаль пальцем.')},2800)
   }catch{announce('Нет доступа к наклону. Вращай медаль пальцем.')}
   finally{tilt.disabled=false}
  });
  on(media,'change',()=>{stopSensor();availability();reset();announce('')});
  on(document,'visibilitychange',()=>{origin=null;wake()});
  on(window,'resize',wake);
  return {select,dispose(){events.abort();stopSensor();cancelAnimationFrame(frame)}}
 }
 window.UDTLMedals={draw,icon,viewer};
 window.dispatchEvent(new Event('udtlmedalsready'))
})();
