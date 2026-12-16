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
  }else if(n===1&&d<20){
   const edge=new Path2D('M26 10L63 6L68 16L74 7L114 8L128 5L143 11L162 8L200 10L209 5L230 10L243 24L246 42L242 58L249 82L242 93L250 112L247 152L239 159L245 164L248 197L245 221L231 239L205 249L159 244L142 249L124 243L108 249L99 238L90 246L53 243L30 246L14 231L9 207L12 170L4 153L11 139L7 112L11 97L4 82L11 66L7 39L14 19Z');
   const a=(256-2*d)/246;p.addPath(edge,new DOMMatrix([a,0,0,a,128*(1-a),128*(1-a)]))
  }else p.roundRect(d,d,256-2*d,256-2*d,Math.max(4,[0,40,44,48,55,61,55,55,63,61][n]-d));
  return p
 }
 function glint(c,x,y,r,tone='#fff'){
  if(r<=0)return;
  c.save();c.translate(x,y);c.scale(r,r);
  c.fillStyle=tone;c.fill(new Path2D('M0 -1.28Q.08 -.09 1 0Q.08 .09 0 1.28Q-.08 .09 -1 0Q-.08 -.09 0 -1.28'));c.restore()
 }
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
  const colors=[null,
    ['#f3c477','#a45834','#4c2423'],['#ffdd9b','#d88447','#602b28'],
    ['#fff0c7','#f7b468','#9c4929'],['#fffefa','#fbe4b7','#b37748'],
    ['#fff4d3','#ffe8ab','#b37445'],['#ffeed1','#f3ac52','#853c23'],
    ['#9fffff','#149bf5','#102e8d'],['#f5ffff','#00ecff','#0047bc'],
    ['#ffdaff','#69f5ff','#4927a4'],['#efffff','#86faff','#0074bc'],
    ['#c3ffff','#19d9de','#035878'],['#bafbff','#157de7','#082d86'],['#86f4ff','#117992','#0f2144'],
    ['#e1ddff','#44395d','#0d0a22'],['#ecfdff','#68aacf','#0a3060']][n];
  const [light,mid,dark]=colors;
  const steel=diag('#ffb6fa','#fffbd9','#4cefff','#635aff','#fdaaff','#fff','#73cfff','#3846bd','#e09dff','#ffe8b7','#78f7ff');
  band(4,vertical(mid,dark),n<6?brown:navy,4);
  c.save();c.clip(outer);
  c.translate(0,-5);
  band(5,n===9?steel:vertical(light,mid,light,mid,dark));
  c.restore();
  c.save();c.clip(outer);
  if(n<=3){
   // Paper fibres and the different thicknesses along the torn edge.
   band(9,diag(light,mid,light,mid,dark,mid),dark,2);
   for(let j=0;j<800;j++){
    const x=(j*31.737)%256,y=(j*j*.71+13*j)%256;
    c.fillStyle=j%3?'#5c240b31':'#fffad888';c.fillRect(x,y,j%7+1,.9)
   }
   if(n===1){
    path('M7 25L42 11L21 48L42 29L15 79ZM56 0L70 20L54 33L77 20L72 0ZM252 74L219 98L255 90ZM18 160L5 146L33 141ZM59 223L97 248L110 227L100 256L17 244L7 199L39 229ZM168 242L207 216L177 249Z','#793f2f');
    path('M5 86L27 63L20 89L34 96L14 93ZM200 7L243 40L217 28L227 51L194 19ZM251 162L218 143L234 169ZM100 247L124 221L119 245Z','#ffdf9a');
    path('M18 127L11 155L21 151L9 187M115 6L122 16L117 27M216 247L229 233L224 227L246 220','#58312b',4)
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
   const deep=diag('#112540','#198b9c','#acefff','#047994','#0f284c','#1294a6');
   const obsidian=diag('#040721','#49436e','#13102c','#8071a7','#0a0722','#2f2343','#08051f');
   const quartz=diag('#365e89','#edffff','#74abcc','#fff','#417da9','#c5ffff','#749fc7','#f9ffff','#4586b7');
   band(6,n===15?quartz:n===14?obsidian:n===13?deep:diag(dark,light,mid,dark,light),light,2);
   band(12,n>=14?obsidian:n===13?deep:diag(mid,dark,mid,light,mid),dark,2);
   band(17,n===15?quartz:n>=13?deep:vertical(light,mid,light),light,1.8);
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
  const inset=[0,24,23,21,21,21,22,22,24,24,25,24,24,24,24,24][n];
  band(inset-3,n<6?dark:navy,n===9?'#fff':light,2.1);
  const backdrops=[null,['#351f26','#86503c','#ec9a52'],['#452836','#974c35','#ffd18a'],
   ['#692f22','#c8763b','#fff5bc'],['#622d22','#da7839','#ffdc89'],
   ['#603441','#bf5b32','#ffcc7c'],['#052653','#1068a2','#f8c575'],
   ['#001e61','#0068c4','#52f5ff'],['#0b1165','#0535a6','#00ddfe'],
   ['#210e52','#5429a7','#fa96ff'],['#061b58','#0765a7','#69faff'],
   ['#1a344f','#3977a1','#b7f4ff'],['#031751','#1251ad','#3edaf5'],['#05192d','#15557b','#52cbc9'],
   ['#0f0b20','#372e67','#8a81db'],['#111634','#2c386b','#6adee9']][n];
  const [top,deep,floor]=backdrops;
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
 const duration=n=>[0,1.26,1.72,1.58,1.3,1.51,1.7,1.84,1.52,1.82,2.14,1.84,1.62,1.91,1.67,2.07][n];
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
 function illustrate(c,n,t,silhouette=false){
  const level=n===1?1:n-1+t;
  const phase=(n,a=.1,b=.81)=>progress(level,n-1+a,n-1+b);
  const ruined=1-phase(2,.05,.52),clean=phase(3,.1,.76);
  const lid=phase(4,.06,.55),tube=phase(5,.07,.68),base=phase(6,.03,.43),logo=phase(6,.26,.61);
  const paint=phase(7),big=phase(8),metal=phase(9),glass=phase(10,.04,.89);
  const pressed=phase(11,.06,.47),etched=phase(11,.4,.87),blue=phase(12),smoke=phase(13);
  const plateStone=phase(14,.067,.516),lidStone=phase(14,.324,.79);
  const quartz=phase(15,.049,.368),facets=phase(15,.354,.72);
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
  c.translate(128-16*ruined,126+5*ruined+9*lid+19*tube-1*base+5*big);
  c.translate(0,8*dip+4*snap);
  c.scale(scale*(1+.055*dip+.066*snap),scale*(1-.116*dip-.066*snap));
  if(ruined){
   c.save();c.translate(41,85);c.scale(ruined,ruined);
   path('M-65 -6C-60 -25 -4 -28 19 -20C32 -16 57 -23 67 -13C75 -4 57 -3 77 5C96 15 73 24 49 19C22 14 29 32 6 29C-12 27 -3 14 -33 15C-54 15 -82 11 -65 -6','#ff9d22',5,'#733634');
   oval(67,31,9,5,'#ffb22b',3,'#733634');oval(42,8,13,3,'#fff6b8');oval(77,-25,7,5,'#ffbd38',3,'#733634');c.restore()
  }
  c.rotate(-.128*ruined+.13*dip);
  const y=-73+15*ruined-9*big,h=78-6*ruined+12*big;
  const w=86+6*big-3*glass-pressed,b=62+10*big-6*glass-6*pressed;
  const obsidian=across(-97,194,'#090d1d','#454360','#141325','#080b1d','#383750','#110d28','#22233c');
  const foot=h+7;
  if(base){
   c.save();c.translate(-300*(1-base),foot);
   oval(0,8,96+9*big,23,rim,7);over(big,()=>oval(0,8,96+9*big,23,tinted,7,dark));
   oval(0,0,96+9*big,21,'#ffe9b6',4,'#785044');over(big,()=>oval(0,0,96+9*big,21,'#34d7f0',4,dark));
   over(plateStone,()=>{
    oval(0,8,105,23,obsidian,7,'#0c1027');
    oval(0,0,105,21,obsidian,4,'#757ca1')
   });
   if(!silhouette){
    c.beginPath();c.ellipse(0,7,96+9*big,23,0,.15,pi-.15);
    c.strokeStyle=across(-100,200,'#fff2','#fff','#fff5','#fff','#fff3');c.lineWidth=2.8;c.stroke()
   }
   oval(0,0,81+9*big,15,'#65312066');c.restore()
  }
  const wall=new Path2D();
  wall.moveTo(-w,y);
  // Crumpled kraft paper folds back out. The same lower corners form the later facets.
  // Morph the upper two arcs into a rounded shoulder below the collar.
  function curve(from,to){
   wall.bezierCurveTo(...from.map((v,i)=>v+(to[i]-v)*pressed))
  }
  curve([-w+11+39*ruined,y+51,-b-9-24*ruined,h-75,-b-6+11*ruined,h-49],[-87,-27,-87,-23,-78,-17]);
  curve([-b-4-20*ruined,h-30,-b-4,h-11,-b,h],[-71,20,-65,75,-60,90]);
  wall.bezierCurveTo(-b+4,h+24-7*glass,b-4,h+24-7*glass,b,h);
  curve([b+3+13*ruined,h-15,b+4-27*ruined,h-33,b+6+7*ruined,h-52],[65,75,71,20,78,-17]);
  curve([b+9+21*ruined,h-74,w-8-43*ruined,y+51,w,y],[87,-23,87,-27,88,-82]);
  wall.closePath();
  fill(wall,face,12,'#fff8eacc');
  c.save();c.clip(wall);
  over(1-clean,()=>{
   fill(wall,across(-72,147,'#8e4a36','#e5a060','#cc8449','#99492b'));
   path('M-92 -48Q-37 -29 -17 -49L-28 -11L-42 -23L-49 14L-107 -18Z','#6d30289c');
   path('M-77 49Q-12 81 53 53L85 28L93 106L-80 102Z','#72392a8c');
   for(const [x,z,r] of [[-48,27,6],[-37,45,3],[16,-26,5],[37,-3,3],[54,-33,7],[-24,59,5],[4,64,3]])oval(x,z,r,r,'#69362888')
  });
  over(ruined,()=>{
   path('M-84 -32L-46 -2L-3 -19L47 -8L21 5L-28 17L-64 4ZM83 16L42 34L-6 28L23 45L70 56Z','#75362ccb');
   path('M-76 -13L-44 10L0 -4L-24 13L-67 24ZM-70 31L-40 57L-57 71ZM22 7L69 -22L45 5ZM42 51L63 58L44 65Z','#ffd68a')
  });
  if(paint){
   c.save();
   c.translate(0,120-237*paint);
   const wash=new Path2D('M-122 0 Q-75 -25 -33 -5T55 -8T122 -5V300H-122Z');
   c.clip(wash);c.translate(0,-120+237*paint);fill(wall,sky);
   path('M-102 44Q-49 75 4 53T110 58L110 80Q49 50 -2 73T-103 61Z','#46e9fc');
   path('M-98 77Q-44 99 30 77L101 71V100H-98Z','#129de1');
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
  });
  over(pressed,()=>{
   fill(wall,across(-87,174,'#007897','#56fbf5','#02b6c8','#02dadb','#008ea7','#38edf6','#075784'));
   over(blue,()=>fill(wall,across(-87,174,'#052775','#229dff','#0354b6','#0869ba','#003279','#3cdfff','#072e86')));
   over(smoke,()=>fill(wall,grad(0,y,0,h,'#23c9cc','#07809d','#094576','#102749','#101b2c')));
   path('M-90 -26Q0 -7 90 -26',null,7,'#02274799');
   path('M-90 -29Q0 -10 90 -29',null,3,'#b5ffffdc');
   for(let j=-2;j<=2;j++){
    const x=31*j,z=24*j,top=-11-1.6*j*j;
    const flute=new Path2D();
    flute.moveTo(z-11,80);flute.lineTo(x-14,top+17);
    flute.bezierCurveTo(x-14,top-5,x+14,top-5,x+14,top+17);
    flute.lineTo(z+11,80);
    fill(flute,across(x-15,30,'#061d5199','#15518a26','#6bddff47'),2.6,'#adffff90')
   }
   path('M-75 72Q0 91 75 72L67 87Q0 111 -67 87Z','#81eaff70',3,'#e1ffffce')
  });
  path('M-76 -96L-58 -86L-42 80L-51 80Z','#fffbe947');
  path('M-62 -40L-57 -12',null,6,'#fffcddc9');
  path('M80 -56L61 90L47 94Q75 12 61 -55Z','#17143326');
  c.restore();fill(wall,null,7,paint>.55?dark:ink);
  for(const [i,[x,z,r]] of [[-30,-6,-.27],[27,38,.22]].entries()){
   const stick=phase(2,.23+i*.18,.57+i*.19),peel=phase(3,.14+i*.175,.56+i*.16);
   c.save();c.translate(x,z);c.rotate(r);
   over(1-phase(3,.04,.26),()=>{
    path('M-16 -7L-9 -16L-2 -12L8 -18L14 -9L21 -4L13 5L16 13L4 10L-6 17L-11 7L-21 4Z','#412435',4,'#ffd891')
   });
   if(stick>0&&peel<1){
    const shift=(i?1:-1)*(1-stick+peel);
    const arc=Math.sin(pi*(stick+peel));
    c.translate(124*shift,((i?62:-82)*(1-stick))-132*peel-31*arc);
    c.rotate(shift*1.19);c.scale(1-.48*peel,1+.11*arc);
    const patch=new Path2D();patch.roundRect(-29,-22,58,44,6);
    fill(patch,'#ffdd8a',5,'#703725');
    const seam=new Path2D();seam.roundRect(-22,-15,44,30,4);c.setLineDash([6,5]);fill(seam,null,3,'#a85733')
   }
   c.restore()
  }
  c.save();c.translate(0,y);
  const lip=new Path2D();lip.moveTo(-w,1);
  lip.bezierCurveTo(-w,-25-18*ruined,-10,-22,w*.39,-15+10*ruined);
  lip.bezierCurveTo(w,-11+20*ruined,w+18,-3,w-7,9);
  lip.bezierCurveTo(35,25-33*ruined,-79,26+7*ruined,-w,1);
  fill(lip,null,17);fill(lip,grad(0,-14,0,14,'#482335','#a55332'),7,'#ffe1a0');
  if(lid){
   c.save();c.translate(-46*(1-lid),-131*(1-lid)-(n===4?9*hit(.55,.74):0));
   c.rotate(.52*(1-lid));c.scale(w/86,1);
   const cap=path('M-96 2Q-96 -14 -84 -17L-79 -28Q-75 -39 0 -39Q75 -39 79 -28L84 -17Q96 -14 96 2L96 9C83 32 -83 32 -96 9Z',rim,7);
   over(big,()=>fill(cap,tinted,7,dark));
   oval(0,-18,82,18,'#fff0c8',5,'#9b6343');
   over(big,()=>oval(0,-18,82,18,grad(0,-36,0,-1,'#c5ffff','#00d5fc'),5,dark));
   over(lidStone,()=>{
    fill(cap,obsidian,7,'#0c1027');
    oval(0,-18,82,18,grad(-67,-30,65,-2,'#12162e','#585a7a','#1c1933','#080d1f'),4,'#747aa3')
   });
   const seam=path('M-87 0Q-43 19 86 0',null,5,cream);
   over(lidStone,()=>fill(seam,null,5,'#8185a1'));
   path('M-64 -19Q-54 -26 -24 -26',null,6,'#fff');
   oval(0,-18,19,7,'#263143');
   if(tube){
    c.save();c.translate(0,-20);c.rotate(n===5?-.22*hit(.52,.74)+.1*hit(.74,.93):0);
    c.scale(1,tube);c.translate(0,20);
    c.beginPath();c.rect(-30,-120,30+112*tube,123);c.clip();
    const stem=new Path2D('M0 -20V-49Q0 -75 28 -75H55');
    fill(stem,null,30,ink);fill(stem,null,19,'#fff8dd');
    over(big,()=>{c.lineCap='butt';c.setLineDash([14,12]);fill(stem,null,19,'#207de3')});
    over(metal,()=>fill(stem,null,20,grad(0,-86,0,-25,'#fe94f9','#fffcdf','#45cdff','#903aff','#b5ffff','#ff9798')));
    over(pressed,()=>fill(stem,null,20,grad(-6,-43,12,-36,'#98defc','#faffff','#68a5bd')));
    over(facets,()=>{
     fill(stem,null,20,grad(0,-83,21,-24,'#4279a2','#f7ffff','#60a6ce','#d7feff','#4485ab'));
     path('M-10 -25L8 -42L-9 -52ZM10 -51L-3 -67L16 -64ZM22 -84L36 -65L49 -84Z','#deffff');
     path('M10 -20L8 -42L-2 -32ZM-3 -67L16 -64L21 -83ZM23 -66L36 -65L22 -84Z','#32618c');
     path('M-8 -52L8 -42L-8 -24M14 -63L22 -84L36 -65L48 -83',null,2,'#efffff')
    });
    path('M-5 -28V-49Q-5 -80 27 -80H49',null,4,'#ffffffcd');
    oval(56,-75,6,12,'#183959',4,ink);c.restore()
   }
   c.restore()
  }
  c.restore();
  if(logo&&!silhouette){
   c.save();c.translate(0,-14*pressed);
   c.save();c.translate(192*(1-logo),14-51*Math.sin(logo*pi));c.rotate(-2.87*(1-logo));
   const grow=1+.101*big+(n===6?.21*hit(.61,.78):0);c.scale(grow,grow);
   over(1-glass,()=>oval(0,0,44,44,'#082c66',5,metal>.5?chrome:cream));
   const sign=new Path2D('M-19 -9L-13 22H13L19 -9M-24 -11H24M-19 -14Q-19 -20 -10 -20H13Q19 -20 19 -14M5 -12L10 -28H18');
   fill(sign,null,9,'#042b53');
   fill(sign,null,5,cream);
   over(metal,()=>fill(sign,null,6,chrome));
   path('M-12 -1Q-6 3 2 0T12 -1L10 15H-10Z','#12edff');
   over(glass,()=>fill(sign,null,6,'#efffff'));
   over(quartz,()=>{
    c.save();c.translate(2,3);fill(sign,null,7,'#082340');c.restore();
    fill(sign,null,7,grad(-18,-24,17,17,'#5797c8','#fff','#90c6eb','#eaffff','#76b9ef'));
    fill(sign,null,2,'#fff');
    path('M-12 -1L0 3L12 -1L10 15H-10Z','#9cd8f7');
    path('M-12 -1L0 3L-10 15ZM0 3L12 -1L10 15Z','#fff');
    path('M-10 15L0 3L4 15Z','#346998')
   });
   c.restore();c.restore()
  }
  over(etched,()=>{
   c.beginPath();c.rect(-62,20,124*etched,38);c.clip();
   c.textAlign='center';c.font='900 27px "DejaVu Sans",Arial,sans-serif';
   c.strokeStyle='#102448';c.lineWidth=6;c.strokeText('UDTL',0,52,92);
   c.fillStyle='#edffff';c.fillText('UDTL',0,52,92);
   over(quartz,()=>{
    c.fillStyle='#336488';c.fillText('UDTL',2,55,92);
    c.fillStyle=grad(-9,33,-6,53,'#fff','#95dafa','#fff','#76bbec','#ecffff');
    c.fillText('UDTL',0,52,92)
   })
  });
  over(metal,()=>{gem(-45,-2-28*pressed,12);gem(63,y-81,10)});
  over(glass,()=>{gem(58,45,14);gem(-23,70,7)});
  over(facets,()=>{gem(-4,y-56,11);gem(23,-13,10);gem(-35,32,8)});
  c.restore()
 }
 // Never put a full badge behind a filter. The profile only receives the
 // cup's opaque outline, with no frame, lettering, glints or colour data.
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
 return {image,silhouette,draw,paint,duration,size}
})();
