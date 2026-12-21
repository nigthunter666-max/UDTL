// Original 2D illustrations. Coordinates are shared by all poses.
// A fractional level redraws the same curves in between their two poses.
const cupBadges=(()=>{
 'use strict';
 const cache=new Map(),silhouettes=new Map(),pi=Math.PI,size=512;

 function progress(x,a,b){
  const u=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return u*u*(3-2*u)
 }
 // Each rim is drawn as a continuous set of nested contours, in icon space.
 // Bake only the materials actually requested by the earned levels.
 const rims=new Map();
 function gradient(g,colors){
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
 }
 function shape(n,d){
  const p=new Path2D();
  if(n>=11){
   p.roundRect(d,d,256-2*d,256-2*d,Math.max(4,70-d))
  }else if(n===10){
   const b=256-d,k=48+d*.55,l=256-k;
   p.moveTo(k,d);p.lineTo(l,d);p.lineTo(b,k);p.lineTo(b,l);p.lineTo(l,b);
   p.lineTo(k,b);p.lineTo(d,l);p.lineTo(d,k);p.closePath()
  }else p.roundRect(d,d,256-2*d,256-2*d,Math.max(4,[0,40,44,48,55,61,55,55,63,61][n]-d));
  return p
 }
 function glint(c,x,y,r,tone='#fff'){
  if(r<=0)return;
  c.save();c.translate(x,y);c.scale(r,r);
  c.fillStyle=tone;c.fill(new Path2D('M0 -1.28Q.08 -.09 1 0Q.08 .09 0 1.28Q-.08 .09 -1 0Q-.08 -.09 0 -1.28'));c.restore()
 }
 const rimColors=[null,
    ['#ffdea3','#ba824a','#644227'],['#ffdd9b','#d88447','#602b28'],
    ['#fff0c7','#f7b468','#9c4929'],['#fffefa','#fbe4b7','#b37748'],
    ['#fff4d3','#ffe8ab','#b37445'],['#ffeed1','#f3ac52','#853c23'],
    ['#9fffff','#149bf5','#102e8d'],['#f5ffff','#00ecff','#0047bc'],
    ['#ffdaff','#69f5ff','#4927a4'],['#efffff','#86faff','#0074bc'],
    ['#eefaff','#88c1ff','#003186'],['#c8edff','#3986ee','#052078'],['#fcfeff','#7cb7ff','#294293'],
    ['#ffefff','#b676ff','#471d9d'],['#d7caff','#524d78','#13152e'],['#fff','#b3beda','#4a3283'],
    ['#ffdbdd','#ff2557','#6b022d'],['#fffffc','#c1ccdf','#512140'],['#e1faff','#3084ff','#081369'],
    ['#ffecff','#ff3562','#10288d']];
 const wells=[null,['#351f26','#86503c','#ec9a52'],['#452836','#974c35','#ffd18a'],
   ['#692f22','#c8763b','#fff5bc'],['#622d22','#da7839','#ffdc89'],
   ['#603441','#bf5b32','#ffcc7c'],['#052653','#1068a2','#f8c575'],
   ['#001e61','#0068c4','#52f5ff'],['#0b1165','#0535a6','#00ddfe'],
   ['#210e52','#5429a7','#fa96ff'],['#061b58','#0765a7','#69faff'],
   ['#0d284c','#3373b0','#d3efff'],['#031751','#1251ad','#95c9ff'],['#10184b','#314d88','#adc9ff'],
   ['#190b44','#573099','#d1abff'],['#100f2a','#504277','#bdadfb'],['#141437','#60459c','#d5dfff'],
   ['#2d061b','#921033','#ff9e7b'],['#170e2b','#86274d','#ffe3e5'],['#021148','#1b4cbe','#addbff'],
   ['#0e133b','#5b205b','#9dbaff']];
 const finishes=new Map();
 // Reuse the badge's own trim. Cut a transparent opening for the avatar
 // on a copy so neither the original badge nor its animation is modified.
 function finish(n){
  if(!finishes.has(n)){
   const canvas=document.createElement('canvas');
   canvas.width=canvas.height=256;
   const c=canvas.getContext('2d');
   c.drawImage(material(n),0,0,256,256);
   c.globalCompositeOperation='destination-out';
   const inset=opening(n);
   c.fill(shape(n,inset));
   const rim=canvas.toDataURL();
   // Extend the portrait under the trim. An identical cut at the two edges
   // would leave a translucent seam after the browser downsamples the images.
   c.clearRect(0,0,256,256);
   c.globalCompositeOperation='source-over';
   c.fill(shape(n,inset-8));
   const aperture=canvas.toDataURL();
   const [light,mid,dark]=rimColors[n],[night,body,shine]=wells[n];
   finishes.set(n,{light,mid,dark,night,body,shine,rim,aperture})
  }
  return finishes.get(n)
 }
 const opening=n=>n>=11?24:[0,24,23,21,21,21,22,22,24,24,25][n];
 function material(n){
  if(rims.has(n))return rims.get(n);
  const el=document.createElement('canvas');el.width=el.height=size;
  const c=el.getContext('2d');c.scale(2,2);
  const grad=(x,y,a,b,...colors)=>gradient(c.createLinearGradient(x,y,a,b),colors);
  const vertical=(...colors)=>grad(0,5,0,252,...colors);
  const diag=(...colors)=>grad(24,7,231,236,...colors);
  const band=(d,paint,edge,w=1)=>{
   const p=shape(n,d);c.fillStyle=paint;c.fill(p);
   if(edge){c.lineWidth=w;c.strokeStyle=edge;c.stroke(p)}
  };
  const path=(d,paint,w=0)=>{
   const p=new Path2D(d);
   if(w){c.lineWidth=w;c.strokeStyle=paint;c.stroke(p)}
   else{c.fillStyle=paint;c.fill(p)}
  };
  c.lineCap=c.lineJoin='round';
  const brown='#512836',navy='#052e65',ice='#ccfbff',outer=shape(n,5);

  const [light,mid,dark]=rimColors[n];
  const steel=diag('#ffb6fa','#fffbd9','#4cefff','#635aff','#fdaaff','#fff','#73cfff','#3846bd','#e09dff','#ffe8b7','#78f7ff');
  band(4,vertical(mid,dark),n<6?brown:navy,4);
  c.save();c.clip(outer);
  c.translate(0,-5);
  band(5,n===9?steel:vertical(light,mid,light,mid,dark));
  c.restore();
  c.save();c.clip(outer);
  if(n<=3){
   // Paper fibres and a narrow, rounded bevel.
   band(9,diag(light,mid,light,mid,dark,mid),dark,2);
   for(let j=0;j<800;j++){
    const x=(j*31.737)%256,y=(j*j*.71+13*j)%256;
    c.fillStyle=j%3?'#5c240b31':'#fffad888';c.fillRect(x,y,j%7+1,.9)
   }
   if(n===3){
    path('M14 106V60Q14 15 57 15H166','#fff5cd',4);
    path('M233 182Q233 231 186 233H64','#ae542f',3)
   }
  }else if(n===4){
   band(9,vertical('#fff9dc','#ffc978','#dea365','#fcce88','#ffedb4'),'#fffdf5',2);
   path('M-3 8H258V65Q130 81 -3 65Z',vertical('#fffdfa','#ffda99',dark));
   for(let j=0;j<24;j++)path('M'+(13+10*j)+' 34v26','#c68e56',3);
   path('M-4 60Q130 78 260 60','#874c37',8);
   path('M-4 56Q130 74 260 56','#fffbea',6)
  }else if(n===5){
   band(8,vertical('#fffdf1','#ffedc3','#ffd68a'),light,2);
   for(let x=-320;x<270;x+=34)path('M'+x+' 0l256 256','#e78c43',10);
   band(15,vertical(light,mid,dark),'#915034',2);
   path('M10 118V61Q11 10 64 10H144','#fffcf3ac',4)
  }else if(n===6){
   band(8,diag('#0a5793','#05285b','#0062b1','#02183c'),'#fff4d6',2);
   band(15,vertical(light,mid,dark),'#341f38',2);
   path('M4 197Q125 214 252 197V259H4Z',vertical(mid,light,mid));
   path('M8 216Q125 230 248 216',navy,4);
   path('M13 227Q125 241 243 227','#fffce4',4)
  }else if(n===7||n===8){
   if(n===7){
    band(9,diag('#75ffff','#008bfb','#054cb8','#163589','#27dfff'),navy,2);
    for(const y of [63,193,221])path('M-5 '+y+'q38 -22 91 0t95 -1t82 -10','#6dffff',6);
    path('M6 240Q57 199 134 222T250 209V261H6Z','#01c6ef');
    path('M8 240Q58 200 134 223T250 209','#a4ffff',4)
   }else{
    band(9,diag('#072e89','#008fff','#0045bf','#021f89'),'#fff',3);
    band(17,diag('#55faff','#f1ffff','#00d2ff','#0090f4','#abffff'),navy,3);
    for(let j=0;j<4;j++){
     path('M8 128v-23M8 90v-8M8 153v7','#efffff',5);
     c.translate(256,0);c.rotate(pi/2)
    }
   }
  }else if(n===9){
   band(6,steel,'#ffecff',2);
   band(12,diag('#a8ffff','#2f358b','#f4e3ff','#732284','#204ba0','#ffdc7f','#fcffe7','#4b1875','#abdffd'),'#401661',2);
   band(18,steel,'#ecfbff',2);
   path('M-5 121L94 -4H132L-5 146ZM162 264L264 123V168L197 264Z','#fff9');
   path('M5 87V60Q6 10 62 6H103M245 190Q240 239 186 243','#ffffff',3)
  }else if(n>=11){
   const platinum=diag('#71819d','#fff','#b0c1df','#475a81','#fdfcff','#8499c3','#deedf8');
   band(6,n>=16?platinum:diag(dark,light,mid,dark,light),light,2);
   band(12,diag(mid,dark,mid,light,mid,dark,mid),dark,2);
   band(17,n===18||n===20?platinum:vertical(light,mid,light),light,1.8);
   if(n>=18){
    for(let i=0;i<4;i++){
     path('M76 11L92 5L108 11L92 17ZM148 11L164 5L180 11L164 17Z',n===18?'#a00b32':'#1347dd');
     path('M111 11L128 3L145 11L128 19Z',n===20?'#f1204f':'#e2edff');
     c.translate(256,0);c.rotate(pi/2)
    }
   }
   path('M17 53Q25 16 70 11H129M239 193Q231 235 193 241','#ffffffba',4);
   path('M31 49Q41 25 68 23M245 74V132','#ffffff97',2)
  }else{
   // Crown, pavilion and alternating triangular reflections of a cut-glass rim.
   const vertices=d=>{
    const a=48+d*.55,b=256-a,h=256-d;
    return [[a,d],[128,d],[b,d],[h,a],[h,128],[h,b],[b,h],[128,h],[a,h],[d,b],[d,128],[d,a]]
   };
   const front=vertices(5),back=vertices(26);
   const prism=['#abffff','#1d97e9','#d1ffff','#77eefe','#0a55ac','#75eafd','#ffffff','#16bdf2'];
   for(let j=0;j<front.length;j++){
    const k=(j+1)%front.length,a=front[j],b=front[k],u=back[j],v=back[k];
    for(const [x,y,z,i] of [[a,b,u,j],[u,v,b,j+3]]){
     const paint=grad(...x,...y,prism[i%8],prism[(i+2)%8]);
     const d='M'+x+'L'+y+'L'+z+'Z';path(d,paint);path(d,'#d7ffffab',1.7)
    }
   }
   c.strokeStyle='#e2ffff';c.lineWidth=5;c.stroke(outer)
  }
  c.restore();
  const inset=opening(n);
  band(inset-3,n<6?dark:navy,n===9?'#fff':light,2.1);

  const [top,deep,floor]=wells[n];
  const well=shape(n,inset);
  c.save();c.clip(well);
  c.fillStyle=gradient(c.createRadialGradient(114,185,18,125,166,164),[floor,deep,top]);c.fillRect(0,0,256,256);
  // The same side light and elliptical stage as the large 3D viewer.
  c.fillStyle=grad(38,33,122,87,'#fff0','#ffffff2a','#fff0');c.fillRect(0,0,256,256);
  c.fillStyle=grad(0,168,0,236,'#fff0',floor+'90',deep+'54');c.fillRect(0,168,256,88);
  c.beginPath();c.ellipse(128,202,99,19,0,0,2*pi);
  c.strokeStyle='#e2f5ff61';c.lineWidth=2;c.stroke();
  c.save();c.translate(128,210);c.scale(1,.19);
  c.fillStyle=gradient(c.createRadialGradient(0,0,2,0,0,99),['#140b33a8','#140b3355','#160b3000']);
  c.fillRect(-120,-120,240,240);c.restore();
  c.restore();
  if(n===2){
   for(const [x,y,a] of [[31,29,-.73],[226,222,-.71]]){
    c.save();c.translate(x,y);c.rotate(a);
    const patch=new Path2D();patch.roundRect(-32,-13,64,26,4);
    c.fillStyle='#ffdc87';c.fill(patch);c.strokeStyle='#733627';c.lineWidth=3;c.stroke(patch);
    c.setLineDash([5,4]);c.lineWidth=2;c.strokeRect(-27,-8,54,16);c.restore()
   }
  }
  if(n>5){
   glint(c,32,55,n>=9?14:7);glint(c,218,191,n>=9?10:5,light);
   if(n>=9){glint(c,184,15,12);glint(c,54,238,11);glint(c,235,74,8)}
  }
  // The PNG and frame colours are cached separately. Bound the heavy
  // 512px source canvases when browsing the full 20-level gallery.
  if(rims.size>=4)rims.delete(rims.keys().next().value);
  rims.set(n,el);return el
 }
 // The aperture matches the action on the cup. Replace pixels on both
 // sides of the moving seam, including the transparent corners.
 function reveal(c,n,t){
  const u=progress(t,.09,.82),a=new Path2D();
  switch(n){
   case 2:{ // straighten from the centre, then stitch the diagonal corners
    // Keep both ends of the diagonal outside the icon as the band opens.
    const span=260*progress(t,.08,.77);
    a.moveTo(-8,264-span);a.lineTo(264,-8-span);
    a.lineTo(264,-8+span);a.lineTo(-8,264+span);a.closePath();break
   }
   case 3:{ // sheet rolls over the patches
    const y=284-338*progress(t,.19,.87);
    a.moveTo(-20,y);a.quadraticCurveTo(104,y+63,276,y-2);a.lineTo(276,324);a.lineTo(-20,324);a.closePath();break
   }
   case 4:a.rect(-10,-10,276,280*progress(t,.36,.78));break;
   case 5:a.moveTo(128,128);a.arc(128,128,196,-pi/2,2*pi*u-pi/2);a.closePath();break;
   case 6:a.arc(128,143,204*progress(t,.46,.88),0,2*pi);break;
   case 7:{
    const y=290-320*progress(t,.07,.87);
    a.moveTo(-10,y);
    for(let i=0;i<3;i++)a.quadraticCurveTo(i*92+36,y+(i===1?38:-38),i*92+82,y);
    a.lineTo(280,300);a.lineTo(-10,300);a.closePath();break
   }
   case 8:a.roundRect(128-160*u,128-160*u,320*u,320*u,68*u);break;
   case 9:{
    const x=-330+670*u;
    a.moveTo(-400,-4);a.lineTo(x+260,-4);a.lineTo(x,260);a.lineTo(-400,260);a.closePath();break
   }
   case 16:a.arc(128,140,u*210,0,2*pi);break;
   case 17:a.rect(-3,260-267*u,262,267*u);break;
   case 18:a.moveTo(128,128);a.arc(128,128,196,-pi/2,2*pi*u-pi/2);a.closePath();break;
   case 19:a.rect(128-136*u,-3,272*u,262);break;
   case 20:a.rect(-3,-3,262,267*u);break;
   case 11:a.rect(-3,-3,264*u,262);break;
   case 12:a.rect(-3,260-267*u,262,267*u);break;
   case 13:a.arc(128,128,u*195,0,2*pi);break;
   case 14:a.rect(-3,128-137*u,262,274*u);break;
   case 15:{
    const x=-270+540*u;
    a.moveTo(-5,-5);a.lineTo(x,-5);a.lineTo(x+265,262);a.lineTo(-5,262);a.closePath();break
   }
   case 10:{
    const at=i=>[128+Math.cos(i*pi/12)*365*progress(t,.04+(i%2)*.23,.74+(i%2)*.18),
      236+Math.sin(i*pi/12)*365*progress(t,.04+(i%2)*.23,.74+(i%2)*.18)];
    a.moveTo(...at(0));for(let i=1;i<24;i++)a.lineTo(...at(i));a.closePath();break
   }
  }
  c.save();c.clip(a);c.clearRect(-1,-1,258,258);c.drawImage(material(n),0,0,256,256);c.restore()
 }
 function accents(c,n,t){
  const pulse=(a,b)=>Math.sin(pi*progress(t,a,b));
  const shine=(x,y,r,s=1)=>glint(c,x,y,r*s);
  const stroke=(color,width)=>{c.lineWidth=width;c.strokeStyle=color;c.stroke()};
  function circle(x,y,r,paint){
   c.beginPath();c.arc(x,y,r,0,pi*2);c.fillStyle=paint;c.fill()
  }
  c.save();c.clip(shape(n,5));
  switch(n){
   case 1:
    for(let i=0;i<3;i++){
     const u=progress(t,.29+i*.1,.69+i*.12);
     circle(176+u*(52-i*14),202-(36+i*9)*Math.sin(u*pi)+4*u,Math.sin(pi*u)*(7-i),'#ffb632')
    }break;
   case 2:
    for(const [x,y,a] of [[102,122,.57],[152,160,.76]]){
     const u=progress(t,a,a+.18);
     for(let j=0;j<7;j++){
      const b=j*pi*2/7;
      c.beginPath();c.moveTo(x+Math.cos(b)*(24+u*26),y+Math.sin(b)*(24+u*26));
      c.lineTo(x+Math.cos(b)*50,y+Math.sin(b)*50);
      stroke('#fff4ab',4*pulse(a,a+.18)+.01)
     }
    }break;
   case 3:{
    const v=progress(t,.19,.87),y=284-338*v;
    c.globalAlpha=pulse(.19,.87);
    c.beginPath();c.moveTo(-20,y);c.quadraticCurveTo(104,y+63,276,y-2);
    stroke('#ffe195a6',21);stroke('#fff7dc',6);
    shine(46+174*v,y+26,15);break
   }
   case 4:
    for(const side of [-1,1]){
     const v=progress(t,.55,.88);c.globalAlpha=pulse(.55,.88);
     for(let i=0;i<3;i++){
      const x=128+side*(85+v*15),y=76+(i-1)*13;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+side*16,y+(i-1)*11);stroke('#fff7d6',5)
     }
    }break;
   case 5:{
    const v=progress(t,.09,.82);
    for(let i=0;i<8;i++){
     const b=(v-.012*i)*pi*2-pi/2,dist=116/Math.pow(Math.cos(b)**6+Math.sin(b)**6,1/6);
     circle(128+Math.cos(b)*dist,128+Math.sin(b)*dist,(9-i)*pulse(.09,.82),i?'#fffabc':'#fff')
    }break
   }
   case 6:{
    const v=progress(t,.61,.94);
    c.globalAlpha=pulse(.61,.94);c.beginPath();c.arc(128,143,31+v*111,0,2*pi);stroke('#fff0a8',5-4*v);
    for(let j=0;j<8;j++)shine(128+Math.cos(j*pi/4)*87,143+Math.sin(j*pi/4)*87,13);
    break
   }
   case 7:
    for(let i=0;i<12;i++){
     const v=progress(t,.19+i*.029,.65+i*.027);
     const x=128+(i%2?1:-1)*(65+43*v+11*Math.sin(i)),y=205-159*v-47*Math.sin(pi*v);
     const r=(5+3*Math.sin(5*i))*Math.sin(v*pi);
     circle(x,y,r,'#42efff');circle(x-r/4,y-r/3,r*.4,'#fff')
    }break;
   case 8:
    for(let i=0;i<16;i++){
     const u=progress(t,.28,.88),b=i*pi/8;
     c.save();c.translate(128,128);c.rotate(b);
     c.globalAlpha=pulse(.28,.88);c.beginPath();c.moveTo(76+u*45,0);c.lineTo(102+u*42,0);
     stroke(i%2?'#05efff':'#e2ffff',i%2?6:3);c.restore()
    }break;
   case 9:{
    const x=-330+670*progress(t,.09,.82);
    c.globalCompositeOperation='screen';
    c.fillStyle=gradient(c.createLinearGradient(x+164,0,x+304,140),['#ff33bb00','#bc44ff91','#fff','#01fffda8','#45dbff00']);
    c.fillRect(0,0,256,256);
    for(const [x,y,a] of [[41,58,.15],[142,65,.27],[99,149,.4],[216,201,.55]])shine(x,y,24,pulse(a,a+.32));
    break
   }
   case 11:{
    const x=256*progress(t,.09,.82);
    c.globalAlpha=pulse(.12,.85);
    c.beginPath();c.moveTo(x,7);c.lineTo(x,252);stroke('#b5fdff',3);
    shine(x,141,19);break
   }
   case 16:case 18:case 19:case 20:{
    const y=n===20?73:147;
    for(let i=0;i<5;i++){
     const x=128+(i-2)*34,a=.09+i*.12;
     shine(x,y+(n===20?8*Math.cos(i*3):54*Math.sin(i*2.7)),18,pulse(a,a+.33))
    }
    break
   }
   case 17:{
    const u=progress(t,.06,.65);
    c.globalAlpha=pulse(.07,.9);
    for(let i=0;i<13;i++){
     const x=128+93*Math.cos(3.43*i),y=208-153*((i*.24+u)%1);
     glint(c,x,y,5+5*Math.sin(i+u),'#ffb253')
    }
    break
   }
   case 15:{
    for(const [x,y,a] of [[105,177,.13],[139,138,.28],[131,66,.49],[162,40,.64]]){
     shine(x,y,21,pulse(a,a+.29))
    }
    break
   }
   case 12:case 13:case 14:{
    const u=progress(t,.11,.82);
    for(let j=0;j<6;j++){
     const a=j*pi/3+u*pi*(n===13?2:1),r=n===14?15+109*u:98;
     shine(128+r*Math.sin(a),128+r*Math.cos(a),13,pulse(.11,.87))
    }
    break
   }
   case 10:
    for(let j=0;j<11;j++){
     const u=progress(t,.12+.03*j,.71+.025*j),a=(j+1)*pi/12;
     c.globalAlpha=pulse(.12+.03*j,.71+.025*j);
     const x=Math.cos(a),y=Math.sin(a);
     c.beginPath();c.moveTo(128+x*221*u,236-y*221*u);c.lineTo(128+x*319*u,236-y*319*u);
     stroke('#caffff',2.4);shine(128+x*258*u,236-y*258*u,10)
    }
    c.globalAlpha=1;
    shine(129,150,30,pulse(.54,.87));shine(55,23,17,pulse(.65,.97));shine(222,198,16,pulse(.72,1));break
  }
  c.restore()
 }
 const duration=n=>[0,1.26,1.72,1.58,1.3,1.51,1.7,1.84,1.52,1.82,2.14,1.84,1.62,1.91,1.67,2.07,1.76,2.28,1.93,2.12,2.32][n];
 function paint(canvas,n,t=1){
  const c=canvas.getContext('2d'),side=canvas.width,scale=side/256;
  const u=Math.max(0,Math.min(1,t)),from=Math.max(1,n-1);
  c.save();c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,256,256);
  c.lineCap=c.lineJoin='round';
  const hit=(a,b)=>Math.sin(pi*progress(u,a,b));
  const compress=n===1?hit(.21,.56):n===4?hit(.51,.73):0;
  const swell=n===8?hit(.42,.86):0;
  c.translate(128,128);
  if(n===1)c.rotate(.074*hit(.13,.41)-.056*hit(.41,.72));
  c.scale(1-.033*compress+.019*swell,1-.062*compress+.021*swell);
  c.translate(-128,-128);
  c.drawImage(material(u>=1?n:from),0,0,256,256);
  if(n>1&&u>0&&u<1)reveal(c,n,u);
  c.save();c.clip(shape(u<.5?from:n,6));
  illustrate(c,n,u);
  c.restore();
  if(u>0&&u<1)accents(c,n,u);
  c.restore()
 }
 function draw(canvas,level){
  const n=Math.ceil(level);
  paint(canvas,n,level+1-n)
 }
 function illustrate(c,n,t,silhouette=false,pose=null){
  const level=n===1?1:n-1+t;
  const phase=pose||((n,a=.1,b=.81)=>progress(level,n-1+a,n-1+b));
  const crushed=1-phase(2,.079,.487),clean=phase(3,.1,.76);
  const lid=phase(4,.06,.55),tube=phase(5,.07,.68),base=phase(6,.03,.43),logo=phase(6,.26,.61);
  const paint=phase(7),big=phase(8),metal=phase(9),glass=phase(10,.04,.89);
  const straw=phase(11,.06,.57),belt=phase(11,.38,.84),pressed=phase(12),etched=phase(13);
  const lidStone=phase(14,.29,.72),graphite=phase(15),facets=phase(16,.05,.51),silver=phase(16,.29,.83);
  const ruby=phase(17,.34,.82),lace=phase(18),sapphire=phase(19),crown=phase(20,.17,.8);
  const ink='#342438',cream='#fff4d5',dark='#073860';
  c.save();
  c.translate(128,128);c.scale(.845,.845);c.translate(-128,-128);
  c.lineCap=c.lineJoin='round';
  function fill(shape,color,line=0,edge=ink){
   if(color){c.fillStyle=silhouette?'#000':color;c.fill(shape)}
   if(line){c.lineWidth=line;c.strokeStyle=silhouette?'#000':edge;c.stroke(shape)}
   return shape
  }
  const path=(d,...style)=>fill(new Path2D(d),...style);
  function oval(x,y,w,h,...style){
   const p=new Path2D();p.ellipse(x,y,w,h,0,0,2*pi);return fill(p,...style)
  }
  function grad(x,y,a,b,...colors){
   const g=c.createLinearGradient(x,y,a,b);
   colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
  }
  const across=(x,w,...colors)=>grad(x,0,x+w,0,...colors);
  const over=(amount,fn)=>{if(silhouette||amount<=0)return;c.save();c.globalAlpha*=amount;fn();c.restore()};
  function gem(x,y,r){
   c.save();c.translate(x,y);c.scale(r,r);
   path('M0 -1Q.1 -.13 .83 0Q.1 .12 0 1Q-.1 .12 -.83 0Q-.09 -.12 0 -1','#fff');c.restore()
  }
  const sky=across(-76,152,'#0465bf','#24a6fc','#1278df','#095abd','#02378c');
  const chrome=grad(-15,-39,18,37,'#bcfffc','#62e1ff','#ad7aff','#ffe3fc','#fff','#64ddff','#794fdc','#ff78d7','#ffd395','#fffffb');
  const face=across(-80,160,'#c48144','#ffce83','#ffde9e','#f2b56c','#b36a3a');
  const rim=across(-98,196,'#c29673','#fffbe9','#fffdf3','#ffdfab','#cca17a');
  const tinted=across(-98,196,'#004698','#0086dc','#0e73d6','#054992','#022b76');
  // Keep the top rim level and anchor every new part to it.
  const hit=(a,b)=>Math.sin(pi*progress(t,a,b));
  const dip=n===1?hit(.16,.52):0,snap=n===4?hit(.51,.68):0;
  const scale=1-.126*tube-.035*base+.017*big+(n===8?.064*hit(.44,.8):0);
  c.translate(128,126+9*lid+19*tube-1*base+5*big);
  c.translate(0,8*dip+4*snap);
  c.scale(scale*(1+.055*dip+.066*snap),scale*(1-.116*dip-.066*snap));
  over(crushed,()=>{
   path('M-16 80C-18 64 28 59 81 67Q125 67 114 83C107 92 87 85 77 94C57 106 23 98 0 96Q-46 93 -16 80Z',
    grad(8,67,86,96,'#562316','#b2440c','#fca726'),2,'#843810');
   path('M31 96Q60 102 77 91M83 72Q102 71 109 78',null,2,'#fff2b0');
   oval(99,95,6,3,'#e87915',1.7,'#ffd57b');oval(113,90,3,2,'#ffc347')
  });
  c.rotate(.044*dip+.089*crushed);
  const y=-73-9*big+19*crushed,h=78+12*big-6*crushed;
  const w=86+6*big-3*glass-pressed,b=62+10*big-6*glass-6*pressed;
  const platinum=across(-90,180,'#7888a5','#fff','#9fb0ca','#fdfaff','#7f92b0','#e4efff');
  const cobalt=across(-74,148,'#041d65','#398bff','#094bc6','#032982','#4a9cff','#05216b');
  const violet=across(-98,196,'#2c1056','#c476ff','#5620b6','#9566ef','#411385','#dba0ff','#1a0e44');
  const garnet=across(-98,196,'#37041f','#ff5376','#920623','#e3194e','#630520','#ff4462','#42042d');
  function jewel(x,y,w,h,blue=false){
   c.save();c.translate(x,y);c.scale(w/10,h/14);
   const p=path('M0 -14L10 0L0 14L-10 0Z',blue?'#0c50fe':'#7a29df',2.4,'#fff1ff');
   if(!blue)over(ruby,()=>fill(p,'#e6003f'));
   path('M0 -14L0 1L-10 0Z','#ffffff92');path('M0 1L10 0L0 14Z','#17083198');
   c.restore()
  }
  // Only cut into the alpha mask. Retain the construction details that
  // distinguish cups with the same outer shell at profile size.
  function inset(draw){
   if(!silhouette)return;
   c.save();c.globalCompositeOperation='destination-out';c.globalAlpha=.6;
   draw();c.restore()
  }
  const wave='M-93 34Q-44 65 17 42T98 45';
  const chevrons='M-81 38L-54 57L-27 36L0 57L27 36L54 57L81 38';
  const leaf='M35 -15Q55 -60 80 -46Q84 -3 50 24Q35 7 35 -15Z';
  const foot=h+7;
  if(base){
   c.save();c.translate(-300*(1-base),foot);
   oval(0,8,96+9*big,23,rim,7);over(big,()=>oval(0,8,96+9*big,23,tinted,7,dark));
   oval(0,0,96+9*big,21,'#ffe9b6',4,'#785044');over(big,()=>oval(0,0,96+9*big,21,'#34d7f0',4,dark));
   over(facets,()=>{
    const plate=oval(0,8,105,23,violet,7,'#111831');
    over(ruby,()=>fill(plate,garnet));
    over(crown,()=>fill(plate,cobalt));
    oval(0,0,105,21,platinum,4,'#374467');
    for(let i=-3;i<=3;i++)jewel(25*i,26-i*i*.68,10,5,crown>.5)
   });
   if(!silhouette){
    c.beginPath();c.ellipse(0,7,96+9*big,23,0,.15,pi-.15);
    c.strokeStyle=across(-100,200,'#fff2','#fff','#fff5','#fff','#fff3');c.lineWidth=2.8;c.stroke()
   }
   oval(0,0,81+9*big,15,'#65312066');
   if(facets)inset(()=>{
    path('M-91 8Q0 32 91 8',null,8);
    for(let i=-3;i<=3;i++)oval(25*i,26-i*i*.68,7,5,'#000')
   });
   c.restore()
  }
  const wall=new Path2D();
  wall.moveTo(-w,y);
  // Morph the upper two arcs into a rounded shoulder below the collar.
  function curve(from,to){
   wall.bezierCurveTo(...from.map((v,i)=>v+(to[i]-v)*pressed))
  }
  curve([-w+11+51*crushed,y+51,-b-9-24*crushed,h-75,-b-6+22*crushed,h-49],[-87,-27,-87,-23,-78,-17]);
  curve([-b-4-22*crushed,h-30,-b-4,h-11,-b,h],[-71,20,-65,75,-60,90]);
  wall.bezierCurveTo(-b+4,h+24-7*glass,b-4,h+24-7*glass,b,h);
  curve([b+3+13*crushed,h-15,b+4-27*crushed,h-33,b+6+7*crushed,h-52],[65,75,71,20,78,-17]);
  curve([b+9+12*crushed,h-74,w-8-56*crushed,y+51,w,y+12*crushed],[87,-23,87,-27,88,-82]);
  wall.closePath();
  fill(wall,face,12,'#fff8eacc');
  c.save();c.clip(wall);
  over(1-clean,()=>{
   fill(wall,across(-82,164,'#935928','#d4a266','#f2ca8d','#d5a261','#ad713d','#e3b478'));
   path('M-78 54Q-4 82 73 54M-73 62Q-4 90 72 62',null,2.7,'#88522088')
  });
  over((1-crushed)*(1-clean),()=>{
   path('M-85 51Q-59 32 -47 57T22 46Q56 24 78 47V109H-80Z',
    grad(0,40,0,94,'#9b602d','#6d351c'));
   path('M-62 -41L-12 -21L27 -43L74 -34M-69 24L-28 33L50 17',null,4,'#71472d93')
  });
  over(clean*(1-paint),()=>{
   fill(wall,across(-88,176,'#aa6531','#ffe4b9','#ffeac6','#d39656'));
   for(let j=-9;j<=9;j++){
    const x=79*Math.sin(j*.16);
    path('M'+x+' -41L'+x*.815+' 54',null,3,'#a85c263d')
   }
   path('M-86 -47Q0 -18 86 -47M-75 45Q0 77 75 45',null,4,'#fff2d6');
   path('M-86 -43Q0 -14 86 -43M-75 49Q0 81 75 49',null,2.4,'#ad6329')
  });
  over(crushed,()=>{
   path('M-83 -36L-54 -17L-8 -31L46 -9L21 6L-25 16L-73 3ZM71 12L27 36L-10 18L13 43L68 62Z','#693019ae');
   path('M-66 -12L-48 5L-2 -3L-30 15L-73 4ZM-53 40L-33 50L-42 71ZM20 5L63 -20L31 7Z','#ffde98');
   path('M-74 61Q-12 79 16 56Q24 62 32 33Q38 22 42 45L53 55L79 48V98H-80Z',
    grad(-52,64,69,65,'#843314','#54200c','#bf530d'));
   path('M36 37Q30 52 41 59M34 79L52 76',null,3,'#ffb656')
  });
  if(paint){
   c.save();
   c.translate(0,120-237*paint);
   const wash=new Path2D('M-122 0 Q-75 -25 -33 -5T55 -8T122 -5V300H-122Z');
   c.clip(wash);c.translate(0,-120+237*paint);fill(wall,sky);
   path('M-102 44Q-49 75 4 53T110 58L110 80Q49 50 -2 73T-103 61Z','#46e9fc');
   path('M-98 77Q-44 99 30 77L101 71V100H-98Z','#129de1');
   path(wave,null,3,'#cbfaff');
   over(big,()=>{
    for(let i=-6;i<=6;i++){
     const x=14*i;
     path('M'+x+' -37L'+x*.85+' 47',null,4,'#032b784d')
    }
    path('M-93 -69Q0 -39 93 -69',null,10,across(-90,180,'#3f79bc','#d5faff','#27659b','#84ebff'))
   });
   over(metal,()=>{
    path('M-93 -69Q0 -39 93 -69M-81 67Q0 95 81 67',null,10,chrome);
    path(chevrons,null,5,chrome)
   });
   c.restore()
  }
  over(glass,()=>{
   fill(wall,across(-81,162,'#07588b','#77f8ff','#2588ba','#8cebff','#055885'));
   for(let j=0;j<7;j++){
    const x=(j-3.5)*24,z=(j-3.5)*19;
    const rise=phase(10,.08+Math.abs(j-3)*.071,.55+Math.abs(j-3)*.08);
    c.save();c.translate(0,(h-3)*(1-rise));c.scale(1,rise);
    const p=new Path2D();p.moveTo(x,-43);p.lineTo(x+24,-43);p.lineTo(z+19,h-3);p.lineTo(z,h-3);p.closePath();
    fill(p,grad(x,-44,z,h,'#033869','#167dad',j%2?'#66e9fa':'#1caccd','#daffff'),3,'#a4fcff');c.restore();
   }
   path('M-97 -62Q0 -32 97 -62L93 -43Q0 -19 -93 -43Z','#104e8f');
   path('M-93 -44Q0 -17 93 -44M-75 79Q0 101 75 79',null,5,'#c6fbff')
   path('M-76 38L-60 69L-40 42L-20 73L0 47L20 73L40 42L60 69L76 38',null,3,'#e1ffff')
  });
  over(pressed,()=>{
   fill(wall,across(-87,174,'#103b85','#afdeff','#2852a2','#84bdf8','#14448d','#b2dcfa','#23487f'));
   over(graphite,()=>fill(wall,across(-87,174,'#080e23','#4c5369','#1a1b31','#394360','#10121f','#52566c','#080b12')));
   for(let j=-2;j<=2;j++){
    const x=31*j,z=24*j,top=-11-1.6*j*j;
    const flute=new Path2D();
    flute.moveTo(z-11,80);flute.lineTo(x-14,top+17);
    flute.bezierCurveTo(x-14,top-5,x+14,top-5,x+14,top+17);
    flute.lineTo(z+11,80);
    fill(flute,across(x-15,30,'#061d5199','#15518a26','#6bddff47'),2.6,'#adffff90')
   }
   path('M-75 72Q0 91 75 72L67 87Q0 111 -67 87Z','#81baff70',3,'#ecffffce')
  });
  over(belt,()=>{
   const top=69-45*pressed,bottom=86-20*pressed;
   const band=new Path2D();band.moveTo(-79,top);band.quadraticCurveTo(0,top+21,79,top);
   band.lineTo(79,bottom);band.quadraticCurveTo(0,bottom+23,-79,bottom);band.closePath();
   fill(band,cobalt,4,'#c9eeff')
  });
  over(etched,()=>{
   for(const side of [-1,1]){
    c.save();c.scale(side,1);
    const petal=path(leaf,null,3,'#dcf5ff');
    over(sapphire,()=>{
     fill(petal,cobalt);
     path('M37 -16L75 -41L54 21Z','#518dff');path('M38 -15L52 20L70 -19Z','#072eaa')
    });
    over(lace,()=>{
     fill(petal,null,5,platinum);
     path('M5 -57Q44 -17 78 -53M26 27Q52 -11 78 17M4 78Q18 61 46 79T88 77',null,4,platinum)
    });
    path('M39 -12L61 -36L79 -9L55 15Z',null,3,'#e0f2ff');
    over(lidStone,()=>jewel(57,-10,14,21));c.restore()
   }
   for(let i=-2;i<=2;i++){
    c.save();c.translate(i*29,56-1.8*i*i);
    path('M-15 0L0 -18L15 0L0 18Z',null,lace>0?3+2*lace:3,'#e4f6ff');
    gem(0,0,8);over(lidStone,()=>jewel(0,0,10,13));c.restore()
   }
  });
  path('M-76 -96L-58 -86L-42 80L-51 80Z','#fffbe947');
  path('M-62 -40L-57 -12',null,6,'#fffcddc9');
  path('M80 -56L61 90L47 94Q75 12 61 -55Z','#17143326');
  inset(()=>{
   if(paint&&!metal)path(wave,null,9);
   if(big&&!metal)path('M-56 -37L-48 35M-28 -37L-24 37M28 -37L24 26M56 -37L48 20',null,7);
   if(metal&&!glass)path(chevrons,null,9);
   if(glass&&!pressed)path('M-60 -43L-48 70M-36 -43L-29 70M36 -43L29 70M60 -43L48 70',null,7);
   if(belt)path(pressed?'M-79 24Q0 45 79 24M-79 66Q0 89 79 66':'M-79 69Q0 90 79 69',null,8);
   if(etched){
    for(const side of [-1,1]){
     c.save();c.scale(side,1);
     path(leaf,sapphire?'#000':null,7);
     if(lace)path('M6 -53Q37 -18 66 -46M19 24Q47 -8 75 13',null,8);
     c.restore()
    }
    if(graphite)for(let i=-1;i<=1;i++){
     c.save();c.translate(i*29,56-1.8*i*i);
     path('M-10 0L0 -13L10 0L0 13Z',ruby?'#000':null,6);c.restore()
    }
   }
  });
  c.restore();fill(wall,null,7,paint>.55?dark:ink);
  for(const [i,[x,z,r]] of [[-36,-6,.27],[34,38,-.22]].entries()){
   const stick=phase(2,.23+i*.18,.57+i*.19),peel=phase(3,.14+i*.175,.56+i*.16);
   c.save();c.translate(x,z);c.rotate(r);
   over(1-phase(3,.04,.26),()=>{
    path('M-14 -4L-8 -8L-4 -5L4 -11L8 -6L16 -4L11 1L12 6L4 5L-4 10L-7 6L-15 5Z','#351c11',3,'#ffd696')
   });
   if(stick>0&&peel<1){
    const shift=(i?1:-1)*(1-stick+peel);
    const arc=Math.sin(pi*(stick+peel));
    c.translate(124*shift,((i?62:-82)*(1-stick))-132*peel-31*arc);
    c.rotate(shift*1.19);c.scale(.79-.36*peel,.73+.11*arc);
    const patch=new Path2D();patch.roundRect(-29,-22,58,44,6);
    fill(patch,'#bd7339',5,'#703725');
    path('M-18 0L18 0',null,4,'#64311b');
    path('M-14 -6L-11 5M-4 -5L-1 6M7 -6L11 5',null,3,'#fff1c7');
    const seam=new Path2D();seam.roundRect(-22,-15,44,30,4);c.setLineDash([6,5]);fill(seam,null,3,'#ffe9b6');
    inset(()=>{c.setLineDash([]);fill(patch,null,10)})
   }
   c.restore()
  }
  c.save();c.translate(0,y);
  const lip=new Path2D();lip.moveTo(-w,1);
  lip.bezierCurveTo(-w,-25-8*crushed,-10,-22,w*.39,-15+13*crushed);
  lip.bezierCurveTo(w,-11+15*crushed,w+18,-3,w-7,9+4*crushed);
  lip.lineTo(w-7-19*crushed,9+24*crushed);
  lip.lineTo(w-7-28*crushed,9+2*crushed);
  lip.bezierCurveTo(35,25-19*crushed,-79,26+7*crushed,-w,1);
  fill(lip,null,17);fill(lip,grad(0,-14,0,14,'#60341d','#c38e55'),7,'#ffe1a0');
  if(lid){
   c.save();c.translate(-46*(1-lid),-131*(1-lid)-(n===4?9*hit(.55,.74):0));
   c.rotate(.52*(1-lid));c.scale(w/86,1);
   const cap=path('M-96 2Q-96 -14 -84 -17L-79 -28Q-75 -39 0 -39Q75 -39 79 -28L84 -17Q96 -14 96 2L96 9C83 32 -83 32 -96 9Z',rim,7);
   over(big,()=>fill(cap,tinted,7,dark));
   oval(0,-18,82,18,'#fff0c8',5,'#9b6343');
   over(big,()=>oval(0,-18,82,18,grad(0,-36,0,-1,'#c5ffff','#00d5fc'),5,dark));
   over(1-lidStone,()=>{
    for(let i=-7;i<=7;i++){
     const x=12*i,z=5-11*(x/86)**2;
     path('M'+x+' '+z+'v11',null,4,big>.5?'#15357299':'#8a501f82')
    }
    oval(0,-18,53,11,null,2.7,big>.5?'#076aa5':'#cfa075')
   });
   over(metal*(1-glass),()=>path('M-92 3Q-6 28 92 3',null,7,chrome));
   over(lidStone,()=>{
    fill(cap,violet,7,'#191234');
    over(ruby,()=>fill(cap,garnet));
    oval(0,-18,82,18,platinum,4,'#313657');
    for(let i=-3;i<=3;i++)jewel(25*i,7-1.2*i*i,12,10)
   });
   path('M-87 0Q-43 19 86 0',null,4,cream);
   path('M-64 -19Q-54 -26 -24 -26',null,6,'#fff');
   oval(0,-18,19,7,'#263143');
   if(lidStone)inset(()=>{
    for(let i=-3;i<=3;i++){
     c.save();c.translate(25*i,7-1.2*i*i);
     path('M0 -10L10 0L0 10L-10 0Z','#000');c.restore()
    }
   });
   if(tube){
    c.save();c.translate(0,-20);c.rotate(n===5?-.22*hit(.52,.74)+.1*hit(.74,.93):0);
    c.scale(1,tube);c.translate(0,20);
    c.beginPath();c.rect(-30,-120,30+112*tube,123);c.clip();
    const stem=new Path2D('M0 -20V-49Q0 -75 28 -75H55');
    fill(stem,null,30,ink);fill(stem,null,19,'#fff8dd');
    over(1-big,()=>{c.lineCap='butt';c.setLineDash([8,12]);fill(stem,null,19,'#f87831')});
    over(big,()=>{c.lineCap='butt';c.setLineDash([14,12]);fill(stem,null,19,'#207de3')});
    over(metal,()=>fill(stem,null,20,grad(0,-86,0,-25,'#fe94f9','#fffcdf','#45cdff','#903aff','#b5ffff','#ff9798')));
    over(straw,()=>fill(stem,null,20,grad(-6,-43,12,-36,'#98defc','#faffff','#68a5bd')));
    over(facets,()=>{
     fill(stem,null,20,grad(0,-83,21,-24,'#5d239d','#f7ddff','#952ee7','#dd99ff','#44177d'));
     over(ruby,()=>fill(stem,null,20,garnet));
     over(crown,()=>fill(stem,null,19,platinum));
     over(ruby,()=>{
      c.lineCap='butt';c.setLineDash([4,5]);fill(stem,null,23,'#45122f');
      c.setLineDash([]);fill(stem,null,8,'#fc2a52')
     })
    });
    path('M-5 -28V-49Q-5 -80 27 -80H49',null,4,'#ffffffcd');
    oval(56,-75,6,12,'#183959',4,ink);
    if(straw)inset(()=>{
     if(ruby){c.lineCap='butt';c.setLineDash([6,9])}
     fill(stem,null,ruby?22:7)
    });
    c.restore()
   }
   if(crown){
    c.save();c.scale(1,crown);
    for(let j=-2;j<=2;j++){
     c.save();c.translate(j*37,-1-2*j*j);
     path('M-19 0Q-20 -25 0 -49Q20 -25 19 0Z',garnet,4,platinum);
     jewel(0,-19,12,18);jewel(0,-48,8,10,true);c.restore()
    }
    c.restore()
   }
   c.restore()
  }
  c.restore();
  if(logo&&!silhouette){
   c.save();c.translate(0,-14*pressed);
   c.save();c.translate(192*(1-logo),14-51*Math.sin(logo*pi));c.rotate(-2.87*(1-logo));
   const grow=1+.101*big+(n===6?.21*hit(.61,.78):0);c.scale(grow,grow);
   over(1-glass,()=>oval(0,0,44,44,'#082c66',5,metal>.5?chrome:cream));
   over(1-paint,()=>oval(0,0,39,39,null,2.5,'#f7b755'));
   over(silver,()=>{
    const stone=new Path2D();
    for(let j=0;j<24;j++){
     const r=j%2?40:46;stone.lineTo(r*Math.cos(j*pi/12),r*Math.sin(j*pi/12))
    }
    stone.closePath();fill(stone,'#141633de',4,platinum)
   });
   const sign=new Path2D('M-19 -9L-13 22H13L19 -9M-24 -11H24M-19 -14Q-19 -20 -10 -20H13Q19 -20 19 -14M5 -12L10 -28H18');
   fill(sign,null,9,'#042b53');
   fill(sign,null,5,cream);
   over(metal,()=>fill(sign,null,6,chrome));
   path('M-12 -1Q-6 3 2 0T12 -1L10 15H-10Z','#12edff');
   over(glass,()=>fill(sign,null,6,'#efffff'));
   over(silver,()=>{
    c.save();c.translate(2,3);fill(sign,null,7,'#082340');c.restore();
    fill(sign,null,7,grad(-18,-24,17,17,'#5797c8','#fff','#90c6eb','#eaffff','#76b9ef'));
    fill(sign,null,2,'#fff');
    path('M-12 -1L0 3L12 -1L10 15H-10Z','#9cd8f7');
    path('M-12 -1L0 3L-10 15ZM0 3L12 -1L10 15Z','#fff');
    path('M-10 15L0 3L4 15Z','#346998')
   });
   c.restore();c.restore()
  }
  if(n===14&&t>0&&t<1)over(hit(.17,.74),()=>{
   for(const x of [-60,-26,0,26,60])gem(x,44-67*Math.sin(pi*t+x*.12),21)
  });
  over(metal,()=>{gem(-45,-2-28*pressed,12);gem(63,y-81,10)});
  over(glass,()=>{gem(58,45,14);gem(-23,70,7)});
  over(facets,()=>{gem(-4,y-56,11);gem(23,-13,10);gem(-35,32,8)});
  c.restore()
 }
 // Never put a full badge behind a filter. The profile only receives the
 // cup's alpha mask, with no frame, lettering, glints or colour data.
 function silhouette(level){
  if(!silhouettes.has(level)){
   const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
   const c=canvas.getContext('2d');c.scale(size/256,size/256);
   // Centre the taller cups and their coasters in the plain badge.
   if(level>=8)c.translate(0,-10);
   illustrate(c,level,1,true);
   silhouettes.set(level,canvas.toDataURL())
  }
  return silhouettes.get(level)
 }
 function image(level){
  if(!cache.has(level)){
   const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
   draw(canvas,level);cache.set(level,canvas.toDataURL())
  }
  return cache.get(level)
 }
 function setFinish(host,level,withRim=true){
  if(!host||!Number.isInteger(level)||level<1||level>cupLevels.max)return;
  const {light,mid,dark,night,body,shine,rim,aperture}=finish(level);
  host.dataset.cupFinish=level;
  for(const [name,value] of Object.entries({light,mid,dark,night,body,shine}))
   host.style.setProperty('--cup-'+name,value);
  if(withRim){
   host.style.setProperty('--cup-rim','url("'+rim+'")');
   host.style.setProperty('--cup-aperture','url("'+aperture+'")')
  }
 }
 // Draw the same paths at any intermediate pose, independently of the
 // earned-level reveal. Origin and scale belong to the profile scene.
 function drawPose(c,pose){
  illustrate(c,1,1,false,pose)
 }
 function trim(){
  // Only derived illustrations. Do not change XP, level or reveal history.
  rims.clear();silhouettes.clear();finishes.clear();cache.clear()
 }
 return {image,silhouette,draw,paint,duration,size,finish,setFinish,drawPose,material,trim}
})();
