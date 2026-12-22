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
 // Each series has a coloured enamel field and a different raised symbol.
 // The three ranks share the photography medals' bronze, silver and gold dies.
 const devices=new Map([
  ['founder','#080e19','#233242','M-25 -22H25L19 34H-19Z M-17 -14L-12 26H12L17 -14Z M-15 4Q-4 -1 15 3L12 23H-12Z M-3 8L10 -39H33V-32H16L4 10Z'],
  ['drinks','#12509d','#16bcff','M0 -43 13 -15 44 -12 21 10 27 41 0 25 -27 41 -21 10 -44 -12 -13 -15Z'],
  ['reviews','#a62c15','#ff9055','M-40 -15Q-40 -34 -19 -34H19Q40 -34 40 -15V6Q40 25 19 25H-4L-29 40 -24 25Q-40 24 -40 6Z M-24 -16V-8H24V-16Z M-24 2V10H8V2Z'],
  ['categories','#005a57','#21dfb6','M0 -45 10 -10 45 0 10 10 0 45 -10 10 -45 0 -10 -10Z M-5 -2 -1 4 5 2 1 -4Z'],
  ['depth','#55189b','#c396ff','M-43 -13 -24 -34H24L43 -13 0 39Z M-31 -9 -7 21 -18 -9Z M-10 -9 0 22 10 -9Z M18 -9 7 21 31 -9Z M-8 -16H8L0 -27Z M-29 -16H-17L-8 -28H-20Z M17 -16H29L20 -28H8Z'],
  ['lens99','#87272a','#ff9252','M-46 0Q0 -62 46 0Q0 62 -46 0Z M-21 0A21 21 0 1 1 21 0A21 21 0 1 1-21 0Z M-11 0A11 11 0 1 1 11 0A11 11 0 1 1-11 0Z'],
  ['target99','#0b518a','#23e6ff','M12 -39A41 41 0 1 0 39 -12L29 -8A30 30 0 1 1 8 -29Z M0 -21A21 21 0 1 0 21 0L10 3A11 11 0 1 1-3 -10Z M-5 -2L19 -26V-35L33 -46V-33H46L35 -19H26L2 5Z'],
  ['ace99','#9a4905','#ffc545','M0 -43 11 -14 42 -12 18 7 26 38 0 20 -26 38 -18 7 -42 -12 -11 -14Z M-12 0L-3 10 14 -7 8 -12 -3 -1 -7 -5Z M30 -40L33 -32 41 -29 33 -26 30 -18 27 -26 19 -29 27 -32Z'],
  ['laurel99','#371e91','#ba82ff','M-22 -35H22V-15Q22 9 6 13V27H18V37H-18V27H-6V13Q-22 9 -22 -15Z M-29 -22H-46Q-46 3 -23 10L-27 0Q-35 -4 -36 -14H-29Z M29 -22H46Q46 3 23 10L27 0Q35 -4 36 -14H29Z M0 -27L-4 -18 -14 -17 -6 -11 -8 -2 0 -7 8 -2 6 -11 14 -17 4 -18Z'],
  ['duel','#014356','#38e6c6','M-40 -41 -23 -37 23 10 32 2 39 9 30 18 42 30 32 40 20 28 11 37 4 30 12 21 -36 -25Z M40 -41 36 -25 15 -4 5 -14 24 -37Z M-15 4 -5 14 -12 21 -4 30 -11 37 -20 28 -32 40 -42 30 -30 18 -39 9 -32 2 -23 10Z'],
  ['month','#4b159d','#db70ff','M0 -46 10 -16 39 -23 20 0 39 23 10 16 0 46 -10 16 -39 23 -20 0 -39 -23 -10 -16Z M0 -11 -10 0 0 11 10 0Z M25 -38 28 -31 35 -28 28 -25 25 -18 22 -25 15 -28 22 -31Z'],
  ['champion','#172e88','#529aff','M-43 -27 -21 -7 0 -41 21 -7 43 -27 33 22 -33 22Z M-32 28H32V37H-32Z'],
  ['streak','#aa1449','#ff6f52','M-2 -46Q1 -24 -16 -12Q-22 -17 -19 -25C-50 1 -32 34 -8 40C-20 23 -4 16 1 4Q19 27 9 40C43 29 44 -2 23 -23Q25 -10 17 -8Q19 -29 -2 -46Z']
 ].map(([name,dark,light,path])=>[name,{dark,light,shape:new Path2D(path)}]));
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
 const lens=circle(23);
 function draw(canvas,goal,yaw=0,pitch=0,lx=0,ly=0){
  const [family,rank,number]=typeof goal==='string'?goal.split('/'):[];
  const device=devices.get(family);
  const emblem=goal?.layers?goal:null;
  const k=emblem?emblem.die:device?Number(rank):targets.indexOf(goal),c=canvas.getContext('2d');
  if(!c||!meshes[k])return;
  // R = Rx(pitch) Ry(yaw). Object coordinates are in hundredths of the radius.
  const a=cos(yaw),b=sin(yaw)*sin(pitch),d=cos(pitch),zx=sin(yaw),zy=-a*sin(pitch);
  const nz=a*d,side=nz>=0?1:-1,px=zx*side,py=zy*side;
  const scale=canvas.width/211;
  const shine=clamp(sin(yaw*2)*.75+lx,-1.6,1.6),lift=clamp(sin(pitch)+ly,-1.2,1.2);
  const theta=-.92+shine*.95+lift*.48;
  const founding=family==='founder',carbon=['#040812','#1a2636','#7790ac','#0b111c','#36425b','#9db8d8','#0a1220'];
  const colors=emblem?palettes[emblem.alloy]:founding?carbon:palettes[k],mesh=meshes[k],rim=rims[k];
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
  // The far cap swaps at 90 degrees, but the outward normal of each edge
  // is fixed by the winding of the mesh, independent of which cap we see.
  const depth=8.5,project=([x,y])=>[a*x,y*d+x*b];
  if(abs(nz)<.99996){
   c.save();c.transform(a,b,0,d,-px*depth,-py*depth);fill(rim,colors[3]);c.restore();
   const verts=mesh.map(project);
   for(let i=0;i<verts.length;i++){
    const [x,y]=verts[i],[u,v]=verts[(i+1)%verts.length];
    const nx=v-y,ny=x-u;
    if(nx*zx+ny*zy>=0)continue;
    const t=i*tau/verts.length,gloss=Math.pow(abs(cos(t+theta+.5)),12);
    const color=colors[i%4===0?0:3];
    c.beginPath();c.moveTo(x-zx*depth,y-zy*depth);c.lineTo(u-zx*depth,v-zy*depth);
    c.lineTo(u+zx*depth,v+zy*depth);c.lineTo(x+zx*depth,y+zy*depth);c.closePath();
    c.strokeStyle=c.fillStyle=color;c.lineWidth=.9;c.stroke();c.fill();
    c.fillStyle='rgba(255,244,218,'+(.055+.56*gloss)+')';c.fill()
   }
  }
  if(abs(nz)<.001)return;
  // Keep the relief within the bevel at grazing angles. Its projected
  // height tends to zero as the visible face narrows to a line.
  const t=clamp(abs(nz)/.36,0,1),relief=t*t*(3-2*t);
  function plane(z,fn){
   const h=depth+(z-depth)*relief;
   c.save();c.transform(a*side,b*side,0,d,px*h,py*h);fn();c.restore()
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
  const enamel=(founding||k===4?spectrum:colors.concat(colors));
  plane(depth,()=>{
   top(rim,1,colors.concat(colors),.8);
   top(rim,.981,enamel,.06);
   top(rim,.914,colors,1.2);
   if(k===1)c.translate(0,-1);
   c.scale(.89,.89);
   const p=k===4?['#1b1524','#433f4e','#62606b','#383445','#514d5f','#282834']:k===3?colors:
    [colors[0],colors[3],colors[4],colors[1],colors[2],colors[3]];
   face(rim,p);
   line(rim,'#241326ab',2);
   if(emblem){
    // Leave the central enamel clear. The colour band follows the actual die.
    line(rim,emblem.base,9);
    line(rim,emblem.accent,4.6);
    line(rim,metal(['#fff9','#fff0','#0006','#fff9','#fff0']),4.6);
    return
   }
   if(founding){
    for(let i=0;i<64;i++){
     c.rotate(tau/64);c.fillStyle=i%4?'#a2badb77':'#ceebff';c.fillRect(-.72,81,1.44,i%4?4:7)
    }
    line(circle(77),circular(spectrum,theta),2.6);
    line(circle(72),metal(carbon),1.6)
   }else if(k===3){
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
  if(emblem){
   const {base,halo,accent,layers,name}=emblem;
   const field=circle(76);
   function center(){
    if(k===1){c.translate(0,6);c.scale(.815,.815)}
    else if(k===2)c.scale(.96,.96)
   }
   plane(depth+.2,()=>{
    center();
    fill(field,fillStops(c.createRadialGradient(shine*30,-24+lift*35,1,0,0,86),[halo,base,'#070814']));
    if(emblem.stripes&&side>0){
     c.save();c.clip(field);c.rotate(.42);
     for(let i=0;i<10;i++){
      c.fillStyle=i%3?'#98bfff25':'#dae4ff45';
      c.fillRect(22+i*5,-18-i*5,1+i%3,110)
     }
     c.restore()
    }
    line(field,circular(colors),3.6);
    line(circle(72),accent+'85',.95);
    // Hand-set minute marks are only visible in the full-size viewer.
    if(canvas.width>180)for(let i=0;i<48;i++){
     c.rotate(tau/48);c.fillStyle=i%4?'#ffffff52':accent;
     c.fillRect(-.9,65,1.8,i%4?1.5:4.7)
    }
   });
   if(side>0){
    // Enamel inlays sit on one projecting metal silhouette. Each layer
    // has its own depth and the reflection tracks the viewer's light.
    const setup=()=>{center();c.scale(1.055,1.055)};
    for(const [i,layer] of layers.entries()){
     const {color,shape,finish}=layer;
     if(!i)emboss(shape,depth+.35,3.8,colors,57,setup,false);
     plane(depth+4.25+.4*i,()=>{
      setup();
      fill(shape,finish?metal(finish,53,theta+pi):color);
      fill(shape,metal(['#ffffff70','#fff0','#0001','#05032045'],54,theta+pi));
      if(!i){
       line(shape,metal(colors,62,theta+pi),finish?0.75:1.9);
       line(shape,'#ffffff90',.7)
      }
     })
    }
   }else{
    plane(depth+1.5,()=>{
     center();c.textAlign='center';c.textBaseline='middle';
     c.font='900 24px system-ui, sans-serif';
     c.fillStyle='#050818';c.fillText(name,1,-1,118);
     c.fillStyle=metal(['#fff',accent,'#fff'],64);c.fillText(name,0,-3,118);
     c.font='bold 11px system-ui, sans-serif';c.fillStyle='#f8fcff';c.fillText('U D T L',0,24);
     c.fillStyle=accent;c.rotate(pi/4);c.fillRect(-27,-27,6,6)
    })
   }
  }else if(founding){
   plane(9,()=>{
    fill(circle(60),metal(['#0b111d','#242c38','#091525','#0b0f17'],60,theta));
    const iridescent=metal(['#4afaff','#a394ff','#ff9ff1','#fff7a4','#56ffcf','#72aaff'],51,theta+shine*.62);
    c.textAlign='center';c.textBaseline='middle';
    function engrave(label,size,y){
     c.font='900 '+size+'px system-ui, sans-serif';c.fillStyle='#020611';c.fillText(label,1,y+2,112);
     c.fillStyle=iridescent;c.fillText(label,0,y,112)
    }
    if(side>0){engrave('UDTL',36,-9);engrave('1.0',20,24)}
    else{engrave('ОСНОВАТЕЛЬ',12,-28);engrave('№ '+String(number).padStart(5,'0'),21,0);engrave('UDTL   •   1.0',11,28)}
   })
  }else if(side>0&&device){
   const center=()=>{if(k===1)c.translate(0,6);if(k!==0)c.scale(.86,.86)};
   plane(8.7,()=>{
    center();
    const field=circle(58),{dark,light}=device;
    fill(field,fillStops(c.createRadialGradient(13+shine*44,-35+lift*38,4,0,0,84),[light,dark,'#111424']));
    line(field,metal(symbol,58),3);
    line(circle(55),'#1c102333',1.8);
    for(let i=0;i<36;i++){c.rotate(tau/36);c.fillStyle=i%3?'#ffffff66':'#fff';c.fillRect(-.65,49,1.3,i%3?2:4)}
   });
   emboss(device.shape,8.8,4.4,symbol,48,center)
  }else if(side>0){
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
    c.font='900 57px system-ui, sans-serif';c.fillStyle='#1009149c';c.fillText(String(number||goal),1,0);
    c.fillStyle=k>2?'#e7e6fb':symbol[2];c.fillText(String(number||goal),0,-2);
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
 // URLs already in the document remain usable. Drop the retained originals
 // on backgrounding, especially after browsing many brand collections.
 function clearIcons(){atlas.clear()}
 function icon(goal){
  if(!atlas.has(goal)){
   const canvas=document.createElement('canvas');canvas.width=canvas.height=170;
   draw(canvas,goal);atlas.set(goal,canvas.toDataURL('image/png'))
  }
  return atlas.get(goal)
 }
 // At rest every medal faces the viewer, either recto or verso. Angles are
 // unwrapped during a gesture so crossing zero never reverses the movement.
 function viewer(canvas,hint){
  const media=matchMedia('(prefers-reduced-motion: reduce)'),events=new AbortController();
  const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:events.signal});
  let goal,frame,turn,grip,theta=0,phi=0,lx=0,ly=0,sx=0,sy=0,last=0;
  const nearest=angle=>Math.round(angle/pi)*pi;
  const limited=navigator.deviceMemory<=2||navigator.hardwareConcurrency<=2;
  let width=0,slow=0,fast=0,lightweight=limited;
  let parked=false;
  function wake(){if(!parked&&!frame&&!document.hidden&&!events.signal.aborted)frame=requestAnimationFrame(paint)}
  function resize(){width=0;last=performance.now();wake()}
  function face(angle){
   turn=null;theta=angle%tau;phi=0;
   const front=cos(theta)>0;
   canvas.dataset.side=front?'front':'back';
   canvas.setAttribute('aria-label',(front?'Лицевая':'Оборотная')+' сторона. Перевернуть медаль')
  }
  function paint(now){
   frame=0;
   if(!canvas.isConnected||document.hidden||events.signal.aborted)return;
   const elapsed=now-last,dt=clamp(elapsed,1,64);last=now;
   if((turn||grip?.moved)&&elapsed>0&&elapsed<200){
    slow=elapsed>32?slow+1:0;fast=elapsed<21?fast+1:0;
    if(slow>=3)lightweight=true;
    if(!limited&&fast>=36)lightweight=false
   }
   let pending=false;
   if(grip?.moved){
    const f=media.matches?1:1-Math.exp(-dt/18);
    theta+=(grip.yaw-theta)*f;phi+=(grip.pitch-phi)*f;
    pending=abs(grip.yaw-theta)+abs(grip.pitch-phi)>.0005
   }else if(turn){
    turn.elapsed+=dt;
    const {x,y,dest,elapsed,duration,v}=turn;
    if(duration){
     // A tap and the award reveal accelerate from rest and decelerate evenly.
     const t=Math.min(1,elapsed/duration),k=(1-cos(pi*t))/2;
     theta=x+(dest-x)*k;phi=y*(1-k);
     if(t===1)face(dest)
    }else{
     // Exact critically damped spring. Inherit the finger's speed, not the
     // frame rate. Both axes approach their resting angles without bouncing.
     const t=elapsed/1000,w=10.6,decay=Math.exp(-w*t),offset=x-dest;
     theta=dest+(offset+(v+w*offset)*t)*decay;
     phi=y*(1+w*t)*decay;
     if((elapsed>80&&abs(theta-dest)+abs(phi)<.0008)||elapsed>=1100)face(dest)
    }
   }
   // A fingertip steers the same softbox as the tilt sensor, on either
   // face of the medal. The sensor keeps its calibration during the drag.
   const tx=grip?.lightX??sx,ty=grip?.lightY??sy;
   const f=1-Math.exp(-dt/(grip?42:78));
   lx+=(tx-lx)*f;ly+=(ty-ly)*f;
   const light=abs(lx-tx)+abs(ly-ty)>.006;
   if(!light){lx=tx;ly=ty}
   // Keep the 3D silhouette and glints, reducing only moving pixels.
   // Always repaint the final front or back at the original resolution.
   width||=canvas.clientWidth||220;
   const moving=!media.matches&&(turn||grip?.moved||light);
   const density=moving?(lightweight?1.15:1.6):2.5;
   const res=Math.min(600,Math.round(width*Math.min(density,devicePixelRatio||1)));
   if(canvas.width!==res)canvas.width=canvas.height=res;
   draw(canvas,goal,theta,phi,lx,ly);
   if(turn||pending||light)wake()
  }
  function to(dest,duration=0,v=0){
   if(media.matches||(!v&&abs(theta-dest)+abs(phi)<.0008))face(dest);
   else{
    turn={x:theta,y:phi,dest,duration,v,elapsed:0};
    canvas.dataset.side='moving';last=performance.now()
   }
   wake()
  }
  function flip(){to(nearest(theta)+pi,760)}
  function select(n,celebrate=false){
   grip=null;goal=n;face(0);
   if(!media.matches&&celebrate){theta=-tau+.58;phi=-.24;to(0,1420)}
   else wake()
  }
  function reflect(e){
   if(media.matches||!grip.bounds)return;
   const r=grip.bounds;
   grip.lightX=clamp(.24+(e.clientX-r.left-r.width/2)*1.46/r.width,-1,1);
   grip.lightY=clamp(.17+(e.clientY-r.top-r.height/2)*1.35/r.height,-1,1);
   wake()
  }
  on(canvas,'pointerdown',e=>{
   if(grip||e.button!==0||!e.isPrimary)return;
   // One half-turn per ~252 CSS pixels, even on a short phone.
   grip={id:e.pointerId,x:e.clientX,y:e.clientY,a:theta,b:phi,yaw:theta,pitch:phi,
    start:e.timeStamp,time:e.timeStamp,v:0,interrupted:!!turn};
   turn=null;last=performance.now();
   if(e.pointerType!=='mouse'){
    grip.bounds=canvas.getBoundingClientRect();
    reflect(e)
   }
   canvas.setPointerCapture(e.pointerId)
  });
  function drag(e){
   reflect(e);
   const dx=e.clientX-grip.x,dy=e.clientY-grip.y;
   if(!grip.moved&&Math.hypot(dx,dy)<5)return;
   if(!grip.moved){grip.moved=true;canvas.dataset.side='moving'}
   const yaw=grip.a+dx*pi/252,dt=Math.max(1,e.timeStamp-grip.time);
   const v=clamp((yaw-grip.yaw)*1000/dt,-8,8);
   grip.v+=(v-grip.v)*(1-Math.exp(-dt/50));
   grip.time=e.timeStamp;grip.yaw=yaw;
   grip.pitch=.88*Math.tanh(Math.atanh(grip.b/.88)-dy*.0068);
   wake()
  }
  on(canvas,'pointermove',e=>{
   if(grip?.id===e.pointerId){
    // Sample the release velocity from the hardware events, including
    // those combined by a busy WebView. Still paint only once per frame.
    const points=e.getCoalescedEvents?.();
    if(points?.length)for(const sample of points)drag(sample);
    else drag(e)
   }
   else if(!grip&&!origin&&e.pointerType==='mouse'&&!media.matches){
    const r=canvas.getBoundingClientRect();
    sx=clamp(((e.clientX-r.left)/r.width-.5)*1.8,-1,1);
    sy=clamp(((e.clientY-r.top)/r.height-.5)*1.8,-1,1);wake()
   }
  });
  function drop(e){
   if(!grip||(e&&e.pointerId!==grip.id))return;
   const g=grip,up=e?.type==='pointerup';
   if(up&&!g.moved)drag(e);
   grip=null;
   if(g.bounds)wake();
   if(!g.moved&&up&&!g.interrupted){
    if(e.timeStamp-g.start<480)flip();
    else if(needsPermission())enableTilt();
    return
   }
   const v=up?g.v*Math.exp(-Math.max(0,e.timeStamp-g.time)/75):0;
   to(nearest(g.yaw),0,v)
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])on(canvas,name,drop);
  on(canvas,'contextmenu',e=>e.preventDefault());
  on(canvas,'pointerleave',()=>{if(!origin){sx=sy=0;wake()}});
  on(canvas,'click',e=>{if(e.detail===0&&!e.pointerType&&!grip)flip()});
  on(canvas,'keydown',e=>{
   if(grip||e.altKey||e.ctrlKey||e.metaKey)return;
   if(e.key==='Home')face(0);
   else if(e.key==='Enter'||e.key===' '||e.key==='ArrowRight'||e.key==='ArrowLeft'){
    if(!e.repeat)face(nearest(theta)+(e.key==='ArrowLeft'?-pi:pi))
   }else if(e.key.toLowerCase()==='t'&&needsPermission()){enableTilt()}
   else return;
   e.preventDefault();wake()
  });
  // Tilt only changes the light. On iOS an explicit hold grants permission
  // on pointerup. Ordinary drags and opening a reward never trigger a prompt.
  const device=isSecureContext&&window.DeviceOrientationEvent;
  let origin,enabled=false,asked=false;
  const needsPermission=()=>typeof device?.requestPermission==='function'&&!media.matches&&!enabled&&!asked;
  function instructions(){
   hint.textContent=needsPermission()?'Удержи медаль и наклони телефон':'Проведи по медали или коснись её'
  }
  function orientation(e){
   if(!Number.isFinite(e.gamma)||!Number.isFinite(e.beta)||document.hidden||media.matches)return;
   if(!origin)origin=[e.gamma,e.beta];
   const x=clamp((e.gamma-origin[0])/27,-1,1),y=clamp((e.beta-origin[1])/32,-1,1);
   if(abs(x-sx)+abs(y-sy)<.036)return;
   sx=x;sy=y;wake()
  }
  async function enableTilt(){
   if(!device||media.matches||enabled||asked)return;
   if(typeof device.requestPermission==='function'){
    asked=true;
    try{if(await device.requestPermission()!=='granted')return}
    catch{return}
    finally{instructions()}
   }
   if(events.signal.aborted||media.matches||document.hidden)return;
   enabled=true;if(!parked)window.addEventListener('deviceorientation',orientation);instructions()
  }
  function stopSensor(){
   window.removeEventListener('deviceorientation',orientation);
   enabled=false;origin=null;sx=sy=lx=ly=0
  }
  on(media,'change',()=>{
   grip=null;face(nearest(theta));stopSensor();asked=false;instructions();
   if(!needsPermission())enableTilt();
   wake()
  });
  on(window,'blur',()=>drop());
  function pause(){
   if(parked)return;
   parked=true;drop();face(nearest(theta));origin=null;sx=sy=lx=ly=0;
   cancelAnimationFrame(frame);frame=0;
   window.removeEventListener('deviceorientation',orientation)
  }
  function resume(){
   if(!parked||document.hidden)return;
   parked=false;
   if(enabled)window.addEventListener('deviceorientation',orientation);
   resize()
  }
  on(document,'visibilitychange',()=>document.hidden?pause():resume());
  on(window,'pagehide',pause);on(window,'pageshow',resume);
  on(document,'freeze',pause);on(document,'resume',resume);
  on(window,'resize',resize);
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;
  observer?.observe(canvas);
  instructions();if(!needsPermission())enableTilt();
  return {select,dispose(){events.abort();observer?.disconnect();stopSensor();cancelAnimationFrame(frame)}}
 }
 window.UDTLMedals={draw,icon,viewer,clearIcons};
 window.dispatchEvent(new Event('udtlmedalsready'))
})();
