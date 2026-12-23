// Real-time cup workshop. World units: the tabletop is y=0, the front is +z.
const cupStudio=(()=>{
'use strict';
// The two scripts download independently. Resolve the renderer on first use
// so retrying just the missing dependency also works.
let T;
const pi=Math.PI,tau=2*pi;
const clamp=t=>Math.max(0,Math.min(1,t));
function ramp(t,a,b){const u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
const bump=(t,a,b,c)=>ramp(t,a,b)-ramp(t,b,c);
const v=(x,y,z)=>new T.Vector3(x,y,z);
function add(parent,obj,x=0,y=0,z=0){parent.add(obj);obj.position.set(x,y,z);return obj}
const group=(parent,...pos)=>add(parent,new T.Group(),...pos);
const mesh=(parent,geo,mat,...pos)=>add(parent,new T.Mesh(geo,mat),...pos);
function paint(w,h,draw){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d');draw(ctx,w,h);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex
}
function gradient(g,stops){stops.forEach(([at,color])=>g.addColorStop(at,color));return g}
// The printed artwork is wrapped around the actual wall. The two sides
// meet at the back, so the lettering follows the surface even while forming.
function artwork({i,colors:[sun,fruit,ink],finish},insulated){
 if(finishes[finish])[sun,fruit,ink]=finishes[finish];
 return paint(2048,832,(c,w,h)=>{
  const cream='#fff8da',base=i===9?'#a56227':cream;
  c.fillStyle=gradient(c.createLinearGradient(0,0,0,h),[[0,sun],[.62,fruit],[1,ink]]);
  c.fillRect(0,0,w,h);
  function wave(y,height,phase,color){
   c.beginPath();c.moveTo(0,h);
   for(let x=0;x<=w;x+=4){
    const a=2*tau*x/w;
    c.lineTo(x,y+height*(Math.sin(a+phase)+.28*Math.cos(2*a+.4)))
   }
   c.lineTo(w,h);c.fillStyle=color;c.fill()
  }
  if(['clay','raw','biscuit','graphite','blush','frost','moss','tint','dusk'].includes(finish)){
   c.globalAlpha=.55
  }else if(['sea','blue','plum','berry','violet','mint','ice','ivory','kiln','ink'].includes(finish)){
   wave(582,77,.61,cream);wave(613,77,.61,ink)
  }else if(insulated){
   wave(604,62,-.8,cream);wave(651,68,.32,sun);wave(754,42,1.35,fruit)
  }else{
   wave(669,39,1.4,sun);wave(697,38,1.5,cream)
  }
  for(const x of [0,1024,2048]){
   c.save();c.translate(x,468);c.rotate(-.11);
   // A printed pair of leaves and round bubbles, with no raised ornament.
   c.fillStyle=base;
   for(const [x,y,r] of [[-278,-120,19],[-321,-57,9],[-267,46,9],[270,4,19],[320,-40,9],[297,54,6]]){
    c.globalAlpha=.73;c.beginPath();c.arc(x,y,r,0,tau);c.fill()
   }
   c.globalAlpha=1;
   c.beginPath();c.moveTo(0,-131);c.bezierCurveTo(-45,-119,-91,-135,-97,-186);c.bezierCurveTo(-45,-192,-9,-180,0,-131);
   c.moveTo(8,-130);c.bezierCurveTo(13,-186,54,-211,109,-209);c.bezierCurveTo(103,-156,60,-121,8,-130);c.fill();
   c.transform(1,0,-.085,1,0,0);c.scale(1.05,1);
   c.font='900 139px "DejaVu Sans",Arial,sans-serif';c.textAlign='center';c.lineJoin='round';
   c.fillStyle=base;c.strokeStyle=base;c.lineWidth=7;
   c.strokeText('UDTL',0,17);c.fillText('UDTL',0,17);

   c.restore()
  }
 })
}
// Smooth daylight shading. All lights are in view space and stay fixed when
// the cup rotates. Linear texture data is converted to display RGB here.
const vert=`
 #ifdef OBSIDIAN
 uniform float obsidian;
 #endif
 #ifdef FORMING
 attribute vec3 priorPoint,priorNormal;
 attribute vec2 priorUv;
 uniform float phase;
 #endif
 varying vec3 N,P,L;
 varying vec2 U;
 #ifdef PAPER
  varying vec3 localEye;
 #endif
 void main(){
  vec3 coord=position,norm=normal;U=uv;
  #ifdef FORMING
   coord=mix(priorPoint,position,phase);
   norm=mix(priorNormal,normal,phase);
   U=mix(priorUv,uv,phase);
  #endif
  #ifdef OBSIDIAN
   // Machine twelve flats into the outer stone, leaving the central
   // socket circular so it still meets the neck of the straw.
   float angle=atan(coord.x,coord.z+.00001);
   float face=fract(angle*1.909859+.5)-.5;
   coord.xz*=mix(1.,.965926/cos(.523599*face),obsidian*smoothstep(.33,.86,length(coord.xz)));
  #endif
  vec4 p=modelViewMatrix*vec4(coord,1.);
  P=p.xyz;N=normalMatrix*norm;L=coord;
  #ifdef PAPER
   // Transform the view ray into the rotating cup's local frame.
   localEye=-p.xyz*mat3(modelViewMatrix);
  #endif
  gl_Position=projectionMatrix*p;
 }`;
const frag=`
 varying vec3 N,P,L;
 varying vec2 U;
 uniform vec3 tint;
 uniform float gloss,coat,occlusion,series;
 uniform sampler2D label;
 #ifdef FINISHING
  uniform sampler2D groundCoat;
  uniform float progress,path;
 #endif
 #ifdef GLEAM
  uniform float band,heat;
 #endif
#ifdef PAPER
 uniform sampler2D kraft, emblem, backdrop;
 varying vec3 localEye;
 uniform vec2 drink;
 uniform float heightOfCup;
 // Both the sight glass and the open mouth sample the same local waterline.
 // The two long waves are phase-locked to the deformed wall, not a timer.
 uniform vec3 fluidWave;
 float liquidSurface(vec2 p){
  float h=heightOfCup*(.109+.782*drink.x)+dot(p,vec2(drink.y,fluidWave.x));
  if(fluidWave.y>0.)h+=fluidWave.y*(sin(4.3*p.x+2.6*p.y+fluidWave.z)
    +.47*sin(5.2*p.y-2.1*p.x-1.42*fluidWave.z));
  return h;
 }
 uniform vec2 screen;
 uniform float soil, wearAmount, blue, grow, glossLogo, crystal, badge;
 uniform float polish, laser, cobalt, smoke, relief;
 uniform float crush, repair, fresh, press, alloy, glimmer;
 float splitPaper(vec2 q){
  float t=atan(q.y,q.x+.00001);
  return length(q)-.13*sin(7.*t)-.06*cos(17.*t+1.6)-.08*sin(4.*t);
 }
#endif
#ifdef SPILL
 uniform float ripple;
 uniform vec2 impact;
#endif
#ifdef OBSIDIAN
 uniform float obsidian;
#endif
#ifdef GRIP
 uniform float glaze, prism, frost, midnight;
#endif
#ifdef COASTER
 uniform float cork;
#endif
#ifdef QUARTZ
 uniform float cut,flash;
 uniform sampler2D backdrop;
 // Internal triangular faces redirect the studio light. A moving reflection
 // follows the camera across the clear crown and the darker bevels.
 vec3 quartz(vec3 n,vec3 e,vec2 cell){
  vec2 tile=fract(cell+.19*e.xy);
  vec2 face=step(vec2(tile.x),vec2(tile.y,1.-tile.y));
  vec3 plane=normalize(n+vec3((face-.5)*.39,0.));
  vec3 ray=refract(-e,plane,.647);
  vec3 reflected=reflect(-e,plane);
  vec2 sampleUv=clamp(.5+.73*ray.xy+.36*reflected.xy,.015,.985);
  vec3 sky=pow(texture2D(backdrop,sampleUv).rgb,vec3(.45455));
  float horizon=smoothstep(-.52,.47,reflected.y-.24*reflected.x);
  float caustic=.5+.5*cos(8.*reflected.x-3.1*reflected.y);
  float sparkle=pow(caustic,9.);
  float edge=pow(1.-clamp(dot(n,e),0.,1.),1.8);
  vec3 ice=mix(vec3(.12,.43,.64),vec3(.84,.966,1.),.26+.5*horizon+.21*caustic);
  ice=mix(ice,sky,.27)+vec3(.03,.065,.09);
  float inset=min(abs(tile.x-tile.y),abs(tile.x+tile.y-1.));
  ice*=.83+.18*smoothstep(-.21,.66,reflected.y)+.11*sin(cell.y*2.7+reflected.x);
  ice+=vec3(.21,.32,.38)*exp(-23.*inset)*(.35+.65*caustic);
  ice=mix(ice,vec3(.058,.266,.433),edge*.97);
  // Split highlights along opposite bevels of the rock crystal.
  ice+=vec3(.44,.26,.56)*exp(-23.*abs(reflected.x-.46));
  ice+=vec3(.31,.22,.07)*exp(-31.*abs(reflected.x+.58));
  ice+=vec3(.75,.94,1.)*(.46*sparkle+.32*exp(-19.*abs(reflected.y-.51)));
  return ice;
 }
#endif
#if defined(PAPER) || defined(TUBING)
 // Bands of reflected light, dark below the horizon, with thin-film colour.
 vec3 mirror(vec3 r,float facing,float y){
  float k=1.43*r.y+.316*r.x+.36*cos(3.5*r.x+y*3.);
  vec3 iris=.58+.42*cos(5.83*k+4.4*r.x+vec3(.2,2.035,4.22));
  float env=.32+.54*smoothstep(-.18,.24,k)+.42*exp(-7.*abs(k+.639))-.175*exp(-14.*abs(k-.37));
  float lights=pow(abs(sin(5.2*r.x+2.35*r.y+.83*y)),14.);
  vec3 steel=mix(vec3(.43,.58,.77),vec3(.91,.982,1.),smoothstep(-.47,.62,r.y));
  return env*mix(steel,iris,.62)+vec3(.19,.25,.42)*lights+.178*iris+.41*pow(1.-facing,3.);
 }
#endif
#ifdef TUBING
 uniform float metal, colorFill, tubeBand;
#endif
#ifdef PAPER
 // A sight glass in the paper sleeve gives way to the transparent wall.
 // Height is measured in cup space. Surface depth depends on the ray chord,
 // so the far edge stays visible when the camera looks down into the drink.
 vec3 infusion(vec3 shell,vec3 n,vec3 r,float facing,float glass,float ink){
  float a=6.2831853*(U.x-.5);
  float offset=a-.916*badge;
  offset+=crush*(.472+.054*sin(14.*U.y)+.019*cos(58.*U.y));
  vec2 metric=vec2(offset,(U.y-.5)*2.);
  float bezel=length(vec2(metric.x,max(abs(metric.y)-.65,0.)))-.139;
  float aa=clamp(fwidth(bezel),.003,.045);
  bezel+=crush*(.04+.013*sin(81.*U.y));
  float pane=1.-smoothstep(-aa,aa,bezel);
  float tick=abs(fract(U.y*10.+.5)-.5);
  float ruler=(1.-smoothstep(.033,.073,tick))*(1.-smoothstep(.041,.062,abs(offset-.211)));
  ruler*=smoothstep(.12,.2,U.y)*(1.-smoothstep(.8,.88,U.y));
  vec3 surround=mix(shell,shell*.57,ruler);
  surround+=.19*exp(-69.*abs(bezel-.038));
  surround*=1.-.56*exp(-65.*abs(bezel-.012));
  vec3 empty=vec3(.17,.117,.081)+vec3(.31,.245,.17)*facing;
  empty=mix(empty,vec3(.044,.15,.25),blue);
  empty+=vec3(.12,.158,.22)*smoothstep(.02,.135,abs(offset));
  vec3 clearWall=mix(mix(surround,empty,pane),shell,max(glass,crush));
  vec3 ray=normalize(localEye);
  float top=liquidSurface(L.xz)/heightOfCup;
  float depth=length(L.xz);
  float bend=dot(L.xz,ray.xz)/max(.3,depth);
  float line=mix(U.y,L.y/heightOfCup,max(crush,repair))-top;
  float span=max(.004,1.52*depth*ray.y*max(bend,0.)/heightOfCup)*glass;
  float dist=line-span;
  float edge=max(.003,min(.014,fwidth(dist)));
  float surface=smoothstep(-edge,edge,line);
  float volume=(1.-smoothstep(-edge,edge,dist))*smoothstep(0.,.04,drink.x);
  float head=exp(-19.*abs(line));
  // Amber in the light, blood orange in the thickest part of the drink.
  vec3 juice=mix(vec3(.71,.184,.029),vec3(1.,.559,.064),.28+.58*head+.12*cos(5.*n.x));
  juice+=vec3(.34,.306,.059)*exp(-9.*abs(U.y-.142));
  juice=mix(juice,vec3(1.,.721,.187)+vec3(.13,.25,.07)*bend,.78*surface);
  juice+=vec3(.54,.65,.37)*(exp(-156.*abs(line))+.55*exp(-96.*abs(dist)));
  // Microbubbles live in cylindrical coordinates and move with the pour.
  vec2 uv=vec2(a*5.093,U.y*12.-.48*drink.x);
  vec2 id=floor(uv);
  float seed=fract(sin(dot(mod(id,vec2(32.,29.)),vec2(3.38,7.127)))*432.208);
  float dotR=length(fract(uv)-vec2(.21+.55*seed,.48+.23*sin(49.*seed)));
  juice+=vec3(.427,.513,.292)*smoothstep(.51,.91,seed)*(1.-smoothstep(.042,.128,dotR))*(1.-surface);
  float bottom=smoothstep(.058,.107,U.y);
  // The coloured glass filters the liquid. Leave its bevels visible even
  // with a full cup, and keep the etched white lines clear of the drink.
  float tintDepth=polish*(.11+.08*cobalt+.08*smoke);
  juice*=1.-tintDepth*vec3(.16,.29,.26);
  vec3 contents=mix(clearWall,juice,volume*bottom*mix(pane,.81-tintDepth*.28,glass)*(1.-.88*ink));
  // On the torn cup the paper wicks up the drink around the seam. Leave
  // the ridges of the paper visible through the thin, glossy stream.
  float wick=exp(-6.*abs(offset))*(1.-smoothstep(-.02,.08,line));
  vec3 fibres=shell*(1.-vec3(.31,.61,.79)*wick);
  vec3 stream=fibres*(.63+.77*juice)+.23*juice;
  stream+=vec3(.65,.53,.26)*exp(-55.*abs(offset+.047))*(.36+.64*facing);
  contents=mix(contents,mix(fibres,stream,volume*bottom*pane),crush);
  float gleam=exp(-108.*abs(offset+.082))+.31*exp(-102.*abs(offset-.108));
  contents+=vec3(.53,.61,.66)*gleam*pane*(1.-glass)*(1.-crush)*(.44+.42*U.y);
  contents+=glass*volume*(.069+.34*abs(n.x))*shell;
  return contents;
 }
 vec3 cutGlass(vec3 n,vec3 e,vec3 r,float facing,float y,float a){
  // The bevels bend the image of the table and trees differently on each face.
  vec2 q=gl_FragCoord.xy/screen;
  q.y=.5+(q.y-.5)*screen.y/screen.x;
  vec2 refracted=vec2(.5-.53*(q.x-.5)+.163*n.x-.105*r.x,.493+.415*(q.y-.48)+.062*n.y-.026*r.y);
  vec3 env=pow(texture2D(backdrop,clamp(refracted,.0,1.)).rgb,vec3(.45455));
  float side=pow(1.-facing,2.);
  float lip=smoothstep(.806,.85,y);
  float thick=1.-smoothstep(.032,.153,y);
  float turn=abs(fract(a*14./6.2831853+.5)-.5);
  float edge=smoothstep(.433,.495,turn)*(1.-lip);
  float bar=smoothstep(.386,.99,cos(r.x*12.7+r.y*3.))*max(.2,1.-.53*abs(r.x));
  float rim=exp(-196.*abs(y-.842))+.705*exp(-121.*abs(y-.113));
  vec3 source=env;
  vec3 col=vec3(.008,.137,.285)+vec3(.33,.51,.547)*source;
  col*=.81+.245*cos(n.x*14.+.7)+.135*sin(9.*r.x+1.2);
  col+=vec3(.34,.705,.78)*(.37*bar+side*.674);
  col+=vec3(.1,.268,.294)*(.79-y+.31*sin(3.*a));
  col+=vec3(.64,.85,.96)*(.648*edge+.49*rim+.17*thick+.087*lip);
  col+=vec3(.72,.93,1.)*pow(max(0.,dot(r,normalize(vec3(-.75,.39,.46)))),48.);
  col+=vec3(.64,.87,1.)*smoothstep(.96,.999,cos(18.*r.x+4.*r.y))*.58;
  col-=vec3(.08,.188,.243)*exp(-108.*abs(y-.793));
  col-=vec3(.04,.155,.258)*exp(-148.*abs(y-.077));
  // Short diamond cuts only below the flutes and above the heavy foot.
  float arc=abs(fract(a*14./6.2831853+.5)-.5);
  float cut=abs(y-.207)+arc*.147;
  float rimCut=exp(-174.*abs(cut-.075))+.61*exp(-168.*abs(cut-.108));
  col+=vec3(.76,.86,.97)*rimCut*(.54+.43*bar);
  col=mix(col,vec3(.129,.257,.41)+.55*env+.4*bar,.64*smoothstep(.837,.951,y));
  col+=vec3(.52,.77,.89)*exp(-179.*abs(y-.894));
  return col;
 }
 // A pressed glass tumbler. The flutes bend the reflection below the
 // shoulder, while the smooth collar reflects a continuous strip of light.
 vec3 pressedGlass(vec3 n,vec3 r,float facing,float y,float a){
  vec2 q=gl_FragCoord.xy/screen;
  q.y=.5+(q.y-.5)*screen.y/screen.x;
  float low=y+.012*r.z;
  float foot=1.-smoothstep(.082,.104,low);
  vec2 uv=vec2(.5-.76*(q.x-.5)+.25*n.x-.36*r.x,
    .51+1.25*(q.y-.5)-.103*n.y+.135*r.y+.16*foot);
  vec3 env=pow(texture2D(backdrop,clamp(uv,.0,1.)).rgb,vec3(.45455));
  float edge=pow(1.-facing,1.52);
  float caustic=.5+.5*cos(12.*n.x+1.2*sin(4.*y));
  float dye=smoothstep(-.095,.095,cobalt*1.35-.16-y+.047*sin(4.*a+5.*cobalt));
  vec3 aqua=vec3(.008,.82,.862)+vec3(.06,.14,.12)*env;
  vec3 blueGlass=vec3(.023,.367,.705)+vec3(.01,.13,.23)*env*env;
  vec3 deep=mix(vec3(.045,.054,.135),vec3(.019,.112,.29),smoothstep(.06,.64,y));
  deep=mix(deep,vec3(.013,.484,.559),smoothstep(.52,1.,y));
  vec3 col=mix(mix(aqua,blueGlass,dye),deep,smoothstep(-.12,.12,1.36*smoke-.18-y));
  col*=mix(vec3(.65),vec3(1.02),env)*(.86+.25*caustic+.065*r.y);
  float shoulder=y-.673;
  float rim=exp(-174.*abs(shoulder-.018))+.63*exp(-155.*abs(y-.959));
  float bevel=exp(-107.*abs(low-.094))+.62*exp(-156.*abs(y-.021));
  col*=1.-.39*edge-.25*exp(-40.*(1.-y));
  col*=1.-.52*exp(-95.*abs(shoulder))-.6*exp(-84.*abs(low-.117));
  col=mix(col,col*.76+env*vec3(.13,.229,.25),foot);
  float window=smoothstep(.35,.48,-n.x)-smoothstep(.61,.65,-n.x);
  float stripLight=exp(-48.*abs(n.x+.65))+.74*exp(-88.*abs(n.x+.72))+.72*exp(-51.*abs(n.x-.75));
  col+=vec3(.45,.86,1.)*(.46*rim+.47*bevel+.27*edge);
  col+=vec3(.79,.98,1.)*(.146*window+.424*stripLight+.5*exp(-114.*abs(abs(n.x)-.92)));
  col+=vec3(.31,.82,1.)*.22*pow(.5+.5*sin(r.x*12.+.8*r.y),6.);
  // Carved scallops in turquoise, then a twist-cut cobalt shoulder.
  float teal=pow(.5+.5*cos(12.*a),.56);
  float arch=y-.741-.093*teal;
  float tracer=exp(-143.*abs(arch))+.55*exp(-148.*abs(arch-.035));
  float point=abs(fract(10.*a/6.2831853+.5)-.5);
  float diagonal=abs(y-.836)+.173*point;
  float star=exp(-148.*abs(diagonal-.086))+.39*exp(-198.*abs(diagonal-.065));
  col+=vec3(.52,.94,1.)*mix(tracer*laser,star,dye)*(1.-smoke)*(.53+.33*caustic);
  col*=1.-.24*dye*(1.-smoke)*smoothstep(.73,.79,y)*(1.-smoothstep(.075,.089,diagonal));
  // A pair of wave crests refracts the light along the smoked band.
  float tide=.801+.049*sin(4.*a+.9)+.022*sin(7.*a+.5);
  float surf=exp(-151.*abs(y-tide))+.64*exp(-172.*abs(y-tide+.053+.024*sin(3.*a)));
  col+=smoke*vec3(.32,.98,.91)*surf*(.64+.32*caustic);
  col+=smoke*vec3(.025,.146,.11)*smoothstep(tide-.05,tide,y);
  vec2 bubbles=vec2(12.*a/6.2831853,(y-.714)*4.);
  float id=floor(bubbles.x);
  float bubble=length(vec2(fract(bubbles.x)-.5,bubbles.y-.57-.28*sin(id*3.7)));
  col+=smoke*vec3(.54,.91,1.)*exp(-43.*abs(bubble-.044-.019*sin(id*1.8)));
  return col;
 }
#endif
 #if defined(TRANSFER) || defined(PAPER)
 vec3 brandInk(vec4 mark,vec2 uv){
   vec3 ivory=vec3(.99,.989,.965);
   vec3 brand=mix(vec3(.016,.109,.275),vec3(.028,.227,.486),uv.y);
   vec3 sticker=mix(brand,ivory,mark.r);
   sticker=mix(sticker,vec3(.131,.881,1.),mark.g*(1.-mark.r));
   return sticker;
 }
 #endif
 float strip(vec3 r,vec3 axis,vec2 size,float blur){
  vec3 right=normalize(cross(vec3(0.,1.,0.),axis));
  vec3 up=cross(axis,right);
  vec2 q=vec2(dot(r,right),dot(r,up))/size;
  return (1.-smoothstep(.77-blur,1.+blur,length(q)))*smoothstep(.0,.43,dot(axis,r));
 }
 void main(){
  vec3 n=normalize(N),e=normalize(-P),r=reflect(-e,n);
  float facing=clamp(dot(n,e),0.,1.),ao=1.,shine=gloss;
  vec3 c=tint;
  #ifdef BODY
   c=pow(texture2D(label,U).rgb,vec3(.45455));
   #ifdef FINISHING
    float along=U.y;
    if(path==1.)along+=.076*sin(U.x*31.+progress*13.);
    if(path==2.)along=.5+.46*sin(U.x*6.283);
    if(path==3.)along=fract(3.*U.y-U.x);
    if(path==4.)along=U.y-.073*cos(19.*U.x);
    if(path==5.)along=U.y+.137*sin(42.*U.x+U.y*7.)+.067*sin(128.*U.x);
    if(path==6.)along=1.-U.y+.089*sin(31.*U.x)+.051*cos(57.*U.x);
    if(path==7.)along=U.y*.67+.322*(.5+.5*sin(U.x*6.283));
    if(path==8.)along=U.y+.058*sin(U.x*76.);
    if(path==9.)along=2.*min(U.y,1.-U.y);
    if(path==10.)along=.61*U.y+.38*fract(1.6*U.y-U.x);
    float amount=path<.5?progress:smoothstep(-.072,.072,progress*1.6-.3-along);
    c=mix(pow(texture2D(groundCoat,U).rgb,vec3(.45455)),c,amount);
    if(path>0.)c+=.155*sin(amount*3.141593);
   #endif
   // The advancing edge stays under the right-hand roller as the wall turns.
   float turn=fract(.75-U.x);
   float lacquer=1.-smoothstep(coat-.023,coat+.023,turn);
   shine=mix(shine,.97,lacquer);
   c=mix(c,c*vec3(1.,.892,.94)+vec3(.055,.022,.04),lacquer);
   float fall=1.-U.y;
   ao*=1.-.225*exp(-12.*fall)-.21*exp(-72.*fall);
   ao*=1.-.53*exp(-27.*U.y);
  #endif
  #ifdef PAPER
   vec2 xy=vec2((U.x-.5)*6.2831853,U.y);
   float a=xy.x, y=xy.y;
   float stripeEdge=fract(.729-U.x+.018*(U.y-.5)+.003*cos(12.*U.y));
   float dye=smoothstep(-.009,.009,blue*1.02-.01-stripeEdge);
   #ifdef GLASS_BLANK
    // This rig starts at the finished level-10 blank. On its inner
    // face only the dry liner survives until the highball is polished.
    c=mix(vec3(.34,.194,.104),vec3(1.,.89,.726),smoothstep(.52,1.14,U.y));
   #else
   vec3 paper=mix(vec3(.836,.656,.442),vec3(.994,.871,.666),U.y);
   vec3 kraftPaper=texture2D(kraft,U).rgb;
   c=mix(paper,pow(kraftPaper,vec3(.45455)),soil*.86);
   float grain=texture2D(kraft,U*vec2(1.,.98)).g;
   c+=.071*(grain-.31);
   // The torn outer sheet exposes the dark liner. A capillary halo
   // travels further into the paper than the reflective surface film.
   float cut=min(splitPaper((xy-vec2(-.49,.632))/vec2(.182,.072)),
                 splitPaper((xy-vec2(.59,.318))/vec2(.143,.064)));
   float seam=a-.59+.041*sin(32.*y)+.09*(.3-y);
   float trail=abs(seam)-.083-.039*sin(31.*y+.54);
   float drip=exp(-47.*abs(seam+.026))*step(y,.304);
   float overLip=abs(a-.925+.047*sin(16.*y)+.023*sin(43.*y));
   float streak=(1.-smoothstep(.059,.19,overLip))*smoothstep(.36,.676,y);
   float runoff=a+.472+.054*sin(14.*y)+.019*cos(58.*y);
   float wick=exp(-7.*abs(runoff))*(1.-smoothstep(.624,.677,y))*smoothstep(.07,.37,y);
   float stain=.201+.035*sin(5.*a+.1)+.022*cos(13.*a+1.)+.031*(grain-.31);
   stain+=.287*exp(-4.3*abs(seam))+.12*exp(-10.*abs(a+.71));
   float soak=1.-smoothstep(stain-.021,stain+.022,y);
   soak=max(soak,(1.-smoothstep(.04,.161,trail))*(1.-smoothstep(.316,.38,y)));
   float film=(1.-smoothstep(-.018,.012,trail))*(1.-smoothstep(.3,.336,y));
   float soaked=crush*max(max(soak,.92*film),max(streak,smoothstep(.077,.41,wick)));
   film=max(film,max(smoothstep(.382,.64,wick),smoothstep(.51,.91,streak)));
   c*=1.-soaked*vec3(.438,.594,.74);
   c*=1.-.24*crush*exp(-112.*abs(y-stain));
   c=mix(c,vec3(.594,.221,.042),film*crush*.68);
   c*=1.-crush*(.113+.46*exp(-99.*abs(y-.902-.043*sin(a*7.))));
   c=mix(c,vec3(1.,.823,.543),wearAmount*(1.-smoothstep(1.,1.32,cut)));
   c=mix(c,vec3(.163,.066,.029)+.15*max(0.,-n.y),wearAmount*(1.-smoothstep(.86,1.,cut)));
   float footLine=exp(-430.*abs(U.y-.087))+.53*exp(-306.*abs(U.y-.107));
   c*=1.-.36*footLine;
   c+=.087*exp(-208.*abs(U.y-.076));
   // The repaired blank still bears a waterline and pressure marks. The
   // next roll is dry, with two crimped bands and one glued overlap.
   c*=1.-repair*(.69*soak+.32*wick)*vec3(.32,.54,.73);
   c*=1.-repair*.22*exp(-102.*abs(y-stain));
   float glue=a+1.18-.117*(y-.52);
   float mill=exp(-134.*abs(y-.169))+.84*exp(-142.*abs(y-.799));
   float ridge=exp(-148.*abs(y-.183))+exp(-142.*abs(y-.816));
   float ribs=(.5+.5*cos(84.*a))*smoothstep(.2,.25,y)*(1.-smoothstep(.721,.774,y));
   c+=fresh*((grain-.27)*.218+.106*ridge-.092*mill+.071*ribs-.16*exp(-91.*abs(glue))+.078*exp(-74.*abs(glue-.025)));
   c+=vec3(.17,.133,.066)*press*exp(-22.*abs(y-.55+.15*a));
   float wave=.203+.048*sin(3.1*xy.x+.5)+.037*cos(xy.x*2.-.42);
   vec3 azure=mix(vec3(.011,.171,.423),vec3(.029,.452,.773),U.y);
   azure=mix(azure,vec3(.057,.745,.962),1.-smoothstep(wave-.004,wave+.004,U.y));
   azure=mix(azure,vec3(.041,.44,.837),1.-smoothstep(wave-.084,wave-.079,U.y));
   float swell=y-wave-.058-.041*sin(5.*a+.43);
   azure=mix(azure,vec3(.021,.63,.96),.67*(1.-smoothstep(.0,.015,swell))*smoothstep(.01,.021,y-wave));
   azure+=vec3(.68,.91,1.)*exp(-173.*abs(swell-.013));
   azure+=vec3(.028,.149,.27)*pow(.5+.5*cos(2.*a+10.*y),4.);
   float grip=pow(.5+.5*cos(40.*a),3.)*smoothstep(.23,.298,y)*(1.-smoothstep(.70,.788,y));
   azure*=1.-grow*.26*grip;
   float foil=1.-smoothstep(.002,.006,abs(U.y-wave-.024));
   azure=mix(azure,vec3(.58,.93,1.),foil*.76);
   c=mix(c,azure,dye);
   shine=mix(.125+.24*soaked+.51*film*crush,.548,dye);
   ao=1.-.204*exp(-31.*(1.-U.y))-.337*exp(-30.*U.y);
   if(!gl_FrontFacing){
    float light=smoothstep(.52,1.14,U.y);
    c=mix(vec3(.34,.194,.104),vec3(1.,.89,.726),light);
    // A tilted high-water mark, with a run from the low side of the rim.
    float ring=.807+.122*sin(a-.55)+.028*sin(5.*a)+.042*(grain-.31);
    float inner=(1.-smoothstep(ring-.01,ring+.015,y))+.41*exp(-88.*abs(y-ring));
    c*=1.-crush*inner*vec3(.16,.42,.68);
    c+=crush*vec3(.46,.29,.095)*exp(-120.*abs(y-ring+.022))*(.54+.43*sin(13.*a));
    c*=1.-soil*.112;shine=.052;
    ao=.94;
   }
   #endif
   vec2 logoUv=vec2(.5+xy.x/(1.217+.04*grow+.34*polish),
                    .5+(U.y-.546+.028*polish)*(1.725+.244*grow-.175*polish));
   // CanvasTexture already clamps at the edge. Keep UV derivatives intact
   // for anisotropic filtering outside the logo (WebKit can return NaNs).
   vec4 mark=texture2D(emblem,logoUv);
   float curl=logoUv.x+.1*abs(logoUv.y-.53)-badge*1.31+.096;
   float spread=1.-smoothstep(-.005,.005,curl);
   float alpha=mark.a*spread*(gl_FrontFacing?1.:0.);

   #ifdef GLASS_BLANK
    // The inlays still read the blank's specular highlights.
    shine=mix(gl_FrontFacing?mix(.125,.548,dye):.052,.293,alpha);
    const float etch=1.;
   #else
   float wet=smoothstep(-.073,.073,glossLogo*1.51-.25-logoUv.x+.048*sin(logoUv.y*7.));
   float etch=smoothstep(-.122,.122,crystal*1.49-.246-U.y+.038*cos(xy.x*8.));
   vec3 sticker=brandInk(mark,logoUv);
   sticker+=.31*exp(-51.*abs(curl+.053))-.271*exp(-88.*abs(curl+.009));
   c=mix(c,sticker,alpha);
   shine=mix(shine,.293,alpha);
   float shadow=texture2D(emblem,logoUv+vec2(-.004,.012)).a;
   if(gl_FrontFacing)ao*=1.-.294*spread*max(.0,shadow-alpha);
   #endif
  #endif
  #ifdef TRANSFER
   vec4 transfer=texture2D(label,U);
   if(transfer.a<.5)discard;
   c=brandInk(transfer,U);
   shine=.293;
   ao=1.-.204*exp(-31.*(1.-L.y/1.885))-.337*exp(-30.*L.y/1.885);
  #endif
  #ifdef LID
   float distanceToStraw=length(L.xz);
   float seam=1.-smoothstep(.113,.23,distanceToStraw);
   ao*=1.-.35*seam;
   // Diffuse shadow across the lid in the direction of the sun.
   ao*=1.-.232*occlusion*exp(-27.*pow(abs(L.z+.24*L.x),2.))*smoothstep(-.05,.26,L.x)*(1.-smoothstep(.25,.78,L.x));
  #endif
  #ifdef STRAW
   float f=U.y*(series==1.||series==7.?1.9:3.1)-U.x;
   float aa=max(.005,fwidth(f)*.6);
   float stripe=smoothstep(.22-aa,.22+aa,abs(fract(f)-.5));
   if(series==4.||series==6.)stripe=0.;
   if(series==3.||series==9.)stripe=smoothstep(.367-aa,.367+aa,abs(fract(f)-.5));
   #ifdef TUBING
    stripe*=colorFill;
    float thread=abs(fract(U.y*3.35-U.x)-.5);
    float spiral=(1.-smoothstep(.114-aa,.114+aa,thread))+.69*(1.-smoothstep(.016,.047,abs(thread-.207)));
    c=mix(c,vec3(.964,.338,.062),spiral*(1.-colorFill)*(1.-metal)*(1.-coat));
   #endif
   c=mix(c,vec3(1.,.985,.912),stripe);
   ao*=.65+.35*smoothstep(-.06,.22,U.y);
  #endif
  vec3 sun=normalize(vec3(-.69,.72,.72));
  float d=dot(sun,n),key=smoothstep(-.56,1.12,d);
  float sky=max(.0,n.y+.12);
  float edge=pow(1.-facing,3.);
  vec3 shade=vec3(.494,.512,.634)+vec3(.548,.513,.337)*key;
  shade+=vec3(.055,.027,.014)*max(-n.y,0.)+vec3(.046,.060,.086)*sky;
  shade+=vec3(.06,.046,.026)*max(n.x,0.);
  vec3 col=c*shade;
  float soft=1.-shine;
  float glint=strip(r,normalize(vec3(-.9,.37,.31)),vec2(.157,.84),.19+.93*soft);
  float wide=strip(r,normalize(vec3(-.69,.41,.58)),vec2(.52,1.06),.68);
  float white=strip(r,normalize(vec3(.79,.27,-.67)),vec2(.155,.92),.48+soft);
  float spec=pow(max(0.,dot(r,sun)),24.+104.*shine);
  col+=vec3(1.,.983,.88)*((.036+.126*shine)*wide+(.014+.26*shine*shine)*glint+spec*(.096+.44*shine));
  col+=vec3(.96,.97,1.)*white*(.046+.225*shine);
  col+=vec3(.36,.4,.49)*pow(1.-facing,2.1)*(.31+.43*shine)*(.76+.3*n.y);
  col+=vec3(1.,.69,.26)*max(0.,-n.y)*.127;
  col+=edge*vec3(.274,.254,.18)*(.72-.32*n.x);
  #ifdef GRIP
   // Radially moulded lid. The gasket stays in shadow below the snap lip.
   float radius=length(L.xz);
   float a=atan(L.x,L.z+.00001);
   float tooth=pow(.5+.5*cos(64.*a),2.);
   float side=smoothstep(.90,1.,radius)*(1.-smoothstep(.092,.149,L.y));
   float inset=exp(-118.*abs(radius-.63))+.6*exp(-104.*abs(radius-.723));
   col*=1.-.32*side*tooth-.27*inset-.13*max(0.,n.y)*(1.-glaze);
   col+=.131*exp(-106.*abs(radius-.604));
   float seal=exp(-78.*abs(L.y-.026))*side;
   col=mix(col,vec3(.495,.258,.112),seal*.76*(1.-glaze));
   col=mix(col,vec3(.018,.138,.336),seal*glaze);
   float band=side*smoothstep(.047,.064,L.y);
   float sheen=.5+.5*cos(7.*r.x+3.*r.y);
   vec3 shell=.51+.49*cos(5.3*r.x+4.*r.y+radius*7.+vec3(.31,2.1,4.19));
   col=mix(col,.13+.84*shell+.22*sheen,prism*max(band*.8,.71*inset));
   col=mix(col,vec3(.18,.76,.85)+.31*glint+.16*sheen,frost*.55*inset);
   col=mix(col,vec3(.045,.127,.308)+.51*col+.22*sheen,midnight*.87);
  #endif
  #ifdef COASTER
   float burl=sin(49.*L.z+11.*sin(4.*L.x+2.*L.z))+sin(135.*length(L.xz-vec2(.24,-.47)));
   col*=1.+cork*(.044*burl-.21+.12*white);
  #endif
  #ifdef BODY
   col+=lacquer*(vec3(.142,.092,.01)*smoothstep(.26,.65,r.y)+vec3(.037,.073,.118)*smoothstep(-.2,.35,r.x));
   if(series==3.){
    // Silky, diffused reflections wrap the frosted glass.
    col+=vec3(.106,.182,.205)*(1.-facing+.28*wide);
    col=mix(col,vec3(.8,.96,1.),.24*smoothstep(.74,1.,r.y));
   }else if(series==6.){
    // Anodised aluminium picks up a darker horizon and a wide vertical reflection.
    float bands=.52+.22*cos(6.*r.x+1.4)+.19*cos(11.*r.x-.7);
    col=col*(.78+.52*bands)+vec3(.107,.12,.171)*bands;
   }else if(series==8.){
    vec3 pearl=.5+.5*cos(vec3(0.,2.094,4.189)+4.*r.x-4.*r.y);
    col+=pearl*(.116+.22*(1.-facing))+.073*glint;
   }else if(series==9.){
    col+=vec3(.067,.043,.018)*wide;
    if(U.y<.107||U.y>.935){
     float band=.67+.085*sin(7.*r.x)+.33*glint+.29*white+.19*r.y;
     col=vec3(1.22,.84,.225)*band+vec3(.19,.084,.013);
    }
   }
  #endif
  #ifdef GLEAM
   float streak=abs(heat>.5?U.y*2.-1.-band:n.x-band+.167*U.y);
   col+=mix(vec3(.32,.357,.414),vec3(.674,.215,.056),heat)*exp(-streak*(heat>.5?3.7:11.));
  #endif
  #ifdef PAPER
   float stroke=mark.r+mark.g*(1.-mark.r);
   float radius=length(logoUv-.5);
   float centre=1.-smoothstep(.405,.435,radius);
   float engraving=stroke*alpha*centre;
   float groove=texture2D(emblem,logoUv+vec2(-.0038,.0068)).r;
   #ifdef GLASS_BLANK
   // The finished highball replaces the entire front pane below.
   // This is a uniform branch, so texture derivatives stay defined.
   if(highball<1.){
   #endif
   float emboss=texture2D(emblem,logoUv+vec2(.005,.007)).r;
   vec3 glass=cutGlass(n,e,r,facing,U.y,xy.x);
   #ifndef GLASS_BLANK
   vec3 chrome=mirror(r,facing,U.y);
   col=mix(col,vec3(.218)+.967*chrome,alpha*stroke*wet);
   col+=vec3(.56,.64,.78)*alpha*wet*max(0.,mark.r-emboss);
   col+=dye*(1.-dye)*vec3(.077,.601,.728)*(1.-alpha);
   // Raised foil rim and a satin reflection that follows the stamp.
   float brass=exp(-101.*abs(radius-.437))+.7*exp(-139.*abs(radius-.481));
   vec3 gold=vec3(1.,.72,.298)*(.76+.33*cos(11.*r.x)+.29*white)+.22*wide;
   col=mix(col,mix(gold,chrome,glossLogo),brass*alpha*(1.-.56*dye));
   col+=alpha*(1.-stroke)*vec3(.059,.134,.21)*pow(.5+.5*cos(6.*logoUv.y+3.*r.x),4.);
   col+=vec3(.8,.85,.67)*alpha*press*exp(-17.*abs(logoUv.x+.34*logoUv.y-.82));
   #endif
   glass*=1.-.454*exp(-7.3*radius*radius);
   glass+=vec3(.21,.41,.445)*alpha*centre*max(0.,mark.r-groove);
   glass-=.543*alpha*centre*max(0.,groove-mark.r);
   glass=mix(glass,vec3(.793,.956,1.)+.109*glass,engraving*.988);
   glass+=vec3(.47,.68,.884)*engraving*max(0.,mark.r-emboss);
   if(polish>0.){
    vec3 wall=pressedGlass(n,r,facing,U.y,xy.x);
    float cursor=laser*1.28-.14-logoUv.x;
    float beam=exp(-107.*abs(cursor))*centre*sin(3.141593*laser);
    vec3 frost=vec3(.855,.965,1.)+.027*cos(logoUv.y*1361.);
    wall*=1.-.29*exp(-9.*radius*radius)-.53*groove*centre;
    wall=mix(wall,frost,engraving*(1.-relief));
    wall+=.32*engraving*max(mark.r-emboss,0.)*(1.-relief);
    wall+=vec3(.87,1.29,1.46)*beam*(.62+engraving);
    glass=mix(glass,wall,polish);
   }
   #ifdef GLASS_BLANK
   col=glass;
   #else
   // The brushed collar grows with the cup. A broader iridescent band
   // catches the moving light when the chrome finish is applied.
   float collar=(1.-smoothstep(.025,.033,abs(U.y-.876)))*grow;
   float ring=exp(-245.*abs(U.y-.848))+.74*exp(-184.*abs(U.y-.912));
   float grainMetal=.042*sin(U.y*917.)/(1.+289.*fwidth(U.y));
   vec3 brushed=vec3(.58,.68,.783)*(.79+.65*glint+.314*wide+.32*r.y+grainMetal);
   float chromeEdge=1.-smoothstep(.0,.064,abs(U.y-.145));
   col=mix(col,mix(brushed,chrome,glossLogo),collar);
   col+=vec3(.46,.59,.79)*grow*ring;
   col=mix(col,chrome,glossLogo*chromeEdge*(1.-alpha));
   float chamfer=abs(y-.295-.087*abs(sin(a*5.)));
   float cutBand=(1.-smoothstep(.011,.021,chamfer))*(1.-alpha);
   col=mix(col,.21+chrome,cutBand*glossLogo);
   col+=vec3(.44,.67,.91)*glossLogo*exp(-130.*abs(chamfer-.029))*(1.-alpha);
   col+=alloy*vec3(.76,.87,1.)*exp(-34.*abs(a-.32*y+.22));
   col=mix(col,glass,etch);
   #endif
   if(drink.x>=0.){
    vec3 measured=infusion(col,n,r,facing,etch,alpha*stroke);
    col=mix(col,measured,1.-crush*(1.-smoothstep(.0,.11,drink.x)*.80));
   }
   // Smoke the glass behind the white etch, after the drink is refracted.
   // Follow the stamp and fade into the existing raised stone setting.
   col=mix(col,col*vec3(.24,.36,.51)+vec3(.012,.045,.088),
           etch*alpha*centre*(1.-stroke)*(1.-relief));
   // Broken highlights run around the flutes rather than across the screen.
   float facetLine=pow(.5+.5*cos(xy.x*mix(14.,12.,polish)),16.);
   float softbox=strip(r,normalize(vec3(-.69,.2,.696)),vec2(.093,1.07),.255);
   col+=etch*vec3(.67,.85,1.)*(.46*softbox+facetLine*(.092+.27*edge))*(1.-.65*engraving);
   float lap=abs(y-.55-.092*sin(4.*a));
   col+=glimmer*vec3(.26,.64,.78)*exp(-54.*lap);
   // Clear medallion. The mounted stone remains readable over the amber
   // liquid, and the rim throws separate glints as the cup is turned.
   if(relief>0.){
    float spoke=atan(logoUv.x-.5,logoUv.y-.5+.0001);
    float edgeStone=radius-.425-.018*cos(12.*spoke);
    float bezel=exp(-113.*abs(edgeStone))+.52*exp(-146.*abs(edgeStone-.041));
    col=mix(col,col*.36+vec3(.015,.102,.213),relief*(1.-smoothstep(.37,.438,radius)));
    col+=relief*vec3(.78,.89,1.)*bezel*(.62+.49*pow(.5+.5*cos(12.*spoke+7.*r.x),4.));
   }

   // Cool rim from the right softbox. Use the actual view normal, so
   // the reflection travels over the facets when the user turns the cup.
   float rim=pow(1.-facing,3.)*smoothstep(.25,.91,n.x);
   float panel=strip(r,normalize(vec3(.94,.15,-.31)),vec2(.085,.91),.27);
   col+=vec3(.24,.56,.94)*(rim*.46+panel*(.04+.15*etch))*(1.-alpha);
   #ifdef GLASS_BLANK
   }
   #endif
   ao=mix(ao,.98,etch);
   #ifndef GLASS_BLANK
   col+=crush*vec3(.74,.477,.194)*(drip*.72+film*.37*glint+.54*soaked*white+
     .76*wick*exp(-65.*abs(runoff-.016))+.73*streak*exp(-68.*abs(overLip-.044)));
   #endif
   if(!gl_FrontFacing){
    col=mix(c,vec3(.035,.388,.485),polish);
    // Intersect the eye ray with the free surface inside the cup. Using
    // the back wall as the mask keeps the drink inside every folded edge.
    vec3 ray=normalize(localEye);
    float rise=liquidSurface(L.xz)-L.y;
    if(drink.x>0.&&rise>0.&&grow<.01){
     // One bounded correction for the curved wave, after intersecting its
     // tangent plane. The front wall and rim occlude the folded interior.
     float den=max(.055,ray.y-dot(vec2(drink.y,fluidWave.x),ray.xz));
     vec3 hit=L+ray*min(2.15,rise/den);
     hit+=ray*clamp((liquidSurface(hit.xz)-hit.y)/den,-.24,.24);
     float crest=liquidSurface(hit.xz)-heightOfCup*(.109+.782*drink.x);
     float caustic=exp(-62.*abs(rise-.026));
     vec3 tea=mix(vec3(.78,.263,.015),vec3(1.,.681,.136),.51+.376*sin(3.*hit.x-.8*hit.z+4.*crest));
     float glint=exp(-63.*abs(hit.z+.55+.054*cos(10.*hit.x)+1.8*crest));
     vec3 liquid=tea+vec3(.413,.628,.362)*(caustic+.66*glint);
     col=mix(col,liquid,smoothstep(0.,.018,rise)*smoothstep(0.,.04,drink.x));
    }
   }
  #endif
  #ifdef TUBING
   float band=smoothstep(-.062,.062,metal*1.7-.333-(tubeBand>.5?1.:U.y*.76));
   col=mix(col,mirror(r,facing,U.y),band);
  #endif
  #ifdef QUARTZ
   if(cut>0.){
    vec3 facet=normalize(cross(dFdx(P),dFdy(P)));
    #ifdef TUBING
     vec2 cell=vec2(U.x*8.,U.y*4.2);
     float pos=U.y;
    #else
     vec2 cell=vec2(L.x*5.+.6*L.y,L.y*5.6);
     float pos=.45+L.x+.18*(L.y-1.6);
    #endif
    vec3 gem=quartz(facet,e,cell);
    float sweep=exp(-17.*abs(pos-1.5*flash+.25))*sin(3.141593*flash);
    col=mix(col,gem*1.14+vec3(.117,.112,.131)+vec3(.96,1.26,1.46)*sweep,cut);
   }
  #endif
  #ifdef OBSIDIAN
   float vein=sin(21.*L.x+7.*L.y+5.*sin(4.*L.z-6.*L.x));
   float reflection=pow(.5+.5*cos(14.*n.x+.56),18.);
   vec3 rock=vec3(.031,.029,.064)+vec3(.054,.048,.075)*(.39+.38*vein+.78*pow(.5+.5*vein,14.));
   rock+=vec3(.205,.257,.368)*(.8*reflection+.56*abs(n.y)+.79*edge);
   float plane=atan(L.x,L.z+.0001)*1.909859;
   float seamStone=abs(fract(plane+.5)-.5);
   float facet=cos(floor(plane+.5)*3.11+.7*r.x);
   float veinEdge=exp(-38.*abs(vein+.031));
   rock*=.78+.22*facet;
   rock+=vec3(.109,.13,.224)*veinEdge;
   rock+=vec3(.59,.55,.92)*smoothstep(.425,.5,seamStone)*smoothstep(.7,1.,length(L.xz))*.53;
   rock+=.44*glint+.2*white+.071*wide;
   rock+=vec3(.45,.32,.88)*.82*exp(-88.*abs(L.y-.071));
   rock+=vec3(.44,.55,.72)*exp(-23.*abs(n.x+1.18-2.36*obsidian))*sin(3.141593*obsidian);
   col=mix(col,rock,obsidian);
  #endif
  #ifdef JET
   float sheen=pow(max(0.,dot(n,normalize(vec3(-.57,.14,.81)))),12.);
   col=mix(vec3(.62,.152,.012),vec3(1.,.508,.046),.18+.65*facing);
   col+=vec3(.62,.67,.5)*(sheen+.6*glint+.5*pow(1.-facing,3.));
  #endif
  #ifdef SPILL
   // A shallow lens. Its thick centre reflects the cup, and the curled
   // meniscus catches two studio lights on opposite sides of the pool.
   float pool=1.-smoothstep(.42,.998,U.y);
   float reflectedCup=1.-smoothstep(.08,.38,L.x+.14*L.z);
   float ring=abs(length(L.xz-impact)-.62*ripple);
   float rippleLight=exp(-68.*ring)*sin(3.141593*ripple);
   float ribbon=exp(-85.*abs(L.z+.49*L.x-.36+.033*sin(6.*L.x)));
   float reflection=1.-smoothstep(.015,.142,abs(L.x-.648+.312*L.z));
   vec3 amber=mix(vec3(.923,.476,.095),vec3(.736,.298,.06),pool);
   amber*=1.-.48*reflectedCup;
   amber+=vec3(.037,.099,.149)*reflection;
   amber+=vec3(.14,.143,.109)*smoothstep(-.37,.2,-L.z);
   float rim=smoothstep(.78,.94,U.y)*(1.-smoothstep(.967,1.,U.y));
   float gleam=.23+.72*max(0.,-n.x)+.39*max(0.,n.z);
   col=amber+vec3(.51,.68,.44)*(ribbon*.56*(1.-reflectedCup)+.48*rippleLight+
     .71*rim*gleam+.49*glint+.44*white);
   col*=1.-.49*smoothstep(.971,1.,U.y);
  #endif
  col*=ao;
  vec3 excess=max(col-.79,vec3(0.));
  col=min(col,vec3(.79))+.219*(1.-exp(-4.82*excess));
  gl_FragColor=vec4(col,1.);
 }`;
function finish(col,gloss=.66,type='',label=null){
 const tint=new T.Color(col).convertLinearToSRGB();
 const uniforms={series:{value:0},tint:{value:tint},gloss:{value:gloss},label:{value:label},coat:{value:-.08},occlusion:{value:1}};
 return new T.ShaderMaterial({vertexShader:vert,fragmentShader:frag,uniforms,defines:type?{[type]:1}:{}})
}
// Rows of a surface of revolution. The duplicated seam makes the texture
// continuous and the analytic tangents keep the normals smooth at both ends.
function surface(parent,mat,count,segments=128){
 const geo=new T.BufferGeometry(),stride=segments+1,total=stride*count;
 const attr=(name,n)=>{
  const a=new T.BufferAttribute(new Float32Array(total*n),n);geo.setAttribute(name,a);return a
 };
 const pos=attr('position',3),normal=attr('normal',3),uv=attr('uv',2);
 const indices=[],cs=[],sn=[];
 for(let j=0;j<=segments;j++){const a=tau*(j/segments-.5);cs.push(Math.cos(a));sn.push(Math.sin(a))}
 for(let i=0;i<count-1;i++)for(let j=0;j<segments;j++){
  const a=i*stride+j,b=a+stride;indices.push(a,a+1,b,b,a+1,b+1)
 }
 geo.setIndex(indices);
 const obj=mesh(parent,geo,mat);
 obj.frustumCulled=false;
 // A row holds the radius, height, vertical texture coordinate, and optional
 // bend angle and centre offset for a tube following a curved centreline.
 obj.reshape=rows=>{
  for(let i=0;i<count;i++){
   // WebKit can fail to destructure mixed-length rings in this hot loop.
   const row=rows[i],r=row[0],y=row[1],t=row[2]??0,bend=row[3]??0,x=row[4]??0;
   const c=Math.cos(bend),s=Math.sin(bend);
   const p=rows[Math.max(0,i-1)],q=rows[Math.min(count-1,i+1)];
   let dr=q[0]-p[0],dy=(q[1]-p[1])*c+((q[4]||0)-(p[4]||0))*s;
   const length=Math.hypot(dr,dy)||1;dr/=length;dy/=length;
   for(let j=0;j<=segments;j++){
    const a=i*stride+j;
    pos.setXYZ(a,x+r*c*sn[j],y-r*s*sn[j],r*cs[j]);
    normal.setXYZ(a,dy*c*sn[j]-s*dr,-dy*s*sn[j]-c*dr,dy*cs[j]);
    uv.setXY(a,j/segments,t)
   }
  }
  pos.needsUpdate=normal.needsUpdate=uv.needsUpdate=true
 };
 return obj
}
function lathe(parent,mat,rows,segments){
 const obj=surface(parent,mat,rows.length,segments);
 obj.reshape(rows);return obj
}
function round(parent,mat,r,y,rx,ry=rx){
 const rows=[];
 for(let j=0;j<=28;j++){
  const a=tau*(j/28-.5);rows.push([r+rx*Math.cos(a),y+ry*Math.sin(a)])
 }
 return lathe(parent,mat,rows)
}
function arc(rows,x,y,rx,ry,start,end,n=12){
 for(let j=0;j<=n;j++){
  const a=start+(end-start)*j/n;
  rows.push([x+rx*Math.cos(a),y+ry*Math.sin(a)])
 }
}
const vanilla='#fff3d8';
// Each material has a profile in world units. The shoulder above the grip
// and the curve below it can be shaped independently.
const silhouettes=[
 // mouth, height, bottom, fillet, bow, shoulder, grip, dome, tube, bend
 [1.035,2.45,.689,.116,    0,    0,.153,.492,1.084,1.115], // paper
 [1.15, 2.45,.604,.139, .009,-.058,.132,.423,1.12, 1.316], // flared tumbler
 [1.045,2.09,.748,.278, .136, .049,.126,.623,1.163,1.235], // shake cup
 [ .939,2.58,.622,.095,-.017,-.021,.132,.385,1.026, .913], // frosted glass
 [ .898,2.19,.695,.264, .185, .091,.135,.581,1.143,1.253], // thrown ceramic
 [1.149,2.32,.644,.122, .089,-.092,.157,.543,1.088,1.305], // enamel
 [ .904,2.66,.594,.143, .008, .015,.122,.337, .974,1.122], // travel cup
 [1.045,2.34,.685,.172, .093,-.126,.149,.534,1.064,1.24 ], // glazed
 [1.023,2.31,.629,.158, .016, .091,.159,.524,1.143,1.038], // iridescent
 [1.126,2.28,.661,.245, .118,-.076,.164,.593,1.101,1.178]  // porcelain
];
function shape({i},broad,tall,grip,insulated){
 const [top,height,bottom,fillet,bow,shoulder,pinch]=silhouettes[i];
 const H=height-.49*(1-tall),base=bottom+.219*broad+.068*insulated;
 const rounding=fillet+.071*broad+.044*insulated;
 const wall=t=>base+(top-base)*t+bow*Math.sin(t*pi)+insulated*.08*Math.sin(pi*t*.88)
   +shoulder*Math.sin(t*tau)-pinch*grip*Math.pow(Math.sin(pi*Math.pow(t,.77)),2);
 return {base,H,top,wall,rounding}
}
function outline(profile){
 const {base,H,wall,rounding}=profile;
 const rows=[[0,.015],[base-rounding-.05,.015]];
 arc(rows,base-rounding,rounding,rounding,rounding,-pi/2,0);
 for(let j=1;j<=56;j++){
  const t=j/56;
  rows.push([wall(t),rounding+t*(H-rounding)])
 }
 for(const row of rows)row.push(row[1]/H);
 return rows
}
const geometryAt=(info,k)=>shape(info,k>=1?1:0,k>=2?1:0,k>=3?1:0,k>=4?1:0);
// World-space profiles for the intermediate stages, independent of the page
// in the gallery. The last silhouette in each collection is its signature.
const forms={
 // height, mouth, foot, convexity, shoulder, grip, bottom radius
 cone:[2.48,1.13,.872,.055,-.019,0,.137],
 high:[2.57,1.106,.721,.061,-.026,0,.135],
 ribs:[2.53,1.109,.817,.023,-.061,.12,.19],
 flare:[2.38,1.195,.81,.079,-.133,.138,.235],
 bowl:[1.69,1.125,.846,.248,.021,0,.34],
 pear:[2.03,.921,.988,.109,.123,.064,.305],
 round:[2.044,1.023,.982,.259,.006,0,.515],
 straight:[2.09,.965,.949,0,0,0,.106],
 flute:[2.74,.879,.661,.01,-.02,.04,.16],
 globe:[2.18,.888,.789,.39,-.029,0,.373],
 tulip:[2.427,1.085,.76,.14,-.146,.149,.213],
 jar:[1.86,.844,1.013,.216,.088,.068,.386],
 urn:[2.52,.858,.829,.215,.132,.029,.319],
 mug:[2.24,1.017,1.049,.091,.011,.036,.231],
 short:[1.612,1.127,1.112,0,0,0,.154],
 can:[2.318,.944,.924,.006,0,0,.092],
 bell:[2.285,1.179,.869,.052,-.15,.016,.149],
 goblet:[2.33,1.149,.771,.079,-.137,.202,.171],
 slim:[2.498,.808,.737,.009,0,0,.128],
 flask:[2.47,1.054,.94,.045,.009,0,.22],
 slimTall:[2.722,.831,.972,.031,.023,.084,.173],
 vase:[2.433,.908,.885,.076,.101,.144,.244],
 clover:[2.265,1.022,.884,.173,0,.114,.267],
 flower:[2.05,1.156,.811,.216,-.13,.147,.263],
 swirl:[2.385,.99,.954,.122,-.033,.135,.257],
 hourglass:[2.448,1.104,1.031,.02,.018,.327,.164],
 cup:[1.875,1.175,.85,.138,.067,0,.33],
 chalice:[2.312,1.066,.703,.14,-.164,.147,.16],
 royal:[2.165,1.222,.929,.135,-.126,.148,.313]
};
function profileFor(info){
 const spec=forms[info.form];
 if(!spec)return geometryAt(info,info.k);
 const [H,top,base,bow,shoulder,grip,rounding]=spec;
 const wall=t=>base+(top-base)*t+bow*Math.sin(t*pi)+shoulder*Math.sin(t*tau)
  -grip*Math.sin(pi*t)**2+(info.form==='ribs'?.054*Math.sin(t*9*pi)*Math.sin(t*pi):0);
 return {H,top,base,rounding,wall}
}
const caps={
 // height of seal and top, colour of collar and lid
 milk:[.142,.139,'#ffe7c0','#fffaf0'],lagoon:[.236,.195,'#01969e','#71ede2'],
 pink:[.254,.32,'#d72f5b','#ffd2d4'],snow:[.163,.165,'#75b9df','#eafaff'],
 steel:[.187,.163,'#8395ab','#c8d1d9'],screw:[.32,.161,'#282936','#677487'],
 navy:[.218,.243,'#121d64','#4982ff'],leaf:[.164,.194,'#078075','#9cf9c9'],
 violet:[.232,.189,'#6730b1','#edaceb'],gold:[.228,.154,'#f3a528','#fffced']
};
const pipes={
 // radius, length, angle
 hook:[.115,1.181,1.551],jet:[.143,1.207,0],stub:[.129,.757,.492],slim:[.087,1.059,0]
};
const finishes={
 // top, body, shadow, sheen
 tint:['#71ffeb','#24aabb','#187d99',.25],sea:['#63ffd8','#1470dd','#253988',.62],
 blush:['#ffce94','#f58585','#e33e57',.19],berry:['#ff9877','#d91343','#b91261',.32],
 frost:['#efffff','#9bcde1','#669ed6',.81],ice:['#90f9ff','#3090f6','#1861bd',.284],
 clay:['#e8ae73','#ab5636','#784831',.028],plum:['#f4b27a','#ad639c','#91429e',.138],
 kiln:['#e28d80','#7441a6','#562b6a',.302],plumGloss:['#f486e4','#7022b7','#34256c',.97],
 raw:['#ebf3f5','#7e94a9','#354961',.78],blue:['#87dbfa','#2e6adb','#1748ba',.4],
 ink:['#3761ef','#14267d','#0d1349',.943],graphite:['#6d7487','#191d2c','#34364d',.203],
 satin:['#c9d1da','#3b3e50','#282a46',.733],moss:['#c6f375','#55c588','#38844f',.33],
 mint:['#aefed0','#079780','#005561',.86],dusk:['#ff9ea9','#d04c9c','#413393',.61],
 violet:['#e3a8ff','#6c32c4','#2e1659',.88],opal:['#ff8adb','#923dca','#3e1c74',.985],
 biscuit:['#edd6ae','#c8996f','#a46636',.184],ivory:['#fff9e6','#e9d9c8','#ddaf87',.73],
 gilt:['#fffdec','#ffe1b4','#ebbe55',.79]
};
function body(parent,info,profile,double){
 const {H,top}=profile;
 const mat=finish('#ffffff',[.19,.73,.32,.54,.79,.84,.48,.9,.82,.78][info.i],'BODY',artwork(info,double));
 const palette=finishes[info.finish];
 if(palette)mat.uniforms.gloss.value=palette[3];
 mat.uniforms.series.value=info.i===9&&palette&&info.finish!=='gilt'?0:info.i;
 if(info.finish==='raw')mat.uniforms.series.value=6;
 const frame=group(parent),wall=lathe(frame,mat,outline(profile));
 if(info.form==='swirl'||info.form==='clover')sculpt(wall,(p,u,t)=>{
  const wave=info.form==='swirl'?Math.sin(7*tau*u+8*t):Math.sin(8*tau*u);
  const radius=1-.101*Math.sin(t*pi)**2*(wave*.76+.433);
  p.x*=radius;p.z*=radius
 });
 const lip=group(frame,0,H);
 const inside=finish(double?'#eedabc':'#e7c495',.28);
 lathe(lip,inside,[[top-.014,0],[top-.047,-.09],[top-.162,-.52],[.47,-1.34],[0,-1.34]]);
 round(lip,finish(vanilla),top-.016,-.025,.052,.059);
 if(double)round(lip,finish(info.colors[1]),top-.02,-.098,.041,.045);
 return {frame,wall,mat,lip,change(p){wall.reshape(outline(p));lip.position.y=p.H}}
}
function cap(parent,info,profile,style){
 const frame=group(parent),{top}=profile,R=top+.077;
 const raised=style>0,dome=style===2;
 const spec=caps[info.cap],color=spec?.[2]||info.colors[3],hole=.154;
 const rim=finish(raised?color:vanilla,.77);
 const seal=finish(raised?info.colors[2]:'#e4c793');
 const lidTint=[vanilla,'#defaf5','#ffefeb','#e4faff','#fff1d2','#81c9ff','#59616f','#cbffec','#e2c6fc','#fff8ef'][info.i];
 const milk=finish(spec?.[3]||lidTint,.78,'LID');
 const h=spec?.[0]??(raised?.223:.116);
 let rows=[[.001,-.034],[R-.09,-.034]];
 arc(rows,R-.067,.034,.067,.068,-pi/2,0);
 arc(rows,R-.067,h-.055,.067,.055,0,pi/2);
 rows.push([R-.191,h],[.001,h]);
 lathe(frame,rim,rows);
 round(frame,seal,R-.046,-.016,.031,.023);
 const domeHeight=spec?.[1]??silhouettes[info.i][7];
 const high=dome?h+domeHeight:raised?h+.204:h+.114;
 rows=[];
 if(dome){
  arc(rows,0,h-.032,R-.105,domeHeight+.048,0,1.39,40);
 }else{
  const side=R-(raised?.132:.126);
  arc(rows,side+.054,h+.04,.054,.04,-pi/2,-pi,10);
  arc(rows,side-.118,high-.087,.118,.087,0,pi/2,16);
  rows.push([hole+.118,high])
 }
 rows.push([hole+.058,high],[hole+.024,high],[hole,high-.014],[hole,high-.13]);
 lathe(frame,milk,rows);
 if(raised)round(frame,finish(vanilla,.84),R-.084,h-.004,.047,.038);
 round(frame,finish(raised?color:'#f9e3bc'),hole+.006,high,.04,.029);
 lathe(frame,finish('#722a20',.1),[[.141,high-.065],[0,high-.065]]);
 return {frame,high,milk}
}
// The ribbed section and hollow rolled edge share the same curved axis.
function tube(parent,info,wide){
 const spec=pipes[info.pipe],frame=group(parent),r=spec?.[0]??(wide?.133:.092);
 const straw=finish(info.colors[4],.74,'STRAW');
 const long=spec?.[1]??(silhouettes[info.i][8]-(wide?0:.063));
 straw.uniforms.series.value=info.i;
 const shell=surface(frame,straw,98,64);
 const tip=group(frame);
 round(tip,finish(vanilla,.7),r-.014,0,.014);
 lathe(tip,finish(info.colors[2],.22),[[r-.027,0],[r-.027,-.17],[.001,-.19]],64);
 lathe(tip,finish('#601b26',.09),[[r-.028,-.047],[0,-.047]],64);
 function bend(amount,faceted=false,pleated=wide,flex=0){
  const rows=[];
  const a=(spec?.[2]??silhouettes[info.i][9])*amount,start=info.pipe==="stub"?.242:.403-.104*flex,span=info.pipe==="stub"?.292:.43+.135*flex;
  let x,y,b;
  function point(d,radius){
   const f=clamp((d-start)/span),tail=Math.max(0,d-start-span);
   b=a*f;
   x=(a?span*(1-Math.cos(b))/a:0)+tail*Math.sin(b);
   y=Math.min(start,d)+(a?span*Math.sin(b)/a:f*span)+tail*Math.cos(b);
   rows.push([radius,y,d,b,x])
  }
  point(-.75,r);point(-.19,r);
  for(let j=0;j<=94;j++){
   const d=j/94;
   point(start+span*d,r+(flex?.039*flex:!faceted&&pleated?.005+.011*amount:0)*Math.pow(Math.sin(d*pi*8),2))
  }
  point(long,r);shell.reshape(rows);tip.position.set(x,y,0);tip.rotation.z=-b;
  if(faceted){
   // Cut an octagonal section normal to the centreline, including the elbow.
   sculpt(shell,(p,u,d)=>{
    const theta=tau*(u-.5),bend=clamp((d-start)/span)*a;
    const delta=theta-Math.round(8*theta/tau)*tau/8;
    const dr=r*(1.053*Math.cos(pi/8)/Math.cos(delta)-1);
    p.x+=dr*Math.sin(theta)*Math.cos(bend);
    p.y-=dr*Math.sin(theta)*Math.sin(bend);
    p.z+=dr*Math.cos(theta)
   })
  }
 }
 frame.rotation.y=-.44;bend(0);return {frame,bend,shell}
}
function roller(parent,wide){
 const arm=group(parent),rotor=group(arm);
 const len=wide?1.91:.84,r=wide?.387:.462;
 const rows=[[0,-len/2]];
 arc(rows,r-.138,-len/2+.154,.138,.154,-pi/2,0);
 if(wide)for(let j=1;j<24;j++){
  const t=j/24;rows.push([r+.075*Math.sin(pi*t),(.5*len-.154)*(2*t-1)])
 }
 arc(rows,r-.138,len/2-.154,.138,.154,0,pi/2);
 rows.push([0,len/2]);
 lathe(rotor,finish(wide?'#ffcd68':'#ffb14d',.38),rows,72);
 for(const side of [-1,1]){
  const y=side*len/2;
  round(rotor,finish('#de6528'),r-.057,y-side*.042,.021);
  round(rotor,finish('#db7332'),.151,y,.036,.027);
 }
 lathe(arm,finish('#be6032'),[[0,-len/2-.138],[.085,-len/2-.128],[.105,-len/2],[.106,len/2+.24],[.001,len/2+.24]],48);
 const handle=[[.1,len/2+.12],[.166,len/2+.15],[.19,len/2+.25],[.16,len/2+.46],[.183,len/2+1.092]];
 arc(handle,.049,len/2+1.09,.134,.149,0,pi/2);
 handle.push([.001,len/2+1.239]);
 lathe(arm,finish('#23baad'),handle,64);
 return {arm,rotor,r}
}
function ground(parent){
 // Two penumbras on the tabletop. The diffusion and density depend on
 // distance to the table, so lifting the model separates it from its shadow.
 function layer(color,stops){
  const map=paint(192,192,(c,w,h)=>{
   c.fillStyle=gradient(c.createRadialGradient(96,96,0,96,96,96),stops.map(([offset,opacity])=>[offset,'rgba(255,255,255,'+opacity+')']));c.fillRect(0,0,w,h)
  });
  const mat=new T.MeshBasicMaterial({color,map,transparent:true,depthWrite:false});
  const obj=mesh(parent,new T.PlaneGeometry(2,2),mat);obj.rotation.x=-pi/2;
  return obj
 }
 const contact=layer('#0d2347',[[0,1],[.55,.97],[.69,.42],[.83,.11],[1,0]]);
 const shade=layer('#153b6b',[[0,1],[.62,1],[.77,.84],[.92,.1],[1,0]]);
 return (x,y,r,power=1)=>{
  contact.position.set(x,.004,0);contact.scale.setScalar(r*1.57+y*.22);
  contact.material.opacity=.96*power*Math.exp(-y*3);
  shade.position.set(x+.796+.14*y,0,-.58);shade.scale.set(1.94+y*.15,1.39+y*.14,1);
  shade.material.opacity=.304*power/(1+.53*y)
 }
}
// Level one. All abrasion is deterministic, so repeated visits, thumbnail
// renders and the first frame of the restoration have the same scars.
// A seamless uncoated stock. Short, lightly biased strokes give the paper
// a grain without simulating dirt or baking the lighting into the texture.
function kraftStock(){
 let seed=1171;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 return paint(1536,704,(c,w,h)=>{
  c.fillStyle=gradient(c.createLinearGradient(0,0,0,h),[
   [0,'#deb778'],[.33,'#d7a665'],[.78,'#cf985b'],[1,'#b67c44']]);
  c.fillRect(0,0,w,h);
  c.lineCap='round';
  for(let j=0;j<12500;j++){
   const x=random()*w,y=random()*h,s=1+9*random()**3;
   c.strokeStyle=j%3?'#76390832':'#fff3ca87';c.lineWidth=.55+random()*1.8;
   c.beginPath();c.moveTo(x,y);c.lineTo(x+s,y+(random()-.5)*s*1.25);c.stroke()
  }
  // Multiscale fibres, nearly invisible at the size of the profile icon.
  for(const [step,opacity] of [[8,.121],[2,.26]]){
   const grain=document.createElement('canvas');
   grain.width=w/step;grain.height=h/step;
   const g=grain.getContext('2d'),noise=g.createImageData(grain.width,grain.height);
   for(let j=0;j<noise.data.length;j+=4){
    const value=random()*255;
    noise.data[j]=noise.data[j+1]=noise.data[j+2]=value;noise.data[j+3]=255
   }
   g.putImageData(noise,0,0);c.globalCompositeOperation='overlay';c.globalAlpha=opacity;c.drawImage(grain,0,0,w,h)
  }
 })
}
// Deform the actual meshes once, including their inside walls. Welding the
// two sets of normals at the UV seam avoids a vertical line on rotation.
function sculpt(obj,displace){
 const g=obj.geometry,{position,uv,normal}=g.attributes;
 let stride=1;
 while(stride<uv.count&&uv.getX(stride)!==0)stride++;
 for(let j=0;j<position.count;j++){
  const p=v().fromBufferAttribute(position,j);
  displace(p,uv.getX(j),uv.getY(j));position.setXYZ(j,p.x,p.y,p.z)
 }
 g.computeVertexNormals();
 for(let j=0;j<position.count;j+=stride){
  const k=j+stride-1;
  const n=v().fromBufferAttribute(normal,j).add(v().fromBufferAttribute(normal,k)).normalize();
  normal.setXYZ(j,n.x,n.y,n.z);normal.setXYZ(k,n.x,n.y,n.z)
 }
 position.needsUpdate=normal.needsUpdate=true
}
const bell=(x,width)=>Math.exp(-((x/width)**2));
// Buckle the sheet and rolled rim together. Leave the bottom ring planted.
function crease(p,u,t){
 const a=tau*(u-.5),s=Math.sin(a),z=Math.cos(a);
 const gap=(angle,width)=>bell(2*Math.sin((a-angle)*.5),width);
 const side=gap(-1.39,.65),right=gap(1.38,.73);
 const fold=(h,w)=>bell(t-h,w)-.48*bell(t-h-.079,w*1.52);
 const base=ramp(t,.035,.16),mouth=ramp(t,.72,1);
 const notch=clamp(1-Math.abs(a-.935)/.162)*ramp(t,.776,1);
 let d=-.432*side*bell(t-.408,.126)-.39*right*bell(t-.634,.176);
 d-=.36*gap(-2.87,.85)*bell(t-.49,.24);
 d-=.118*fold(.192+.066*Math.sin(3.*a+.31),.031);
 d-=.177*fold(.568-.198*s+.033*Math.sin(a*4),.049);
 d-=.156*fold(.682+.161*s,.036)*(.51+.47*Math.cos(a+.81)**2);
 d-=.134*gap(.64,.164)*bell(t-.68,.24)+.129*gap(-.305-.46*t,.085)*bell(t-.24,.22);
 d+=.037*Math.sin(8*a+4*t)+.022*Math.cos(14*a-8*t);
 d-=.209*mouth*gap(.82,.221);
 d+=.13*notch;
 p.x+=(d*s-.164*t-.111*Math.sin(t*5.45))*base;
 p.z+=(d*z-.19*mouth*p.z+.082*Math.sin(5.1*t))*base;
 p.y+=(-.31*t-.21*s*t+.064*Math.sin(4*a+.57)*t-.22*notch+
  .05*Math.sin(pi*t)*Math.sin(6*a+2*t))*base
}
// The first fifteen levels share a persistent wall, a rolled edge, and one
// timeline. Rewinding traverses the same surfaces in the opposite direction.
function stampMark(){
 return paint(768,768,(c,w,h)=>{
  c.translate(w/2,h/2);c.lineJoin='round';c.lineCap='round';
  function disk(r,col){c.fillStyle=col;c.beginPath();c.arc(0,0,r,0,tau);c.fill()}
  disk(366,'#f00');disk(344,'#000');
  c.strokeStyle='#f00';c.lineWidth=19;
  c.beginPath();c.moveTo(-137,-157);c.lineTo(-104,17);c.quadraticCurveTo(-100,47,-73,47);
  c.lineTo(73,47);c.quadraticCurveTo(100,47,104,17);c.lineTo(137,-157);c.stroke();
  c.beginPath();c.moveTo(-160,-161);c.lineTo(160,-161);
  c.moveTo(-135,-171);c.quadraticCurveTo(-129,-214,-87,-214);c.lineTo(87,-214);c.quadraticCurveTo(129,-214,135,-171);
  c.moveTo(32,-161);c.lineTo(78,-287);c.lineTo(133,-296);c.stroke();
  c.fillStyle='#0f0';c.beginPath();c.moveTo(-106,-65);c.bezierCurveTo(-9,-12,28,-112,106,-72);
  c.lineTo(86,19);c.quadraticCurveTo(84,26,69,26);c.lineTo(-67,26);c.quadraticCurveTo(-81,26,-86,16);c.fill();
  c.font='900 148px "DejaVu Sans",Arial,sans-serif';c.textAlign='center';c.fillStyle='#f00';c.lineWidth=4;
  c.strokeText('UDTL',0,208);c.fillText('UDTL',0,208)
 })
}
// Bevelled solids, in the same 768-unit coordinates as stampMark. Wrap
// each piece around the tapered glass and sink its back into the flutes.
function rockCrystal(parent,profile,backdrop,flash){
 const shapes=[];
 function outline(points){
  const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,-y)));
  shape.closePath();shapes.push(shape);return shape
 }
 // Bent straw, cap, rim, glass and wave of the cup emblem.
 outline([[26,-165],[74,-293],[132,-303],[134,-291],[82,-282],[39,-165]]);
 outline([[-141,-170],[-136,-193],[-116,-214],[-93,-221],[93,-221],[116,-214],[136,-193],[141,-170],
  [127,-170],[121,-189],[108,-202],[88,-207],[-88,-207],[-108,-202],[-121,-189],[-127,-170]]);
 outline([[-161,-168],[161,-168],[161,-154],[-161,-154]]);
 outline([[-144,-155],[-111,19],[-100,45],[-78,54],[78,54],[100,45],[111,19],[144,-155],
  [130,-155],[97,17],[89,34],[73,40],[-73,40],[-89,34],[-97,17],[-130,-155]]);
 outline([[-100,-62],[-51,-50],[0,-55],[59,-76],[100,-70],[82,16],[70,21],[-70,21],[-82,16]]);
 // UDTL. The counter of the D is an opening through the crystal.
 outline([[-210,101],[-186,101],[-186,170],[-180,183],[-165,187],[-150,183],[-144,170],[-144,101],
  [-120,101],[-120,171],[-125,189],[-140,202],[-166,207],[-191,202],[-205,189],[-210,171]]);
 const d=outline([[-93,101],[-47,101],[-21,106],[-2,124],[4,153],[-2,182],[-21,200],[-47,205],[-93,205]]);
 const hole=new T.Path();
 hole.moveTo(-69,-120);hole.lineTo(-69,-186);hole.lineTo(-51,-186);
 hole.quadraticCurveTo(-22,-186,-22,-153);hole.quadraticCurveTo(-22,-120,-51,-120);hole.closePath();
 d.holes.push(hole);
 outline([[17,101],[112,101],[112,120],[77,120],[77,205],[52,205],[52,120],[17,120]]);
 outline([[132,101],[158,101],[158,185],[207,185],[207,205],[132,205]]);
 const geo=new T.ExtrudeGeometry(shapes,{depth:78,bevelSegments:1,bevelThickness:6,bevelSize:4,curveSegments:5});
 const {position}=geo.attributes;
 for(let j=0;j<position.count;j++){
  const a=position.getX(j)*1.597/768;
  const h=profile.H*(.518+position.getY(j)/(768*1.794));
  const radius=profile.wall((h-profile.rounding)/(profile.H-profile.rounding))+.0021*(position.getZ(j)-49);
  position.setXYZ(j,radius*Math.sin(a),h,radius*Math.cos(a))
 }
 geo.computeVertexNormals();
 const stone=finish('#d6fcff',1,'QUARTZ');
 Object.assign(stone.uniforms,{cut:{value:1},backdrop:{value:backdrop},flash});
 return mesh(parent,geo,stone)
}
// Shared landing instants drive adhesion, cup recoil and the two cloth sounds.
const firstPatch=.56,secondPatch=.884;
function pressedRadius(a,t){
 const crimp=.02*bell(t-.154,.022)+.014*bell(t-.819,.024);
 const dent=.026*Math.sin(31*t+4*a)*Math.sin(t*pi)+.012*Math.cos(8*a+5*t);
 return 1+crimp-dent
}
function makePatch(main,angle,y,w,h,slant){
 const piece=group(main);
 const tex=paint(320,208,(c,width,height)=>{
  c.fillStyle=gradient(c.createLinearGradient(0,0,width,height),[[0,'#e9bd89'],[.47,'#bc713e'],[1,'#804421']]);
  c.beginPath();c.roundRect(6,6,width-12,height-12,22);c.fill();
  for(let i=0;i<height;i+=6){c.fillStyle='#ffe2ab66';c.fillRect(13,i,width-26,2)}
  for(let i=0;i<width;i+=6){c.fillStyle='#53211355';c.fillRect(i,13,2,height-26)}
  c.lineCap='round';c.lineJoin='round';
  c.beginPath();c.roundRect(24,22,width-48,height-44,14);
  c.lineWidth=17;c.strokeStyle='#692f18';c.setLineDash([20,13]);c.stroke();
  c.lineWidth=10;c.strokeStyle='#fff1c7';c.stroke();
  c.setLineDash([]);c.lineWidth=10;c.strokeStyle='#602812';
  c.beginPath();c.moveTo(55,117);c.lineTo(107,94);c.lineTo(170,110);c.lineTo(255,87);c.stroke();
  for(let i=0;i<5;i++){
   const x=88+i*35,y=103+9*Math.sin(i);
   c.beginPath();c.moveTo(x-7,y-23);c.lineTo(x+7,y+20);
   c.strokeStyle='#7a4427';c.lineWidth=16;c.stroke();
   c.strokeStyle='#ffecc7';c.lineWidth=10;c.stroke()
  }
 });
 const mat=new T.MeshStandardMaterial({map:tex,roughness:.82,side:T.DoubleSide,alphaTest:.49});
 const cloth=mesh(piece,new T.PlaneGeometry(1,1,36,22),mat);
 const {position,uv}=cloth.geometry.attributes;
 cloth.frustumCulled=false;
 return (t,pull,profile,dry)=>{
  piece.visible=t>0&&pull<1;
  if(!piece.visible)return;
  const dir=Math.sign(angle);
  const twist=slant+dir*(1-t)*.41+.67*pull;
  for(let j=0;j<position.count;j++){
   const u=uv.getX(j)-.5,v=uv.getY(j)-.5;
   const height=profile.H*y+w*u*Math.sin(twist)+h*v*Math.cos(twist);
   const phi=angle+(w*u*Math.cos(twist)-h*v*Math.sin(twist))/.946;
   // Press the leading edge down first, then smooth the last curl out.
   const freeEdge=.5+dir*u;
   const curl=(.5+v)**2*.266*Math.sin(pi*pull)+freeEdge**2*.21*Math.sin(pi*t);
   const z=clamp(height/profile.H);
   const r=profile.wall(clamp((height-profile.rounding)/(profile.H-profile.rounding)))*
    mix(pressedRadius(phi,z),1,dry)+.024+.012*Math.sin(10*u)*v+curl;
   position.setXYZ(j,r*Math.sin(phi),height,r*Math.cos(phi))
  }
  position.needsUpdate=true;cloth.geometry.computeVertexNormals();
  const travel=1-t;
  piece.position.set(dir*(2.86*travel+4.3*pull),.46*travel+pull*1.15,.54*Math.sin(pi*t)-.85*Math.sin(pi*pull));
  piece.rotation.y=angle>0?-.3*(1-t+pull):.3*(1-t+pull)
 }
}
// The free end of the adhesive sheet curves away from the cup. Once
// pressed down, those same UV coordinates stay on the growing wall.
function transferMark(main,mark,profile){
 const sheet=mesh(main,new T.PlaneGeometry(1,1,56,36),finish('#fff',.293,'TRANSFER',mark));
 const {position,uv}=sheet.geometry.attributes;
 sheet.frustumCulled=false;
 return (approach,apply)=>{
  sheet.visible=approach>0&&apply<1;
  if(!sheet.visible)return;
  const away=1-approach;
  sheet.position.set(3.92*away,.39*away,.984*Math.sin(approach*pi));
  sheet.rotation.set(away*.348,-.477*away,-.731*away);
  for(let i=0;i<position.count;i++){
   const u=uv.getX(i),v=uv.getY(i);
   const phi=(u-.5)*1.217;
   const y=profile.H*(.546+(v-.5)/1.725);
   const d=Math.max(0,u+.1*Math.abs(v-.53)-1.31*apply+.096);
   const r=profile.wall(clamp((y-profile.rounding)/(profile.H-profile.rounding)));
   const tail=d*d/(d+.24);
   position.setXYZ(i,r*Math.sin(phi)+.085*tail,y+.077*tail,r*Math.cos(phi)+.004+.784*tail)
  }
  position.needsUpdate=true;sheet.geometry.computeVertexNormals()
 }
}
// One closed, low meniscus and three beads, all resting on the tabletop.
function spiltTea(table,wall,main){
 const pool=group(table,.41,.005,.435);
 const mat=finish('#d37320',.93,'SPILL');
 const ripple=mat.uniforms.ripple={value:0};
 const impact=mat.uniforms.impact={value:new T.Vector2()};
 const shape=[[.993,.001,1],[1,.006,1],[.984,.014,.974],[.953,.019,.926],
  [.917,.018,.884],[.795,.015,.774],[.59,.015,.59],[.001,.015,0]];
 const lens=lathe(pool,mat,shape,128);
 sculpt(lens,(p,u)=>{
  const a=u*tau;
  const r=1+.121*Math.sin(3*a+.9)+.109*Math.sin(5*a+.364)+.043*Math.sin(8*a+.71);
  p.x=.184+r*.774*p.x-.117*p.z;p.z=.213+r*.53*p.z
 });
 for(const [x,z,r] of [[1.013,.29,.098],[.51,.867,.061],[.686,.824,.026]]){
  const bead=lathe(pool,mat,shape,28);
  bead.position.set(x,0,z);bead.scale.set(r,r*23,r*.91)
 }
 // The tear is painted at the same UV on all three paper meshes. Sample
 // the four adjacent vertices once per pose instead of approximating the
 // outlet by an undeformed cone or parenting a falling jet to the cup.
 const {position,uv}=wall.geometry.attributes;
 let stride=1;
 while(stride<uv.count&&uv.getX(stride)!==0)stride++;
 const u=(.5+.59/tau)*(stride-1),col=Math.floor(u);
 let row=0;
 while(uv.getY(row+stride)<.318)row+=stride;
 const t=(.318-uv.getY(row))/(uv.getY(row+stride)-uv.getY(row));
 const upper=v(),lower=v(),sample=v(),landing=v();
 function at(p,index){
  return p.fromBufferAttribute(position,index).lerp(sample.fromBufferAttribute(position,index+1),u-col)
 }
 const rings=16,sides=12;
 const jet=surface(table,finish('#f19118',.98,'JET'),rings+1,sides);
 jet.frustumCulled=false;
 const vertices=jet.geometry.attributes.position;
 // Height follows the pose in both directions, but liquid already on the
 // table cannot climb back into the tear. Advance the jet by distance
 // travelled, even when the next tap reverses the repair.
 let previous=2,lastFill=0,travel=0,wet=0,flight=0,tail=0;
 return (x,fill,height,angle,pour)=>{
  const step=Math.abs(x-previous)+(pour?Math.abs(fill-lastFill):0);
  previous=x;lastFill=fill;
  const seal=1+secondPatch;
  const phase=x<1?clamp((x-.1)/.74):clamp((seal-x)/.804);
  if(x>=2||x<=.1||fill<0){
   wet=flight=travel=tail=0;
   pool.visible=jet.visible=false;return fill
  }
  at(lower,row+col).lerp(at(upper,row+col+stride),t);
  const outlet=clamp((lower.y/height-.109)/.782);
  const available=Math.max(0,fill-outlet);
  const released=available*ramp(phase,0,.92);
  const landed=available*ramp(phase,.12,1)/Math.max(.01,1-outlet);
  // A stationary broken cup drains to its outlet. Adding more tea here
  // also feeds the jet, even though the level number never changes.
  const pressure=x===1?pour:ramp(phase,0,.055)*(1-ramp(phase,.91,1));
  // The leading edge covers the outlet before the whole patch adheres.
  // Let the detached tail fall to the table. A reversing patch cannot
  // draw the tail back up; uncovering the hole starts a fresh stream.
  const covered=seal-.055;
  if(x<=covered)tail=0;
  else if(!flight)tail=1;
  else tail=tail?Math.min(1,tail+step/(seal-covered)):clamp((x-covered)/(seal-covered));
  jet.visible=available>0&&pressure>0&&tail<1;
  flight=jet.visible?Math.min(.096,flight+step):0;
  travel+=step;
  if(x<=1)wet=landed;
  else if(x<=seal)wet=Math.max(wet,landed);
  // Dry the table only after the lower patch has made contact.
  const amount=Math.sqrt(wet)*(1-ramp(x,seal,2));
  pool.visible=amount>0;
  if(!pool.visible&&!jet.visible)return fill-released;
  // Hold the splash point on the table during recoil. The camera can
  // still inspect the entire scene from the side by turning the model.
  const dir=.59+main.rotation.y;
  landing.set(1.08*Math.sin(angle+.68),.009,1.08*Math.cos(angle+.68));
  pool.rotation.y=angle;
  pool.position.set(landing.x-amount*(.245*Math.cos(angle)+.397*Math.sin(angle)),.005,
   landing.z-amount*(.397*Math.cos(angle)-.245*Math.sin(angle)));
  pool.scale.set(amount,Math.sqrt(amount),amount);
  impact.value.set(.245,.397);
  ripple.value=travel%1;
  if(jet.visible){
   lower.applyEuler(main.rotation);
   const front=pour?1:ramp(flight,0,.096);
   const radius=.06*pressure*Math.pow((available-released+.014)/.754,.25);
   const dx=Math.sin(dir),dz=Math.cos(dir);
   for(let i=0;i<=rings;i++){
    const f=front*mix(Math.sqrt(tail),1,i/rings),arc=.11*Math.sin(pi*f)-.025*(1-f);
    const px=mix(lower.x,landing.x,f)+arc*dx,pz=mix(lower.z,landing.z,f)+arc*dz;
    const py=mix(lower.y,landing.y,f*f);
    const r=radius*(1-.38*f+.09*Math.sin(22*f-travel*39)+.63*f**9);
    for(let j=0;j<=sides;j++){
     const a=tau*j/sides;
     vertices.setXYZ((rings-i)*(sides+1)+j,px+r*Math.sin(a),py,pz+r*Math.cos(a))
    }
   }
   vertices.needsUpdate=true;jet.geometry.computeVertexNormals()
  }
  return fill-released
 }
}
function pigment(mat,value){
 mat.uniforms.tint.value.set(value).convertLinearToSRGB()
}
function stand(parent){
 const plate=group(parent),edge=finish('#d5b999',.612),pad=finish('#ead4b5',.36),line=finish('#ae8061',.91);
 const enamel=new T.Color('#06347e'),marine=new T.Color('#10547f'),foil=new T.Color('#70d3ff'),
  silver=new T.Color('#bbf5ff'),porcelain=new T.Color('#1194c9');
 const rows=[[0,.001],[1.091,.001]];
 arc(rows,1.091,.075,.08,.074,-pi/2,pi/2,18);
 rows.push([.976,.149],[0,.149]);
 lathe(plate,edge,rows);
 // One turned brass collar with two chamfers and 48 shallow flutes.
 // Reuse the plate's existing draw call and the obsidian transition.
 const collar=lathe(plate,line,[[1.153,.047],[1.176,.059],[1.177,.074],
  [1.177,.101],[1.169,.114],[1.15,.122]],192);
 sculpt(collar,(p,u)=>{
  const cut=.0048*(1-Math.cos(tau*48*u));
  p.x*=1-cut;p.z*=1-cut
 });
 lathe(plate,pad,[[1.03,.14],[.99,.155],[.945,.162],[0,.162]]);
 return {plate,paint(c,g){
  edge.uniforms.tint.value.set('#c49f77').lerp(enamel,c).lerp(marine,g).convertLinearToSRGB();
  line.uniforms.tint.value.set('#f1d8ac').lerp(foil,c).lerp(silver,g).convertLinearToSRGB();
  pad.uniforms.tint.value.set('#eccb99').lerp(porcelain,c).convertLinearToSRGB()
 }}
}
// The mesh is sampled with matching rings at each key shape. The same
// vertices carry the holes, patch centres, paint and engraving throughout.
function paperCup(root,thumb,backdrop,glassOnly,prepared){
 // One shared wall, lip and lid. No spare printed body behind the glass.
 const parts={...cupLevels.info(11),form:'cone',cap:'milk',pipe:'hook'};
 const main=group(root),lip=group(main),ref=profileFor(parts);
 const roll=round(lip,finish(vanilla),ref.top-.016,-.025,.052,.059);
 const lid=cap(main,parts,ref,2),straw=tube(main,parts,true);
 straw.bend(1);
 const shadow=thumb?null:ground(root);
 const mat=finish('#ffffff',.25,'PAPER');
 const table=group(root),base=stand(table);
 add(root,new T.HemisphereLight(0xffefd9,0xc0ad9a,1.71));
 add(root,new T.DirectionalLight(0xffedd7,1.91),-4,5,4);
 const patches=glassOnly?null:[makePatch(main,-.56,.632,.586,.418,-.24),makePatch(main,.59,.318,.54,.394,.22)];
 // The highball family cannot seek below the completed glass blank.
 // Its shader never samples kraft, even when reversing to level ten.
 if(glassOnly)mat.defines.GLASS_BLANK=1;
 const stock=glassOnly?null:prepared?.stock||kraftStock();
 const mark=prepared?.mark||stampMark();
 const relief={value:0},flash={value:0};
 mat.side=T.DoubleSide;
 const uniforms=mat.uniforms;
 for(const key of ['crush','repair','fresh','press','alloy','glimmer','soil','wearAmount','blue','grow','glossLogo','crystal','polish','laser','cobalt','smoke','badge'])uniforms[key]={value:0};
 Object.assign(uniforms,{relief,kraft:{value:stock},emblem:{value:mark},backdrop:{value:backdrop},screen:{value:new T.Vector2()}});
 const normal={H:1.885,top:.989,base:.715,rounding:.105,wall:t=>.715+.274*t+.025*Math.sin(pi*t)};
 const sticker=glassOnly?null:transferMark(main,mark,normal);
 const large={H:2.49,top:1.147,base:.897,rounding:.158,wall:t=>.897+.25*t+.047*Math.sin(pi*t)};
 const glass={H:2.538,top:1.113,base:.864,rounding:.072,wall:t=>.864+.243*t+.031*ramp(t,.782,.825)-.025*ramp(t,.861,1)};
 const wall=lathe(main,mat,outline(normal),196);
 const pool=glassOnly?null:spiltTea(table,wall,main);
 uniforms.drink={value:new T.Vector2(-1,0)};
 uniforms.fluidWave={value:new T.Vector3()};
 uniforms.heightOfCup={value:normal.H};
 const attributes=['position','normal','uv'];
 function sample(node){
  const geom=node.geometry;
  return attributes.map(name=>geom.attributes[name].array.slice())
 }
 function restoreShape(node,p,q,t){
  for(const [j,key] of attributes.entries()){
   const attr=node.geometry.attributes[key],arr=attr.array;
   if(t===0||t===1)arr.set(t?q[j]:p[j]);
   else for(let k=0;k<arr.length;k++)arr[k]=mix(p[j][k],q[j][k],t);
   attr.needsUpdate=true
  }
 }
 // The renderer creates a new rig at the paper/glass boundary. The
 // second rig always starts from the level 10 cut, even in reverse.
 // The first patch braces the left wall. Leave the opposite fold and its
 // rolled lip under tension until the lower patch lands. Build this pose
 // once from the existing vertices so reverse and interrupted seeks match.
 function braced(bent,flat){
  const mid=flat.map(a=>a.slice());
  for(let i=0;i<flat[0].length;i+=3){
   const fold=.49*ramp(flat[0][i],-.16,.46);
   for(let k=i;k<i+3;k++)for(let j=0;j<2;j++)mid[j][k]=mix(flat[j][k],bent[j][k],fold)
  }
  return mid
 }
 let creased,bracedWall,mended,smooth,big;
 if(!glassOnly){
  const blank=sample(wall);
  sculpt(wall,crease);
  creased=sample(wall);
  // Let the pressed-out folds retain some of their old shape until the
  // patches come off. Use the same rings for each pose, including reverse.
  restoreShape(wall,blank,blank,0);
  sculpt(wall,(p,u,t)=>{
   const a=tau*u;
   const r=pressedRadius(a,t);
   p.x*=r;p.z*=r;p.y+=.034*t*Math.sin(5*a+.6)
  });
  mended=sample(wall);
  bracedWall=braced(creased,mended);
  restoreShape(wall,blank,blank,0);
  sculpt(wall,(p,u,t)=>{
   const r=1+.016*bell(t-.163,.019)+.013*bell(t-.816,.018);
   p.x*=r;p.z*=r
  });
  smooth=sample(wall);
  wall.reshape(outline(large));
  sculpt(wall,(p,u,t)=>{
   const rib=.023*bell(t-.87,.048)+.017*bell(t-.138,.032);
   const grip=.016*Math.cos(tau*40*u)*ramp(t,.2,.3)*(1-ramp(t,.685,.765));
   p.x*=1+rib+grip;p.z*=1+rib+grip
  });
  big=sample(wall);
 }
 wall.reshape(outline(glass));
 sculpt(wall,(p,u,t)=>{
  const flatness=ramp(t,.043,.115)-ramp(t,.788,.834);
  const a=(u-.5)*tau,delta=a-Math.round(a*14/tau)*tau/14;
  const r=mix(1,Math.cos(pi/14)/Math.cos(delta),flatness);
  p.x*=r;p.z*=r
 });
 const cut=sample(wall);
 // The smooth collar stands slightly proud of the tapered, fluted wall.
 const tumbler={H:2.966,base:.765,top:1.101,rounding:.102,
  wall:t=>.765+.327*t+.073*ramp(t,.612,.692)-.064*ramp(t,.65,1)};
 const rim=sample(roll);
 let bentRim,bracedRim,mendedRim;
 if(!glassOnly){
  sculpt(roll,(p,u)=>{
   const relief=.011*Math.cos(8*tau*u+5);
   p.y+=.034*Math.sin(5*tau*u+.6);p.x*=1-relief;p.z*=1-relief
  });
  mendedRim=sample(roll);
  restoreShape(roll,rim,rim,0);
  sculpt(roll,(p,u)=>{
   p.x*=normal.top/ref.top;p.z*=normal.top/ref.top;p.y+=normal.H;
   crease(p,u,clamp(p.y/normal.H));p.y-=normal.H;
   p.x*=ref.top/normal.top;p.z*=ref.top/normal.top
  });
  bentRim=sample(roll);
  bracedRim=braced(bentRim,mendedRim);
 }
 const top=lid.frame,pipe=straw.frame;
 const tubeMats=[];
 const ringMats=[];
 top.traverse(o=>{if(o.material)ringMats.push(o.material)});
 pipe.traverse(o=>{
  if(!o.material)return;
  tubeMats.push(o.material);
  o.material.defines.TUBING=1;
  o.material.uniforms.metal={value:0};o.material.uniforms.colorFill={value:0};
  o.material.uniforms.tubeBand={value:o===pipe.children[0]?0:1}
 });
 const lidStone={value:0},plateStone={value:0},cutStem={value:0};
 const cover={glaze:{value:0},prism:{value:0},frost:{value:0},midnight:{value:0}};
 const cork={value:0};
 function obsidian(m,amount){
  m.defines.OBSIDIAN=1;m.uniforms.obsidian=amount
 }
 for(const m of ringMats){
  obsidian(m,lidStone);m.defines.GRIP=1;Object.assign(m.uniforms,cover)
 }
 base.plate.traverse(o=>{
  if(o.material){
   obsidian(o.material,plateStone);
   o.material.defines.COASTER=1;o.material.uniforms.cork=cork
  }
 });
 for(const m of tubeMats.slice(0,2)){
  m.defines.QUARTZ=1;
  Object.assign(m.uniforms,{backdrop:{value:backdrop},cut:cutStem,flash})
 }
 let jewel,roundTube,cutTube;
 function crystallize(amount,stem){
  if(amount>0&&!jewel)jewel=rockCrystal(main,tumbler,backdrop,flash);
  if(jewel){
   jewel.visible=amount>0;
   jewel.position.z=-.16*(1-amount)
  }
  relief.value=ramp(amount,.42,.9);
  if(stem===cutStem.value)return;
  if(!cutTube){
   roundTube=sample(straw.shell);
   straw.bend(1,true);
   cutTube=sample(straw.shell)
  }
  restoreShape(straw.shell,roundTube,cutTube,stem);
  cutStem.value=stem
 }
 const startLid=['#fff5dc','#bc996e','#fff2d6','#f3d9aa','#dbb991','#503425'];
 const colorLid=['#02539a','#032c65','#21c2e9','#95fbff','#024386','#002042'];
 const finalLid=['#1077b7','#2d5980','#b3efff','#e6fbff','#1a679a','#102e57'];
 const stroke=roller(root,true).arm;
 const colorRoll=stroke.children[0].children[0].material;
 pigment(colorRoll,'#0872c3');
 let lastShape,lastBend=5,extendGlass;
// After the highball is engraved, a single clock
// drives the light, the fracture and the material left behind on each cut.
function amethystPass(profile){
 const stage={value:v(0,0,0)};
 const shared=`
 uniform vec3 mineral;
 vec3 quartz(float light,float glint){
  vec3 deep=vec3(.098,.021,.261),purple=vec3(.466,.118,.854);
  vec3 violet=mix(deep,purple,smoothstep(.02,.58,light));
  violet=mix(violet,vec3(.887,.684,1.),smoothstep(.48,1.,light));
  violet+=glint*vec3(.805,.823,1.);
  if(mineral.z<=0.)return violet;
  // Dense red at depth, scarlet through the table and a near-white
  // reflection on the facets facing the light.
  vec3 ruby=mix(vec3(.172,.003,.031),vec3(.899,.008,.113),smoothstep(.01,.65,light));
  ruby=mix(ruby,vec3(1.19,.488,.54),smoothstep(.53,1.08,light));
  ruby+=vec3(.91,.935,.997)*glint;
  return mix(violet,ruby,mineral.z);
 }
 // Angle-dependent specular reflections, with a final pass of light
 // across the new crystal before the studio lighting takes over.
 float polishRay(float x){
  float d=x-10.*(mineral.x-.814);
  return exp(-35.*d*d)*(1.-smoothstep(.93,1.,mineral.x));
 }
 vec3 radiance(vec3 base,float t,float line,float halo){
  float power=smoothstep(.0,.211,t)*(1.-smoothstep(.30,.634,t));
  float core=smoothstep(.102,.26,t)*(1.-smoothstep(.285,.55,t));
  base=mix(base,vec3(.24,.02,.96),.96*power*halo);
  base+=vec3(.06,.018,.41)*halo*power;
  base+=vec3(.25,.26,1.05)*power*line+vec3(.54,.65,1.)*core*line*line*line;
  return base;
 }`;
 function bind(material,code=''){
  material.uniforms.mineral=stage;
  material.fragmentShader=shared+material.fragmentShader.replace('col*=ao;',()=>code+'\ncol*=ao;');
  material.needsUpdate=true
 }
 bind(mat);
 const inlay=`
  if(mineral.y>0.){
   // Polar coordinates on the original lozenge. Each quadrant has
   // a table, two kite cuts and a thin, highly reflective girdle.
   vec2 g=vec2(x,y*mix(.49,.40,upper))/mix(.366,.281,upper);
   vec2 a=abs(g);
   float d=a.x+a.y;
   float aaStone=clamp(.65*fwidth(d),.006,.095);
   float t=mineral.x-.052*upper-.029*abs(sin(1.256637*floor(panel+.5)));
   float side=sign(g.x),endSign=sign(g.y);
   float kite=a.x-a.y;
   float halfCut=step(.0,kite);
   float orient=side*endSign;
   float facet=step(.0,d-.58-.15*abs(kite));
   float table=1.-step(.345,d);
   float tilt=orient*(1.-2.*halfCut);
   float face=2.2*tilt+1.6*side+.8*endSign+facet*2.9+table*1.6;
   float fire=.5+.5*cos(face+3.4*r.x+2.3*r.y);
   float light=.105+.52*fire+.22*(1.-d)+.15*abs(kite)+.095*endSign;
   light+=.20*step(.79,d)*(-tilt)+.19*pow(max(0.,1.-abs(kite)),4.);
   float ridge=exp(-116.*abs(d-.874))+.74*exp(-88.*abs(d-.58-.15*abs(kite)));
   float reflection=pow(fire,10.)*(.05+.33*facet);
   vec3 jewel=quartz(light,reflection+.41*ridge);
   jewel+=mix(vec3(.39,.21,.65),vec3(.63,.24,.31),mineral.z)*exp(-9.*abs(g.y+.18*g.x))*(1.-facet);
   float mount=1.-smoothstep(.96-aaStone,.985+aaStone,d);
   float edgeShine=1.-smoothstep(.019,.046+aaStone,abs(d-.977));
   vec3 setting=mix(col,mix(vec3(.096,.037,.24),vec3(.216,.014,.028),mineral.z),mount);
   setting=mix(setting,jewel,1.-smoothstep(.861-aaStone,.876+aaStone,d));
   setting=mix(setting,mix(mix(vec3(.54,.42,.99),vec3(.98,.34,.39),mineral.z),vec3(.985,.904,1.),.5+.45*orient),edgeShine);
   setting+=polishRay(n.x*.85+.16*g.x)*mount*(.13+.44*fire)*vec3(.94,.73,1.);
   float exposed=smoothstep(.29,.50,t+.055*tilt+.031*facet);
   vec3 stone=mix(col,setting,exposed);
   float veins=exp(-8.*max(.0,gap));
   float glow=exp(-2.6*max(.0,d-.68));
   stone=radiance(stone,t,clamp(.87*grooveMask+.22*veins+.47*mount*smoothstep(.16,.29,t),.0,1.),glow);
   col=mix(col,stone,room*mineral.y);
  }
  if(mineral.y>0.){
   float spill=exp(-14.*(1.-U.y))*(1.-engraving);
   spill+=.48*exp(-16.*abs(.18-U.y))*(1.-smoothstep(.16,.24,U.y))*(1.-p.x);
   col=radiance(col,mineral.x-.063,.12*spill,spill*mineral.y);
  }`;
 function coatLid(){
  base.plate.traverse(o=>{
   if(o.material)bind(o.material,`
    if(mineral.x>0. && mineral.x<.66){
     float light=.25+.45*max(.0,n.y);
     col=radiance(col,mineral.x-.016,.15*light,light);
    }`)
  });
  // Cut the crown and outer wall of the lid on matching radial planes.
  // Leave the socket and seal in place as thin polished metal borders.
  for(const [i,m] of ringMats.entries()){
   if(i===5)continue;
   const crown=m===lid.milk,trim=i!==0&&!crown;
   bind(m,`
   if(mineral.y>0.){
    float az=atan(L.x,L.z+.00001)-.106;
    float sector=az*24./6.2831853;
    float sx=fract(sector+.5)-.5;
    float radius=length(L.xz);
    float h=${crown?'clamp((radius-.21)/.89,.0,1.)':'clamp((L.y+.024)/.166,.0,1.)'};
    float t=mineral.x-.069-.033*cos(az*4.)-.021*h;
    float cut=abs(sx)*2.;
    float diagonal=cut-abs(2.*h-1.);
    float width=clamp(.5*fwidth(diagonal),.012,.21);
    float slice=smoothstep(-width,width,diagonal);
    float plane=sign(sx)*slice;
    float index=floor(sector+.5)*6.2831853/24.;
    float seed=sin(7.*index+2.1);
    float flash=.5+.5*cos(6.7*r.x+4.*r.y+1.87*plane+2.6*smoothstep(.48,.52,h)+seed*1.19);
    float color=.10+.18*seed+.43*flash+.235*h+.148*(1.-cut);
    color+=.12*plane-.17*slice;
    float seam=exp(-52.*abs(diagonal))+.59*exp(-48.*(1.-cut));
    float specular=.19*seam+.29*pow(flash,12.)+.24*exp(-49.*abs(h-.87));
    vec3 stone=quartz(color,specular);
    ${trim?'stone=mix(mix(vec3(.31,.14,.67),vec3(.584,.034,.067),mineral.z),vec3(.965,.873,1.),.66+.29*r.y+.28*r.x);':''}
    stone+=mineral.y*polishRay(.91*n.x+.39*L.x)*vec3(.49,.33,.62)*(.23+.77*flash);
    float exposure=smoothstep(.28,.513,t+.068*seed-.043*plane);
    vec3 show=mix(col,stone,exposure);
    float veins=.17+.58*seam+.58*pow(abs(2.*h-1.),6.);
    show=radiance(show,t,min(1.,veins+.43*smoothstep(.13,.25,t)),.98);
    col=mix(col,show,mineral.y);
   }`);
  }
 }
 let animate;
 return {inlay,coatLid,update(at){
  stage.value.set(clamp(at-13),at>13?1-ramp(at,17,17.53):0,ramp(at,16.43,16.48));
  if(at>13&&at<14)animate??=crystalFlakes(profile,stage);
  animate?.(stage.value.x)
 }}
}

// A thin glass shell separates into tetrahedra. The mesh contains
// rest poses only. A reversible shader samples the same flight on any seek.
function crystalFlakes(profile,stage){
 const positions=[],starts=[],speeds=[],lights=[],corners=[],spans=[];
 const point=(angle,y,r)=>v(r*Math.sin(angle),y,r*Math.cos(angle));
 let seed=14013;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function flake(a,b,c,when,dust=false){
  const center=a.clone().add(b).add(c).multiplyScalar(1/3);
  const ang=Math.atan2(center.x,center.z);
  const spin=random(),birth=when+.093*random();
  const vel=point(ang+(random()-.5)*1.69,(random()-.24)*(dust?2.16:1.26),
                  (.46+random()*1.14)*(dust?1.64:1));
  const back=center.clone().addScaledVector(point(ang,.18,1),dust?-.012:-.029);
  for(const p of [a,b,c, a,back,b, b,back,c, c,back,a]){
   positions.push(p.x-center.x,p.y-center.y,p.z-center.z);
   starts.push(center.x,center.y,center.z,birth);
   speeds.push(vel.x,vel.y,vel.z,spin+(dust?1:0))
  }
 }
 function sparks(p,t){
  const s=.008+.03*random();
  flake(p,p.clone().add(v(s,s,.0)),p.clone().add(v(-s,s*.7,s)),t,true)
 }
 function glow(p,w,h,t){
  for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
   lights.push(...p.toArray());corners.push(x,y);spans.push(w,h,t)
  }
 }
 // The two courses of lozenges share the coordinates of the cut shader.
 for(let i=0;i<10;i++)for(const upper of [false,true]){
  if(upper&&!i)continue;
  const az=.106+tau*i/10;
  const delay=(upper?.052:0)+.029*Math.abs(Math.sin(tau*i/5));
  function panel(x,y){
   const t=upper?.779+y*.281/.40/5.27:.34+y*.366/.49/5.65;
   const a=x*(upper?.281:.366)*tau/10;
   const glassRadius=profile.wall((t*profile.H-profile.rounding)/(profile.H-profile.rounding));
   const flat=upper?1:Math.cos(pi/10)/Math.cos(a)-.009;
   return point(az+a,profile.H*t,glassRadius*flat+.014)
  }
  const origin=panel(0,0);
  glow(origin,.42,.67,delay);
  const hub=panel(.25*(random()-.5),.39*(random()-.5));
  const polygon=[[0,1],[.5,.5],[1,0],[.5,-.5],[0,-1],[-.5,-.5],[-1,0],[-.5,.5]];
  const points=polygon.map(([x,y])=>panel(x,y));
  for(let j=0;j<8;j++){
   flake(hub,points[j],points[(j+1)%8],.238+delay);
   if(j%2===0)sparks(points[j],.222+delay)
  }
 }
 const rim=profile.top/ref.top;
 for(let j=0;j<24;j++){
  const arc=(f,h,r)=>point(.106+(j+f-.5)*tau/24,profile.H+h*1.145,r*rim);
  const delay=.069+.033*Math.cos(tau*j/6);
  const a=arc(0,-.013,1.202),b=arc(1,-.013,1.202);
  const c=arc(0,.15,1.196),d=arc(1,.15,1.196);
  const e=arc(.5,.223,.879),f=arc(0,.26,.635),g=arc(1,.26,.635);
  flake(a,b,d,.263+delay);flake(a,d,c,.239+delay);
  flake(c,d,e,.262+delay);flake(f,g,e,.238+delay);
  sparks(c,.25+delay);sparks(d,.30+delay);
  glow(arc(.5,.12,1.21),.61,.71,delay)
 }
 function geometry(streams){
  const geo=new T.BufferGeometry();
  for(const [name,data,size] of streams)geo.setAttribute(name,new T.BufferAttribute(new Float32Array(data),size));
  return geo
 }
 const shell=geometry([['position',positions,3],['spawn',starts,4],['flight',speeds,4]]);
 shell.computeVertexNormals();
 const fragments=mesh(main,shell,new T.ShaderMaterial({
  uniforms:{mineral:stage},transparent:true,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:`
   uniform vec3 mineral;
   attribute vec4 spawn,flight;
   varying vec3 plane,bary;
   varying vec4 state;
   vec3 spin(vec3 p,vec3 axis,float t){
    return p*cos(t)+cross(axis,p)*sin(t)+axis*dot(axis,p)*(1.-cos(t));
   }
   void main(){
    float dust=step(1.,flight.w),seed=fract(flight.w);
    float age=max(0.,2.8*(mineral.x-spawn.w));
    vec3 origin=spawn.xyz;
    vec3 offset=age*flight.xyz;
    // Solve the first impact analytically, including the raised coaster.
    float fall=(flight.y+sqrt(flight.y*flight.y+19.6*(origin.y+.14)))/9.8;
    float floorY=length(origin.xz+fall*flight.xz)<.945?.026:-.14;
    fall=(flight.y+sqrt(flight.y*flight.y+19.6*(origin.y-floorY)))/9.8;
    float bounce=max(0.,age-fall);
    float impact=.13+.17*seed;
    offset.y-=4.9*age*age;
    if(age>fall){
     offset.y=floorY-origin.y+max(0.,4.9*bounce*(impact-bounce));
     offset.xz-=.72*bounce*flight.xz;
    }
    float fade=smoothstep(fall-.034,fall+impact,age);
    float release=smoothstep(.0,.046,age);
    vec3 axis=normalize(vec3(.43+flight.z,seed-.37,-flight.x));
    float angle=(6.+12.*seed)*min(age,fall+impact);
    float size=(1.-fade)*(1.-(.36+.38*seed)*smoothstep(.0,.43,age));
    vec3 pos=origin+offset+size*spin(position,axis,angle);
    plane=normalMatrix*spin(normal,axis,angle);
    int corner=gl_VertexID%3;
    bary=corner==0?vec3(1.,0.,0.):corner==1?vec3(0.,1.,0.):vec3(0.,0.,1.);
    state=vec4(release*(1.-fade),age,dust,seed);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
   }`,
  fragmentShader:`
   varying vec3 plane,bary;
   varying vec4 state;
   void main(){
    if(state.x<.002)discard;
    vec3 n=normalize(plane);
    float flash=pow(abs(dot(n,normalize(vec3(-.5,.69,.52)))),7.);
    float light=abs(n.x-.65*n.y);
    vec3 edge=bary/max(fwidth(bary),vec3(.001));
    float bevel=1.-smoothstep(.0,.74,min(edge.x,min(edge.y,edge.z)));
    vec3 violet=mix(vec3(.13,.039,.384),vec3(.59,.327,.956),state.w);
    vec3 chip=mix(violet,vec3(.68,.77,1.),.54*light);
    chip+=vec3(.91,.83,1.)*(.92*flash+.36*state.z+.64*exp(-7.*state.y)+.41*bevel);
    gl_FragColor=vec4(chip,state.x*min(1.,.61+.28*flash+.23*bevel));
   }`
 }));
 fragments.frustumCulled=false;fragments.renderOrder=4;
 // Soft light spills into the air outside the silhouette. Anchor each
 // billboard on the rotating surface and attenuate the far side.
 const additive=T.AdditiveBlending??2; // The trimmed r186 build omits the named constant.
 const beams=mesh(main,geometry([['position',lights,3],['corner',corners,2],['span',spans,3]]),
  new T.ShaderMaterial({
   uniforms:{mineral:stage},transparent:true,blending:additive,depthWrite:false,depthTest:false,
   vertexShader:`
    attribute vec2 corner;
    attribute vec3 span;
    uniform vec3 mineral;
    varying vec2 uvLight;
    varying vec3 lamp;
    void main(){
     vec4 p=modelViewMatrix*vec4(position,1.);
     vec3 axis=normalize(normalMatrix*vec3(position.x,0.,position.z));
     float visible=smoothstep(-.37,.44,axis.z);
     float t=mineral.x-span.z;
     float shine=smoothstep(.04,.24,t)*(1.-smoothstep(.26,.65,t));
     float lid=step(2.74,position.y);
     float ray=exp(-64.*pow(abs(p.x-8.*(mineral.x-.814)),2.));
     lamp=vec3(visible*shine*(1.-lid*.49),visible*ray*(1.-smoothstep(.93,1.,mineral.x)),lid);
     uvLight=corner;
     p.xy+=corner*span.xy;
     gl_Position=projectionMatrix*p;
    }`,
   fragmentShader:`
    varying vec2 uvLight;
    varying vec3 lamp;
    void main(){
     vec2 q=abs(uvLight);
     float air=exp(-5.*dot(q,q));
     float star=exp(-46.*q.x-5.*q.y)+exp(-59.*q.y-3.8*q.x);
     vec3 light=vec3(.14,.043,.86)*air*lamp.x;
     light+=vec3(.83,.59,1.)*star*(lamp.x*.56+lamp.y*.60);
     gl_FragColor=vec4(light,1.);
    }`
  }));
 beams.frustumCulled=false;beams.renderOrder=5;
 return t=>{
  fragments.visible=t>.20&&t<.98;
  beams.visible=t>0&&t<1
 }
}

// The three fittings share the same timeline and the highball's existing
// material coordinates. The lid, wall and UDTL lettering remain in place.
function silverSetting(original,blown){
 const setting={value:v(0,0,0)};
 const elbow={value:new T.Vector2()};
 function bind(m,pass=''){
  m.uniforms.setting=setting;
  m.fragmentShader='uniform vec3 setting;\n'+m.fragmentShader.replace('col*=ao;',()=>pass+'\ncol*=ao;');
  m.needsUpdate=true
 }
 mat.fragmentShader=silverBadge+mat.fragmentShader;
 mat.uniforms.turnLight={value:0};
 bind(mat);
 const tube=straw.shell,tip=pipe.children[1];
 const mouth=tip.position.clone(),originalAngle=tip.rotation.z;
 straw.bend(.756,true);
 const lifted=sample(tube),end=tip.position.clone(),angle=tip.rotation.z;
 const silver=`
  float stripe=.5+.5*cos(r.x*5.7+1.6*r.y);
  vec3 metalTrim=mix(vec3(.217,.238,.348),vec3(1.09,1.14,1.25),stripe);
  metalTrim+=vec3(.69,.76,.98)*(.57*white+.54*glint+.35*spec+.25*edge);
 `;
 for(const m of tubeMats.slice(0,2)){
  m.uniforms.elbow=elbow;
  m.fragmentShader='uniform vec2 elbow;\n'+m.fragmentShader;
  bind(m,`
  if(setting.y>0.){
   ${silver}
   vec3 tint16=metalTrim;
   #ifdef STRAW
    // Eight long prism faces continue through the bend. The end collars
    // are measured along the centreline, so they stay square to the bore.
    float sector=U.x*8.;
    float u=fract(sector+.5)-.5;
    float plane=floor(sector+.5)*.78539816;
    float beam=.5+.5*cos(1.8*r.x+plane*3.+U.y*3.1);
    float seam=exp(-19.*(.5-abs(u)));
    vec3 glass16=mix(vec3(.114,.032,.257),vec3(.684,.337,1.),.78*beam+.15+u*.36);
    glass16+=vec3(.52,.38,.76)*(.53*seam+.39*edge+.41*glint+.44*white);
    glass16+=vec3(.58,.54,.79)*pow(beam,12.)*.34;
    if(elbow.x>0.){
     float s=(U.y-.403+.104*elbow.x)/(.43+.135*elbow.x);
     float bellows=smoothstep(-.012,.025,s)*(1.-smoothstep(.975,1.012,s));
     vec3 red=mix(vec3(.208,.006,.029),vec3(1.,.092,.179),.83*beam+.17+u*.39);
     red+=vec3(.98,.51,.55)*(.56*seam+.44*edge+.37*glint+.36*white);
     glass16=mix(glass16,red,elbow.y);
     float fold=.5-.5*cos(50.26548*s);
     vec3 pleat=glass16*(.34+.85*fold)+.63*pow(fold,4.)*metalTrim;
     pleat+=vec3(.32,.33,.36)*pow(fold,9.);
     glass16=mix(glass16,pleat,bellows*elbow.x);
     glass16=mix(glass16,metalTrim,elbow.x*(1.-smoothstep(.025,.037,min(abs(s),abs(s-1.)))));
    }
    float collar=max(.119-U.y,U.y-1.071);
    float groove=exp(-168.*abs(collar-.023));
    metalTrim*=1.-.72*groove;
    metalTrim+=vec3(.77,.83,1.)*exp(-136.*abs(collar));
    tint16=mix(glass16,metalTrim,smoothstep(-.004,.003,collar));
    tint16+=vec3(.73,.56,1.)*exp(-30.*abs(U.y-setting.y*1.52+.16));
   #endif
   col=mix(col,tint16,setting.y);
  }`);
 }
 // Press the whole coaster into a decagon, keeping the top at the same
 // height and extending the lower edge beneath it for a deeper bevel.
 base.plate.traverse(o=>{
  if(!o.material)return;
  const m=o.material;
  m.vertexShader='uniform vec3 setting;\n'+m.vertexShader.replace('vec4 p=modelViewMatrix*vec4(coord,1.);',`
   if(setting.x>0.){
    float angle=atan(coord.x,coord.z+.00001)-.106;
    float planeOffset=fract(angle*1.59154943+.5)-.5;
    coord.xz*=mix(1.,1.16*.95105652/cos(planeOffset*.62831853),setting.x);
    coord.y-=setting.x*(.162-coord.y)*.55;
   }
   vec4 p=modelViewMatrix*vec4(coord,1.);`);
  bind(m,`
   if(setting.x>0.){
    ${silver}
    float sector=(atan(L.x,L.z+.00001)-.106)*1.59154943;
    float panel=floor(sector+.5);
    float x=fract(sector+.5)-.5;
    float radial=length(L.xz)*cos(.62831853*x);
    float h=(L.y+.089)/.251;
    float face=.5+.5*cos(panel*2.51327+.78+r.x*2.);
    float edgeLight=exp(-60.*(.5-abs(x)));
    vec3 slate=vec3(.037,.035,.092)+face*vec3(.094,.082,.14);
    slate+=mix(vec3(.174,.089,.336),vec3(.39,.061,.079),mineral.z)*exp(-17.*abs(radial-1.038));
    slate+=vec3(.42,.43,.69)*(.38*edgeLight+.13*white+.29*glint);
    // Paired brilliant cuts on each flat echo the amethyst lid.
    float u=fract(2.*x)-.5;
    float facet=2.*abs(u)+3.6*abs(h-.5);
    float facetKey=sign(u)*(h>.5?1.:-1.);
    float shade=.41+.28*face+.22*facetKey+.108*(h-.52);
    shade+=.32*step(1.,facet)*(1.-2.*face);
    vec3 stone=quartz(shade,.27*exp(-22.*abs(facet-1.))+.18*edgeLight);
    float band=abs(h-.5);
    vec3 plinth=mix(slate,stone,1.-smoothstep(.243,.28,band));
    float trim=1.-smoothstep(.022,.048,abs(band-.303));
    trim=max(trim,exp(-93.*abs(radial-1.16))*smoothstep(.82,.93,h));
    plinth=mix(plinth,metalTrim+.21,trim);
    plinth+=vec3(.53,.36,.83)*exp(-24.*abs(n.x+1.3-2.6*setting.x));
    col=mix(col,plinth,setting.x);
   }`);
 });
 // Sampling the silver bend moves both meshes. Apply the requested pose
 // on the first frame, even when opening an already unlocked glass cup.
 let previousGlass,previousStem,previousBend,previousFlex;
 return {update(at,glassAmount,pull,turnLight){
  mat.uniforms.turnLight.value=clamp(turnLight);
  const t=at-15,release=1-ramp(t,2,2.19);
  const stem=ramp(t,.19,.68)*release;
  const mark=clamp((t-.404)/.596)*release;
  setting.value.set(ramp(t,.014,.43)*release,stem,mark);
  const u=t-1;
  const flex=ramp(u,.006,.118)*(1-ramp(u,1,1.14));
  elbow.value.set(flex,ramp(u,.43,.48)*release);
  const motion=-.52*bump(u,.008,.087,.175)+.25*bump(u,.11,.165,.221)
              -.12*bump(u,.166,.22,.295)+.12*bump(u,.48,.548,.62);
  const bend=.756+flex*(.183+motion+pull);
  if(flex>0.){
   if(bend!==previousBend||flex!==previousFlex)straw.bend(bend,false,false,flex);
  }else if(glassAmount!==previousGlass||stem!==previousStem||previousFlex){
   if(glassAmount<1)restoreShape(tube,original,blown,glassAmount);
   else restoreShape(tube,blown,lifted,stem);
   tip.position.lerpVectors(mouth,end,stem);
   tip.rotation.z=mix(originalAngle,angle,stem);
  }
  previousGlass=glassAmount;previousStem=stem;previousFlex=flex;previousBend=bend;
  pipe.scale.multiplyScalar(1+.108*stem);
 }}
}

// The bent straw, lid, rim and wave share the original stamp's 768-unit
// coordinates. Shade the curved glass itself so the halo never floats free.
const silverBadge=`
 uniform float turnLight;
 float lineGap(vec2 p,vec2 a,vec2 b){
  vec2 dir=b-a;
  return length(p-a-dir*clamp(dot(p-a,dir)/dot(dir,dir),0.,1.));
 }
 vec3 lightBadge(vec3 glass,vec2 uv,float view,float time){
  vec2 pos=(uv-.5)*vec2(768.,-768.);
  float aa=clamp(.51*max(fwidth(pos.x),fwidth(pos.y)),.8,18.);
  if(abs(pos.x)>262.||pos.y>75.||pos.y< -420.)return glass;
  float lift=smoothstep(.03,.62,time);
  vec2 p=(pos-vec2(0.,54.))/(1.+.118*lift)+vec2(0.,54.);
  vec2 q=vec2(abs(p.x),p.y);
  float cup=lineGap(q,vec2(137.,-161.),vec2(104.,17.));
  cup=min(cup,abs(length(max(q-vec2(73.,16.),0.))-31.)+max(0.,16.-q.y));
  float lid=abs(length(max(vec2(q.x-87.,-q.y-166.),0.))-48.)+max(0.,q.y+166.);
  float rim=length(vec2(max(0.,q.x-160.),q.y+161.));
  float stem=min(lineGap(p,vec2(32.,-161.),vec2(78.,-287.)),
                 lineGap(p,vec2(78.,-287.),vec2(133.,-296.)));
  float d=min(min(cup,lid),min(rim,stem));
  float line=11.4+1.6*lift;
  float ink=1.-smoothstep(line-aa,line+aa,d);
  float edge=max(0.,d-line);
  // Fill the signature wave with a polished silver reflection that
  // shifts across the metal as the glass turns in the viewer.
  float water=p.y+64.+14.*sin(.025*p.x);
  float bounds=length(max(vec2(q.x+.19*(q.y-16.)-74.,q.y-13.),0.))-13.;
  float wave=1.-smoothstep(-aa,aa,max(-water,bounds));
  float sky=.5+.5*cos(.031*p.x+.019*p.y+view*2.7);
  float sheen=.5+.5*cos(.047*p.y+.022*p.x+view*2.2+1.6);
  vec3 ice=vec3(.75,.865,1.);
  vec3 chrome=mix(vec3(.245,.296,.414),vec3(.972,.99,1.),sheen);
  chrome+=ice*(.36*pow(sky,5.)+.96*exp(-abs(water)*.12));
  vec3 wire=mix(vec3(.54,.64,.78),vec3(1.28,1.36,1.48),.17+.83*sky);
  wire+=ice*.55*exp(-.20*abs(d-line+3.));
  // The permanent silver glow and the moving glint have separate clocks.
  float trail=p.x*.49+p.y-156.+time*748.;
  float sweep=exp(-.00029*trail*trail);
  float pulse=exp(-54.*(time-.72)*(time-.72));
  float light=(.52*exp(-.095*edge)+.24*exp(-.029*edge))*(.81+1.8*sweep+.71*pulse);
  float fade=smoothstep(-412.,-338.,pos.y)*(1.-smoothstep(52.,72.,pos.y))
             *(1.-smoothstep(198.,262.,abs(pos.x)));
  vec3 lit=mix(glass,chrome,wave);
  lit=mix(lit,wire,ink);
  lit+=ice*(light*(1.-.84*ink)+.69*sweep*(wave+ink));
  if(turnLight>0.){
   vec2 spark=p-vec2(-137.,-161.);
   vec2 f=abs(mat2(.966,-.259,.259,.966)*spark);
   // Soften the rays below a pixel in the small side-by-side previews.
   float star=exp(-.0048*max(0.,f.x-.32*aa)*max(0.,f.y-.32*aa)-.014*length(f));
   float halo=exp(-.001*dot(f,f));
   lit+=ice*(3.25*star+.92*halo)*turnLight;
  }
  return mix(glass,lit,fade);
 }`;

// The same clock drives the moving fire front, carbon layer, fabric and
// newly uncovered stones. Scrubbing or rotating doesn't restart the effect.
function rubyPass(){
 const clock={value:0},rag={value:v(0,0,0)};
 const noise=`
  float fleck(vec2 p){
   vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
   q+=dot(q,q.yzx+33.33);
   return fract((q.x+q.y)*q.z);
  }
  float turbulence(vec2 p){
   vec2 i=floor(p),f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(fleck(i),fleck(i+vec2(1.,0.)),f.x),
              mix(fleck(i+vec2(0.,1.)),fleck(i+1.),f.x),f.y);
  }`;
 const shared=`
  uniform float ignition;
  uniform vec3 clothPose;
  uniform vec2 viewport17;
  ${noise}
  // Four overlapping passes. The previous strokes remain clean while
  // the cloth rounds each corner and reverses direction.
  float stroke17(vec2 p,float stepNo,float y,float direction){
   if(clothPose.z<stepNo)return 1.;
   float t=clamp(clothPose.z-stepNo,0.,1.);
   float x=.5-.29*direction*cos(3.14159265*t);
   float dx=max(0.,(p.x-x)*direction);
   float dy=p.y-y-.025*sin(8.*(p.x-.5));
   return length(vec2(dx,dy*1.03))-.132;
  }
  vec3 temper(vec3 original,vec3 normal,float edge){
   float t=ignition;
   vec2 p=gl_FragCoord.xy/viewport17;
   p.y=1.-p.y;
   float grain=fleck(floor(p*917.));
   float cloud=turbulence(p*14.9)+.53*turbulence(p*42.7)+.27*turbulence(p*106.);
   float front=.992-1.24*smoothstep(.106,.469,t);
   float trail=p.y-front+.097*(cloud-.88);
   float coal=smoothstep(-.046,.058,trail)*smoothstep(.096,.19,t);
   float heat=exp(-19.*abs(trail+.057))*(.63+.57*grain);
   float glow=exp(-4.8*abs(trail+.03))*(.28+edge*.94+.38*max(.0,normal.y));
   float light=(heat+glow)*smoothstep(.069,.145,t)*(1.-smoothstep(.367,.465,t));
   // Granular, mostly matte carbon. Preserve the edge lighting and a
   // faint impression of the engravings under the ash.
   float ash=.018+.097*cloud+.055*grain+.039*turbulence(p*232.);
   ash*=.44+.27*max(.0,normal.y)+.41*edge;
   vec3 residue=ash*vec3(.946,.919,.936)+edge*vec3(.097,.107,.116);
   float relief=dot(min(original,vec3(1.)),vec3(.31,.43,.26));
   residue+=relief*(.032+.071*cloud*cloud);
   float wipe=0.,shadow=0.,gloss=0.;
   if(clothPose.z>-.35){
    float gap=min(min(stroke17(p,0.,.252,1.),stroke17(p,1.,.475,-1.)),
                  min(stroke17(p,2.,.681,1.),stroke17(p,3.,.89,-1.)));
    float streak=turbulence(vec2(p.x*17.,p.y*475.));
    float path=gap+.009*(cloud-.94)+.012*(streak-.5);
    wipe=1.-smoothstep(-.017,.008,path);
    wipe=mix(wipe,1.,smoothstep(3.89,4.14,clothPose.z));
    vec2 delta=p-clothPose.xy;
    shadow=.62*exp(-42.*max(0.,length(delta*vec2(.96,.85))-.115));
    gloss=exp(-65.*abs(path+.019))*(.23+.46*streak)
           *(1.-smoothstep(.128,.25,length(delta)));
   }
   vec3 surface=mix(original,residue,coal*(1.-wipe));
   surface+=vec3(1.21,.273,.027)*light+vec3(1.,.727,.45)*gloss;
   return mix(original,surface*(1.-shadow),1.-smoothstep(.956,.99,t));
  }`;
 const mats=new Set([mat,roll.material,...ringMats,...tubeMats]);
 base.plate.traverse(o=>{if(o.material)mats.add(o.material)});
 for(const m of mats){
  Object.assign(m.uniforms,{ignition:clock,clothPose:rag,viewport17:uniforms.screen});
  m.fragmentShader=shared+m.fragmentShader.replace('col*=ao;',`
   if(ignition>.06 && ignition<.99)col=temper(col,n,edge);
   col*=ao;`);
  m.needsUpdate=true
 }
 const flame=rubyFire(clock,noise),cloth=polishingCloth(clock,rag,noise);
 return at=>{
  const t=clock.value=clamp(at-16);
  flame.visible=t>.05&&t<.585;
  cloth.visible=t>.451&&t<.986;
  if(!cloth.visible){rag.value.z=t<.5?-1:5;return}
  const s=(t-.541)/.097;
  const enter=1-ramp(s,-.68,0),exit=ramp(s,4,4.55);
  const x=.5-.29*Math.cos(pi*Math.max(0,Math.min(4,s)))-.43*(enter+exit);
  const y=.252+.223*ramp(s,.71,1.29)+.206*ramp(s,1.71,2.29)
         +.209*ramp(s,2.71,3.29)+.025*Math.sin((x-.5)*8)-.19*enter+.19*exit;
  rag.value.set(x,y,s)
 }
}

// Successive, independently sheared flame fronts around the glass. The
// original depth buffer hides tongues on the far side of the silhouette.
function rubyFire(clock,noise){
 const fire=group(root);
 // Warm the surrounding air. The plume is behind the glass and keeps
 // rising for a moment after the fire has died on the surface.
 const air=mesh(fire,new T.PlaneGeometry(1,1),new T.ShaderMaterial({
  uniforms:{ignition:clock},transparent:true,depthWrite:false,
  vertexShader:`
   varying vec2 air;
   void main(){
    air=(uv-.5)*vec2(7.4,7.4);
    vec4 p=modelViewMatrix*vec4(0.,2.15,0.,1.);
    p.xy+=air;p.z-=1.55;
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`
   uniform float ignition;
   varying vec2 air;
   ${noise}
   void main(){
    float t=ignition,y=air.y+2.15;
    float height=smoothstep(.082,.295,t);
    float warm=smoothstep(.061,.154,t)*(1.-smoothstep(.321,.475,t));
    float plume=smoothstep(.184,.371,t)*(1.-smoothstep(.437,.578,t));
    vec2 p=air*vec2(1.95,1.39)-vec2(.0,11.*t);
    float n=turbulence(p*.72);
    p.x+=1.44*n;
    float billow=.49*turbulence(p)+.31*turbulence(2.36*p)+.2*turbulence(5.47*p);
    float fog=smoothstep(.19,.89,billow)*exp(-.51*air.x*air.x);
    fog*=smoothstep(1.03,3.54,y)*plume;
    float edge=abs(abs(air.x)-1.12);
    float ray=exp(-2.3*edge*edge)*(1.-smoothstep(3.13*height,1.11+3.46*height,y));
    ray*=warm*smoothstep(-.49,.18,y)*(.4+.71*billow);
    vec3 orange=mix(vec3(.86,.111,.025),vec3(1.,.559,.042),ray);
    vec3 color=mix(orange,vec3(.195,.183,.209)+.37*billow,fog/(fog+ray+.001));
    gl_FragColor=vec4(color,min(1.,.73*ray+.67*fog));
   }`
 }));
 air.frustumCulled=false;air.renderOrder=2;
 for(let layer=0;layer<3;layer++){
  const surface=mesh(fire,new T.PlaneGeometry(1,1,112,40),new T.ShaderMaterial({
   uniforms:{ignition:clock,course:{value:layer}},
   transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
   vertexShader:`
    uniform float ignition,course;
    varying vec2 field;
    varying float front,phase,spread;
    void main(){
     float t=ignition,a=6.2831853*(uv.x-.5)+course*.37;
     float height=uv.y;
     float rise=smoothstep(.281,.51,t);
     float reach=smoothstep(.067,.277,t);
     float limit=.15+(4.42-.33*course)*reach;
     float swirl=sin(5.*a-31.*t)+.56*sin(8.*a+48.*t);
     float low=.024+rise*(3.54+.53*swirl);
     float high=mix(low,limit,height);
     float az=a+.051*height*swirl+.093*sin(2.68*high-t*25.+course);
     float width=.915+.045*high+.132*course+.059*swirl;
     width+=.118*height*sin(5.*a+high*3.-t*26.);
     width+=.215*(1.-smoothstep(.0,.33,high));
     vec3 pos=vec3(sin(az)*width,high,cos(az)*width);
     field=vec2(uv.x*27.+course*4.,high);
     front=cos(az-.106);phase=height;spread=rise;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
    }`,
   fragmentShader:`
    uniform float ignition,course;
    varying vec2 field;
    varying float front,phase,spread;
    ${noise}
    void main(){
     vec2 q=vec2(field.x,field.y*1.21-ignition*18.9);
     q.x+=2.35*(turbulence(q*.66+ignition*3.7)-.5)+.26*sin(4.*q.y+course);
     float curl=turbulence(q);
     q.x+=.54*curl;
     float fuel=.58*curl+.26*turbulence(q*2.42)+.12*turbulence(q*5.36)+.04*turbulence(q*11.7);
     float h=phase;
     float flame=fuel-.545*h-.093-.051*course-.087*max(0.,front);
     float fade=smoothstep(.0,.064+.48*spread+.07*curl,h)*(1.-smoothstep(.75,1.,h));
     fade*=smoothstep(.073,.123,ignition)*(1.-smoothstep(.328,.476,ignition));
     float core=smoothstep(.004,.34,flame);
     float strength=fade*(.69*smoothstep(-.04,.061,flame)+.21*smoothstep(-.27,.018,flame));
     strength*=1.-.39*max(.0,front)*smoothstep(.231,.329,ignition);
     vec3 color=mix(vec3(1.,.106,.013),vec3(1.,.56,.022),smoothstep(-.035,.166,flame));
     color=mix(color,vec3(1.,.969,.478),core*core);
     color+=vec3(.0,.15,.41)*pow(core,7.);
     gl_FragColor=vec4(color,strength);
    }`
  }));
  surface.frustumCulled=false;surface.renderOrder=3+layer
 }
 // Embers lift into the air in the wake of the rising flame.
 const seeds=[],corners=[];
 for(let i=0;i<122;i++)for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
  seeds.push(i/122,(i*.618034)%1,(i*.414214)%1);corners.push(x,y)
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.BufferAttribute(new Float32Array(seeds),3));
 geo.setAttribute('corner',new T.BufferAttribute(new Float32Array(corners),2));
 const sparks=mesh(fire,geo,new T.ShaderMaterial({
  uniforms:{ignition:clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending??2,
  vertexShader:`
   uniform float ignition;
   attribute vec2 corner;
   varying vec2 point;
   varying float opacity;
   void main(){
    float born=.078+.315*position.y;
    float age=max(0.,5.6*(ignition-born));
    float a=position.x*50.2655;
    float r=1.07+.37*position.z+age*.64;
    float h=.24+3.32*smoothstep(.132,.487,born)+age*(2.3+2.6*position.z)-.83*age*age;
    vec4 p=modelViewMatrix*vec4(sin(a)*r+.19*sin(7.*age+a),h,cos(a)*r,1.);
    opacity=smoothstep(.0,.14,age)*(1.-smoothstep(.29,.92,age));
    p.xy+=corner*vec2(.026,.045+.064*position.z);
    p.x+=.031*corner.y*sin(7.*age+3.*a);
    point=corner;
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`
   varying vec2 point;
   varying float opacity;
   void main(){
    float core=exp(-8.*dot(point,point));
    gl_FragColor=vec4(1.,.42+.38*core,.077,opacity*core);
   }`
 }));
 sparks.frustumCulled=false;sparks.renderOrder=6;
 return fire
}

// A folded microfibre square. Its leading edge compresses against the glass,
// the far corners trail behind the change of direction.
function polishingCloth(clock,rag,noise){
 const cloth=group(root);
 for(let layer=0;layer<3;layer++){
  const square=mesh(cloth,new T.PlaneGeometry(1,1,44,44),new T.ShaderMaterial({
   uniforms:{clothPose:rag,fold:{value:layer},ignition:clock},
   side:T.DoubleSide,
   vertexShader:`
    uniform vec3 clothPose;
    uniform float fold,ignition;
    varying vec2 weave;
    varying vec3 fabric;
    void main(){
     float phase=clothPose.z;
     float velocity=sin(3.14159265*phase);
     float up=cos(3.14159265*phase);
     vec2 q=uv-.5;
     float spin=.255+.34*velocity-.092*fold;
     vec2 p=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*q;
     p.x-=velocity*.24*p.y*p.y;
     p.y+=.045*sin(p.x*7.+phase*3.)+.09*up*p.x;
     float wrinkle=sin(9.*p.x+phase*2.)*cos(7.*p.y+phase)+.38*sin(17.*p.y-6.*p.x);
     float depth=7.43+.66*dot(p,p)-.068*wrinkle-.171*fold;
     vec2 at=vec2(clothPose.x,1.-clothPose.y)-.5;
     at+=p*vec2(.254,.288)+fold*vec2(.009,-.008);
     fabric=vec3(at*(.4617364*depth),-depth);
     weave=uv;
     gl_Position=projectionMatrix*vec4(fabric,1.);
    }`,
   fragmentShader:`
    uniform float fold,ignition;
    varying vec2 weave;
    varying vec3 fabric;
    ${noise}
    void main(){
     vec2 u=abs(weave-.5);
     float seam=.058-length(max(u-.442,0.));
     vec3 n=normalize(cross(dFdx(fabric),dFdy(fabric)));
     float l=.64+.43*dot(n,normalize(vec3(-.5,.72,.54)));
     if(seam<.0)discard;
     float grain=fleck(floor(weave*254.));
     float fibre=sin(661.*weave.x)*sin(581.*weave.y);
     float dust=smoothstep(.35,1.1,turbulence(weave*7.)+.39*turbulence(weave*21.));
     vec3 blue=mix(vec3(.067,.253,.57),vec3(.397,.735,1.),fold*.42);
     blue*=.917+.14*grain+.047*fibre;
     float hem=1.-smoothstep(.021,.029,seam);
     float stitch=step(.24,fract((weave.x+weave.y)*40.));
     blue=mix(blue,vec3(.14,.37,.605),hem*.83);
     blue+=vec3(.61,.76,.89)*exp(-224.*abs(seam-.034))*stitch;
     blue*=1.-.7*dust*smoothstep(.52,.91,ignition)*(1.-smoothstep(.1,.45,weave.y));
     gl_FragColor=vec4(blue*l,1.);
    }`
  }));
  square.frustumCulled=false;
 }
 return cloth
}

// The wires and the stained glass share cubic contours on a 100 × 500
// grid centred on one of the ten panels. Each half starts at the root.
const petals={
 heel:[0,24,17,45,8,68,0,92],
 heelWing:[0,25,11,45,35,34,41,79,24,53,15,69,0,94],
 lower:[0,94,12,126,37,136,43,170,37,203,12,215,0,246],
 waist:[0,245,21,272,4,284,0,309],
 waistWing:[0,245,10,269,41,250,47,295,31,266,16,294,0,310],
 upper:[0,313,15,335,37,350,37,389,37,430,14,444,0,466]
};
// Sweep half-round platinum wires over the pressed glass.
function platinumPass(profile){
 const progress={value:0};
 let metal;
 function makeWirework(){
  const vertices=[],normals=[],stamps=[],indices=[];
  const unit=profile.H/500;
  const cross=[-1,-.74,0,.74,1];
  // Stroke by arc length. The two sides of each petal grow from the
  // same root, even where one side follows a longer cubic.
  function strand(panel,points,width,start,span,taper=0){
   const path=[],lengths=[];
   let length=0;
   for(let j=0;j+7<points.length;j+=6){
    const [x0,y0,x1,y1,x2,y2,x3,y3]=points.slice(j,j+8);
    const steps=Math.max(8,Math.ceil((Math.hypot(x1-x0,y1-y0)+Math.hypot(x2-x1,y2-y1)+Math.hypot(x3-x2,y3-y2))/4));
    for(let k=j?1:0;k<=steps;k++){
     const a=k/steps,b=1-a,c=b*b*b,d=3*b*b*a,e=3*b*a*a,f=a*a*a;
     const p=profile.surface(panel,c*x0+d*x1+e*x2+f*x3,c*y0+d*y1+e*y2+f*y3,.0045);
     if(path.length)length+=p.distanceTo(path[path.length-1]);
     path.push(p);lengths.push(length)
    }
   }
   for(let i=0;i<path.length;i++){
    const p=path[i],u=lengths[i]/length;
    const axis=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize();
    const side=axis.clone().cross(v(p.x,0,p.z)).normalize();
    const up=side.clone().cross(axis);
    // Keep fine strokes legible at phone scale, with a shallower
    // relief than their width to stay close to the glass.
    const radius=unit*width*.7*(1-taper+taper*Math.sin(pi*u));
    const time=start+span*u;
    for(const [j,x] of cross.entries()){
     const z=Math.sqrt(1-x*x);
     const n=side.clone().multiplyScalar(x).addScaledVector(up,z);
     const q=p.clone().addScaledVector(side,x*radius).addScaledVector(up,.56*z*radius);
     const k=vertices.length/3;
     vertices.push(q.x,q.y,q.z);
     normals.push(n.x,n.y,n.z);
     stamps.push(time,x);
     if(i&&j){
      const a=k-cross.length-1;
      indices.push(a,a+1,k,a,k,k-1)
     }
    }
   }
  }
  for(let panel=0;panel<10;panel++){
   const offset=.012*Math.min(panel,10-panel);
   const draw=(pts,w,start,span,taper)=>strand(panel,pts,w,offset+start,span,taper);
   function mirror(pts,...spec){
    draw(pts,...spec);draw(pts.map((n,i)=>i%2?n:-n),...spec)
   }
   // The bottom edge and a stylised three-leaf spray on the clear heel.
   draw([-50,19,-16,19,16,19,50,19],3.7,.0,.077);
   mirror(petals.heel,4.7,.054,.112,.89);
   mirror(petals.heelWing,3.65,.066,.136,.77);
   mirror([0,24,25,33,45,31,50,53],2.65,.04,.113,.39);
   // A narrow ogee around the lower cut, with opposing scrolls in the
   // four pockets of space between the stone and the edge of the panel.
   mirror(petals.lower,4.2,.174,.26,.27);
   for(const sign of [-1,1]){
    const scroll=[43,170,46,213,15,206,19,229,22,247,49,239,41,223,38,217,30,219,31,226];
    const branch=[21,234,30,248,45,241,50,248];
    const reverse=pts=>pts.map((n,i)=>i%2?170+sign*(n-170):n);
    mirror(reverse(scroll),3.24,.298,.157,.42);
    mirror(reverse(branch),2.42,.412,.068,.47)
   }
   // A fan crosses the shoulder between the two rows of stones.
   mirror(petals.waist,4.72,.427,.126,.78);
   mirror(petals.waistWing,4.2,.45,.137,.58);
   mirror([0,310,21,309,39,296,50,317],2.8,.546,.082,.64);
   // Keep the entire front window clear of the emblem, including the
   // travelling highlight on its left edge.
   if(panel){
    mirror(petals.upper,4.6,.562,.23,.49);
    for(const sign of [-1,1]){
     const arc=[1,314,26,302,48,320,43,339,37,357,16,337,29,330,32,328,36,330,35,334];
     mirror(arc.map((n,i)=>i%2?389.5+sign*(n-389.5):n),3.5,sign===1?.59:.767,.113,.51)
    }
   }
   mirror([0,476,21,458,41,475,50,458],3.05,.78,.08,.54);
   draw([-50,481,-16,481,16,481,50,481],3.65,.838,.055);
  }
  const geo=new T.BufferGeometry();
  for(const [name,values,n] of [['position',vertices,3],['normal',normals,3],['trace',stamps,2]]){
   geo.setAttribute(name,new T.BufferAttribute(new Float32Array(values),n))
  }
  geo.setIndex(indices);
  const metal=new T.ShaderMaterial({
   uniforms:{progress},
   vertexShader:`
    attribute vec2 trace;
    varying vec2 stroke;
    varying vec3 plane,eye;
    void main(){
     vec4 p=modelViewMatrix*vec4(position,1.);
     plane=normalMatrix*normal;eye=p.xyz;stroke=trace;
     gl_Position=projectionMatrix*p;
    }`,
   fragmentShader:`
    uniform float progress;
    varying vec2 stroke;
    varying vec3 plane,eye;
    void main(){
     float distanceAlong=progress-stroke.x;
     if(distanceAlong<0.)discard;
     vec3 n=normalize(plane);
     vec3 r=reflect(normalize(eye),n);
     float window=.5+.5*cos(r.x*5.2-2.6*r.y+eye.y*.88);
     float soft=.5+.5*dot(n,normalize(vec3(-.72,.67,.24)));
     vec3 metal=mix(vec3(.35,.362,.432),vec3(.959,.937,.89),.47*window+.59*soft);
     metal+=vec3(.34,.394,.49)*pow(window,6.);
     metal=mix(metal,vec3(.098,.115,.161),smoothstep(.75,1.,abs(stroke.y))*.75);
     metal+=vec3(.48,.49,.528)*exp(-25.*stroke.y*stroke.y);
     float head=exp(-116.*distanceAlong)*(1.-smoothstep(.944,1.,progress));
     float pass=exp(-16.*abs(eye.x+1.4-12.*(progress-.766)));
     metal+=vec3(.78,.89,1.)*(head+.52*pass);
     gl_FragColor=vec4(metal,1.);
    }`
  });
  return mesh(main,geo,metal)
 }
 return at=>{
  const t=clamp(at-17);
  if(t>0&&!metal)metal=makeWirework();
  if(metal)metal.visible=t>0;
  progress.value=t
 }
}

// The sapphire sits inside the pressed wall, under the raised platinum.
// Pack the three types of opening into one small linear coverage texture.
// Its coordinates are fixed to the glass, including during a turn.
function sapphirePass(profile){
 function windows(){
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=1280;
  const c=canvas.getContext('2d');
  c.scale(canvas.width/100,canvas.height/500);
  c.translate(50,0);
  c.fillStyle='#000';c.fillRect(-50,0,100,500);
  function paint(points,color){
   c.fillStyle=color;
   c.beginPath();
   c.moveTo(points[0],points[1]);
   for(let i=2;i<points.length;i+=6)c.bezierCurveTo(...points.slice(i,i+6));
   for(let i=points.length-2;i>0;i-=6){
    c.bezierCurveTo(-points[i-2],points[i-1],-points[i-4],points[i-3],-points[i-6],points[i-5])
   }
   c.closePath();c.fill()
  }
  for(const path of [petals.heelWing,petals.waistWing])paint(path,'#f00');
  for(const path of [petals.heel,petals.waist])paint(path,'#0f0');
  for(const path of [petals.lower,petals.upper])paint(path,'#00f');
  const texture=new T.CanvasTexture(canvas);
  texture.flipY=false;
  texture.anisotropy=4;
  return texture
 }
 const crystalTime={value:0},openings={value:null};
 Object.assign(mat.uniforms,{crystalTime,openings});
 mat.fragmentShader='uniform sampler2D openings;\nuniform float crystalTime;\n'+mat.fragmentShader;
 mat.addEventListener('dispose',()=>openings.value?.dispose());
 // This pass runs after the ruby cut. Keep the centre of each stone,
 // the scrollwork and the entire silver emblem in the glass underneath.
 const inlay=`
  if(crystalTime>0.){
   vec3 mask=texture2D(openings,vec2(.5+abs(x),U.y)).rgb;
   float h=500.*U.y;
   float shoulder=step(200.,h);
   float bezel=step(.5,mask.b);
   float side=step(.5,mask.r);
   float diamond=(abs(x)+abs(y)*mix(.49,.40,upper))/mix(.366,.281,upper);
   // The ruby girdle ends at .977 + .046 + its pixel footprint.
   // Leave the entire polished edge intact, even on a narrow phone.
   float aa=clamp(.65*fwidth(diamond),.006,.095);
   float edge=1.-smoothstep(1.023+aa,1.023+2.*aa,diamond);
   float show=mask.r+mask.g+mask.b*(1.-edge)*room;
   if(show>.002){
    // Rose cuts on the broad leaves, a long central fold on each
    // spear and a matching narrow bevel where the glass meets a ruby.
    float u=abs(x)*100.;
    float root=mix(24.,245.,shoulder);
    float v=(h-root)/mix(70.,65.,shoulder);
    float width=mix(41.,47.,shoulder);
    vec2 leaf=vec2(x*10.,(v-.48)*2.);
    vec2 wing=vec2(u/width-.43,v-.48);
    wing=vec2(wing.x+.54*wing.y,wing.y-.54*wing.x)*1.95;
    vec2 halo=vec2((diamond-1.)*3.-.44,y*1.42);
    vec2 p=mix(mix(leaf,wing,side),halo,bezel);
    float sectors=8.+2.*side;
    float theta=atan(p.y,p.x+.00001)*sectors/6.2831853;
    float rayIndex=floor(theta);
    float axis=abs(p.x)+.62*abs(p.y);
    float crown=step(axis,.63);
    float slope=sign(x)*(.33+1.79*rayIndex+2.34*crown);
    float light=.5+.5*cos(slope+4.4*r.x+2.9*r.y+.64*side);
    float refraction=.5+.5*cos(3.9*p.x-3.1*p.y+2.6*r.x+rayIndex*.85);
    float table=.12+.48*light+.21*refraction+.14*crown;
    vec3 blue=mix(vec3(.008,.028,.226),vec3(.014,.227,.87),smoothstep(.04,.62,table));
    blue=mix(blue,vec3(.25,.666,1.18),smoothstep(.54,.99,table));
    float seam=exp(-19.*abs(axis-.63))+.69*exp(-19.*abs(fract(theta+.5)-.5));
    blue+=vec3(.46,.79,1.)*(.25*seam+.39*pow(light,14.)*refraction);
    blue=mix(blue,col*vec3(.37,.64,1.07),.125);
    // Seeds travel up the two sides of the cup. A staggered triangular
    // lattice gives the growth front small branching, angular steps.
    float ring=abs(floor(panel+.5));
    float delay=.024*ring;
    vec2 q=vec2(x*8.,h*.078);
    q.x+=q.y*.5;
    vec2 cell=floor(q);
    float halfCell=step(1.,fract(q.x)+fract(q.y));
    float grain=fract(dot(cell,vec2(.341,.713))+.379*halfCell+.237*ring);
    float path=mix(v,.77*u/width+.23*v,side);
    float start=mix(.055,.399,shoulder)+.052*side;
    float leafTime=start+.156*path;
    float girdleTime=.192+(h-94.)*.00168;
    float arrival=mix(leafTime,girdleTime,bezel)+delay+.047*(grain-.5);
    float age=crystalTime-arrival;
    float grown=smoothstep(-.012,.012,age);
    float tip=exp(-66.*abs(age));
    float ice=exp(-19.*abs(age));
    float finishRay=exp(-13.*abs(n.x-.31*n.y-9.*(crystalTime-.856)));
    float shine=finishRay*(1.-smoothstep(.94,1.,crystalTime));
    vec3 front=vec3(.14,.32,1.)*ice+vec3(.73,.84,1.)*tip;
    blue+=vec3(.51,.79,.99)*shine*(.39+.72*light);
    col=mix(col,blue,show*grown)+front*show*(1.-smoothstep(.955,1.,crystalTime));
   }
  }`;
 let spires;
 return {inlay,update(at){
  const t=clamp(at-18);
  if(t>0&&!openings.value)openings.value=windows();
  if(t>0&&t<1&&!spires)spires=sapphireGrowth(profile,crystalTime);
  if(spires)spires.visible=t>0&&t<1;
  crystalTime.value=t
 }}
}

// Grow tapered, six-sided crystals along the glass before they settle
// into the windows. The cut and its moving point of light share one tip.
function sapphireGrowth(profile,crystalTime){
 const root=group(main);
 const cuts=[],lights=[];
 for(let panel=0;panel<10;panel++){
  const delay=.024*Math.min(panel,10-panel);
  function blade(x0,y0,x1,y1,radius,start,span){
   const origin=profile.surface(panel,x0,y0,.003);
   const length=profile.surface(panel,x1,y1,.004).sub(origin);
   const lateral=length.clone().cross(v(origin.x,0,origin.z)).normalize();
   const outward=lateral.clone().cross(length).normalize();
   const lift=outward.clone().multiplyScalar(2.15*radius);
   const base=[...origin.toArray(),...length.toArray(),...lift.toArray(),start+delay,span];
   const vertex=(t,offset)=>cuts.push(...base,t,...offset.toArray());
   const zero=v(0,0,0);
   const ring=Array.from({length:6},(_,i)=>{
    const a=pi*(i+.22)/3;
    return lateral.clone().multiplyScalar(radius*Math.cos(a)).addScaledVector(outward,radius*Math.sin(a))
   });
   for(let j=0;j<6;j++){
    const a=ring[j],b=ring[(j+1)%6];
    vertex(0,zero);vertex(.64,a);vertex(.64,b);
    vertex(.64,b);vertex(.64,a);vertex(1,zero)
   }
   for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])lights.push(...base,x,y)
  }
  for(const high of [false,true]){
   const y=high?245:24,start=high?.399:.055;
   blade(0,y,0,y+61,.053,start-.028,.156);
   for(const s of [-1,1]){
    blade(5*s,y+10,(high?43:37)*s,y+48,.058,start+.02,.156);
    if(high&&!panel)continue;
    const mid=high?389:170,side=s*(high?32:39);
    const time=.192+(mid-94)*.00168;
    blade(7*s,mid-57,side,mid,.037,time-.125,.116);
    blade(side,mid,6*s,mid+59,.033,time-.014,.111)
   }
  }
 }
 function buffer(values,extra){
  const attributes=[['position',3],['axis',3],['lift',3],['timing',2],...extra];
  const stride=attributes.reduce((n,[,size])=>n+size,0);
  const geo=new T.BufferGeometry();
  let offset=0;
  for(const [id,n] of attributes){
   const data=new Float32Array(values.length/stride*n);
   for(let i=offset,k=0;i<values.length;i+=stride){
    for(let j=0;j<n;j++)data[k++]=values[i+j]
   }
   geo.setAttribute(id,new T.BufferAttribute(data,n));
   offset+=n
  }
  return geo
 }
 const unfold=`
  uniform float crystalTime;
  attribute vec2 timing;
  attribute vec3 axis,lift;
  varying float intensity;
  void main(){
   float t=(crystalTime-timing.x)/timing.y;
   float grow=smoothstep(.0,.97,t);
   float sink=smoothstep(.84,1.42,t);
   float size=smoothstep(.0,.61,t)*(1.-sink);
   vec3 tip=grow*axis+size*lift;
   intensity=size*(.35+.65*smoothstep(.28,.92,t));
  `;
 const stone=mesh(root,buffer(cuts,[['along',1],['offset',3]]),new T.ShaderMaterial({
  uniforms:{crystalTime},side:T.DoubleSide,
  vertexShader:`
   attribute float along;
   attribute vec3 offset;
   varying vec3 eye;
   varying float height;
   ${unfold}
    vec3 point=position+along*tip+offset*size;
    eye=(modelViewMatrix*vec4(point,1.)).xyz;
    height=along;
    gl_Position=projectionMatrix*vec4(eye,1.);
   }`,
  fragmentShader:`
   varying vec3 eye;
   varying float height,intensity;
   void main(){
    vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
    float light=dot(n,normalize(vec3(-.72,.42,.55)));
    float spec=pow(max(.0,light),8.);
    vec3 blue=mix(vec3(.016,.037,.32),vec3(.04,.35,1.08),.52+.48*light);
    blue+=vec3(.59,.74,1.)*(spec+.67*pow(height,4.)+intensity*.1);
    gl_FragColor=vec4(blue,1.);
   }`
 }));
 const sparkle=mesh(root,buffer(lights,[['corner',2]]),new T.ShaderMaterial({
  uniforms:{crystalTime},transparent:true,depthWrite:false,blending:T.AdditiveBlending??2,
  vertexShader:`
   attribute vec2 corner;
   varying vec2 uvTip;
   ${unfold}
    vec4 pos=modelViewMatrix*vec4(position+tip,1.);
    pos.xy+=corner*.215*size;
    pos.z+=.012;
    uvTip=corner;
    gl_Position=projectionMatrix*pos;
   }`,
  fragmentShader:`
   varying float intensity;
   varying vec2 uvTip;
   void main(){
    vec2 d=abs(uvTip);
    float r=length(d);
    float star=exp(-38.*min(d.x,d.y)-4.*r);
    vec3 glow=vec3(.085,.218,.89)*exp(-5.*r)+vec3(.72,.83,1.)*(star+exp(-16.*r))*.82;
    gl_FragColor=vec4(glow*intensity,1.);
   }`
 }));
 stone.frustumCulled=sparkle.frustumCulled=false;
 sparkle.renderOrder=5;
 return root
}

// Final fittings for the stained-glass highball. A shared reversible
// clock also drives the light in the existing glass and the flexing tube.
function crownPass(profile){
 const clock={value:0};
 const light=`
  uniform float coronation;
  float crownSweep(float height){
   float d=height-(coronation-.772)*6.15;
   return exp(-125.*d*d)*smoothstep(.72,.79,coronation)*(1.-smoothstep(.94,1.,coronation));
  }
 `;
 function coat(m,pass){
  m.uniforms.coronation=clock;
  m.fragmentShader=light+m.fragmentShader.replace('col*=ao;',()=>`
   if(coronation>0.){
    ${pass}
   }
   col*=ao;`);
  m.needsUpdate=true
 }
 coat(mat,`
  float charge=exp(-106.*pow(abs(U.y-3.54*(coronation-.032)),2.));
  float bluePane=smoothstep(.15,.55,col.b-col.r);
  col+=vec3(.16,.47,1.)*charge*(.072+.96*bluePane);
  col+=vec3(.29,.38,.54)*crownSweep(U.y*.79+.027*n.x)*(.41+.45*bluePane+.19*n.y);
 `);
 for(const m of ringMats)coat(m,`
  float pulse=exp(-1070.*(coronation-.31)*(coronation-.31));
  col+=vec3(.31,.53,.98)*pulse*(.31+.35*white);
  col+=vec3(.235,.31,.48)*crownSweep(.819+.033*n.x);
 `);
 base.plate.traverse(o=>{
  if(o.material)coat(o.material,'col+=vec3(.26,.39,.61)*crownSweep(-.038+.038*n.x);')
 });
 // The collars and inlaid rubies follow the arc-length UVs of the
 // original bellows, even when the mouthpiece is dragged vertically.
 coat(straw.shell.material,`
  float s=U.y;
  float fold=.5-.5*cos(50.26548*(s-.299)/.565);
  float elbowMask=smoothstep(.294,.321,s)*(1.-smoothstep(.848,.874,s));
  float key=.5+.5*cos(r.x*6.8+1.9*r.y-.22);
  vec3 platinum=mix(vec3(.179,.194,.269),vec3(.98,.968,.948),.18+.82*key);
  platinum+=vec3(.62,.69,.78)*(.66*glint+.55*white+.41*spec+.25*edge);
  platinum*=mix(1.,.52+.64*fold,elbowMask);
  platinum+=vec3(.38,.41,.51)*pow(fold,7.)*elbowMask;
  float slot=min(abs(s-.194)-.039,abs(s-.965)-.042);
  float insert=1.-smoothstep(-.003,.004,slot);
  float facets=.5+.5*cos(floor(U.x*12.)*2.35+3.1*r.x+12.*s);
  vec3 ruby=mix(vec3(.27,.002,.023),vec3(1.,.052,.141),facets);
  ruby+=vec3(.81,.32,.4)*(.51*glint+.68*pow(facets,10.));
  vec3 pipeFinish=mix(platinum,ruby,max(insert,elbowMask*(1.-smoothstep(.026,.27,fold))*.73));
  pipeFinish+=vec3(.54,.55,.57)*exp(-202.*abs(slot-.008));
  float travel=1.77*(coronation-.27)-.23*s;
  col=mix(col,pipeFinish,smoothstep(.04,.18,travel));
  col+=vec3(.53,.73,1.)*(exp(-500.*(travel-.112)*(travel-.112))+.46*crownSweep(.89+.102*s));
 `);
 let flower,step;
 return t=>{
  clock.value=t;
  if(t>0&&!flower){
   flower=group(main,0,profile.H);
   crownFlower(flower,clock,light);
   step=crownStep(clock,light)
  }
  if(!flower)return;
  flower.visible=t>.20;
  // Stack the original ruby setting on the new step. Both share the
  // original contact plane and the glass moves with its support.
  const lift=ramp(t,.07,.29);
  step.visible=lift>0;
  step.scale.set(.84+.16*lift,lift,.84+.16*lift);
  step.position.y=-.087+.128*lift;
  base.plate.position.y=.109*lift;
  main.position.y+=base.plate.position.y;
  // Raise the straw in its socket just enough to expose the lowest fold.
  pipe.position.y+=.141*ramp(t,.26,.56)
 }
}

// Each row supplies the same number of samples around a closed contour
// or along a strip. Keep the ten petals and their settings in one draw.
function crownSurface(){
 const pos=[],offset=[],indices=[];
 function patch(rows,cols,point){
  const first=pos.length/3;
  for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
   const [x,y,z,dx,dy,dz,part]=point(i/rows,j/cols,i,j);
   pos.push(x,y,z);offset.push(dx,dy,dz,part);
   if(i&&j){
    const k=first+i*(cols+1)+j;
    indices.push(k-cols-2,k-1,k,k-cols-2,k,k-cols-1)
   }
  }
 }
 function geometry(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(pos),3));
  g.setAttribute('detail',new T.BufferAttribute(new Float32Array(offset),4));
  g.setIndex(indices);return g
 }
 return {patch,geometry}
}

function crownFlower(parent,clock,light){
 const petals=crownSurface(),glows=crownSurface();
 for(let i=0;i<10;i++){
  // The pointed ruby grows from the edge of the lid. Both rails
  // follow the curved outline right up to the sapphire bezel.
  petals.patch(36,12,(t,u)=>[2*u-1,t,i,0,0,0,0]);
  for(const s of [-1,1]){
   petals.patch(36,8,(t,u)=>[s,t,i,.016*Math.cos(u*tau),0,.017*Math.sin(u*tau)+.005,1]);
  }
  // Pointed oval with two platinum steps, a girdle and a small table.
  const rings=[[1.14,.005],[1.14,.026],[1.04,.041],[.91,.039],[.87,.048],[.53,.078],[0,.09]];
  petals.patch(rings.length-1,12,(t,u,j)=>{
   const [size,depth]=rings[j],a=u*tau;
   return [0,.807,i,.073*size*Math.sin(a)*(.79+.21*Math.abs(Math.sin(a))),.103*size*Math.cos(a),depth,j<4?2:3]
  });
  glows.patch(1,1,(t,u)=>[0,.807,i,(2*u-1)*.34,(2*t-1)*.34,.101,4]);
 }
 // A fine circlet ties the ten hinges together at the lid seam. The
 // second annulus is the telescoping ferrule at the base of the straw.
 for(const [radius,height,depth] of [[.992,.159,.019],[.997,.134,.009]]){
  petals.patch(10,140,(t,u)=>[u*tau,height,-1,radius+depth*Math.sin(t*tau),depth*Math.cos(t*tau),0,1])
 }
 const collar=[[.128,.0],[.182,.0],[.192,.02],[.181,.044],[.155,.054],[.151,.12],[.166,.136],[.164,.151],[.122,.155]];
 petals.patch(collar.length-1,80,(t,u,j)=>[u*tau,.303,-2,collar[j][0],collar[j][1],0,1]);
 const vertexShader=`
  attribute vec4 detail;
  uniform float coronation;
  varying vec3 eye,cut;
  varying float kind,age;
  varying vec2 uvTip;
  void main(){
   float panel=position.z;
   age=coronation-.012*min(panel,10.-panel);
   float t=position.y,x=position.x;
   float a=.106+panel*.62831853;
   float rise=smoothstep(.224,.468,age);
   float recover=smoothstep(.463,.642,age);
   float set=smoothstep(.596,.746,age);
   float flash=smoothstep(.639,.726,age)*(1.-smoothstep(.727,.817,age));
   // Pivot at the gasket. Open past vertical, then seat the petals
   // with a short damped return while the platinum rails rise.
   float tilt=-1.263+2.356*rise-1.071*recover+.061*smoothstep(.637,.706,age);
   float c=cos(tilt),s=sin(tilt);
   float taper=clamp((t-.155)/.845,0.,1.);
   float halfAngle=.314159*(1.-taper)*(.998-.31*sin(3.14159*taper));
   float roll=.029*sin(3.14159*t)*(.44+.56*(1.-abs(x)));
   float z=roll,side=0.,h=.425*t;
   kind=detail.w;
   if(kind==1.){
    float rail=smoothstep(.0,.08,(age-.356)*3.54-t);
    side=detail.x*rail;
    z+=detail.z*rail;
   }else if(kind>1.){
    float mount=smoothstep(.522,.668,age);
    float scale=kind<2.5?mount:set;
    side=detail.x*scale;
    h+=detail.y*scale;
    z+=detail.z*scale;
   }
   float angle=a+x*halfAngle;
   float radius=.963+h*s+z*c;
   float y=.146+h*c-z*s;
   if(panel<0.){
    angle=x;
    float amount=panel< -1.5?smoothstep(.26,.56,coronation):smoothstep(.22,.37,coronation);
    radius=detail.x*(.91+.09*amount);
    y=t+detail.y*amount;
    side=0.;
   }
   vec3 pos=vec3(radius*sin(angle)+side*cos(angle),y,radius*cos(angle)-side*sin(angle));
   vec4 p=modelViewMatrix*vec4(pos,1.);
   cut=vec3(x,t,panel);
   if(kind==4.){
    // Use the apex on the axis as the centre of a camera-facing glint.
    pos.xz-=side*vec2(cos(angle),-sin(angle));
    pos-=detail.y*set*vec3(s*sin(angle),c,s*cos(angle));
    p=modelViewMatrix*vec4(pos,1.);
    p.xy+=detail.xy*flash;
    p.z+=.029;
   }
   uvTip=detail.xy;
   eye=p.xyz;
   gl_Position=projectionMatrix*p;
  }`;
 const stone=mesh(parent,petals.geometry(),new T.ShaderMaterial({
  uniforms:{coronation:clock},vertexShader,side:T.DoubleSide,
  fragmentShader:light+`
   varying vec3 eye,cut;
   varying float kind,age;
   varying vec2 uvTip;
   void main(){
    vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
    vec3 r=reflect(normalize(eye),n);
    float t=cut.y,x=cut.x;
    float key=.5+.5*cos(5.8*r.x-2.6*r.y+1.2*eye.y);
    float sky=.5+.5*dot(n,normalize(vec3(-.72,.59,.22)));
    vec3 metal=mix(vec3(.14,.155,.235),vec3(.971,.969,1.015),.64*key+.56*sky);
    metal+=vec3(.48,.54,.68)*pow(key,5.);
    vec3 col=metal;
    if(kind<.5){
     float d=abs(x);
     float facet=step(.73,abs(t-.405)*1.99+d);
     float fold=step(d,abs(t-.403)*1.46);
     float plane=sign(x)*(.47+1.53*facet+2.1*fold)+1.55*step(.405,t);
     float fire=.5+.5*cos(2.42*plane+4.92*r.x+2.71*r.y+1.39*cut.z);
     float light=.06+.68*fire+.22*fold+.16*t;
     col=mix(vec3(.205,.001,.031),vec3(.955,.012,.123),smoothstep(.05,.69,light));
     col=mix(col,vec3(1.13,.45,.52),smoothstep(.58,1.,light));
     float chine=exp(-44.*abs(d-abs(t-.403)*1.46))+.55*exp(-48.*d);
     col+=vec3(.89,.51,.56)*(.31*chine+.26*pow(fire,13.));
     col*=.67+.33*smoothstep(.0,.2,t);
    }else if(kind>2.5){
     float l=.5+.5*cos(4.5*r.x+2.82*r.y+cut.z*.99);
     col=mix(vec3(.013,.035,.28),vec3(.029,.307,1.),.15+.81*l);
     col+=vec3(.56,.82,1.)*(.57*pow(l,6.)+.24*abs(n.y));
     float form=smoothstep(.601,.74,age);
     col=mix(vec3(.55,.78,1.3),col,form);
     col+=vec3(.22,.41,.9)*exp(-78.*abs(age-.695));
    }
    col+=vec3(.33,.51,1.)*exp(-46.*abs(age-.346))*(1.-step(.5,kind));
    col+=vec3(.26,.34,.49)*crownSweep(.811+.081*t+.022*n.x);
    gl_FragColor=vec4(col,1.);
   }`
 }));
 const sparkle=mesh(parent,glows.geometry(),new T.ShaderMaterial({
  vertexShader,uniforms:{coronation:clock},transparent:true,side:T.DoubleSide,forceSinglePass:true,
  depthWrite:false,blending:T.AdditiveBlending??2,
  fragmentShader:`
   varying float age;
   varying vec2 uvTip;
   void main(){
    vec2 p=abs(uvTip)/.34;
    float d=length(p);
    float star=exp(-44.*min(p.x,p.y)-3.4*d);
    vec3 col=vec3(.11,.34,1.)*exp(-5.*d)+vec3(.81,.94,1.)*(star+exp(-14.*d));
    gl_FragColor=vec4(col,1.);
   }`
 }));
 stone.frustumCulled=sparkle.frustumCulled=false;
 sparkle.renderOrder=6
}

// A wider decagonal foot slips out from under the existing ruby bezel.
function crownStep(clock,light){
 const step=crownSurface();
 const rim=[[1.01,.021],[1.132,.021],[1.163,.009],[1.174,-.008],[1.186,-.017],
            [1.19,-.031],[1.19,-.092],[1.183,-.108],[1.172,-.115],[1.153,-.128],[1.056,-.128]];
 step.patch(rim.length-1,120,(t,u,i)=>{
  const a=.106+tau*u,r=rim[i][0]*Math.cos(pi/10)/Math.cos((u*10-Math.round(u*10))*pi/5);
  return [r*Math.sin(a),rim[i][1],r*Math.cos(a),u*10,t,0,0]
 });
 const band=mesh(table,step.geometry(),new T.ShaderMaterial({
  uniforms:{coronation:clock},side:T.DoubleSide,
  vertexShader:`
   attribute vec4 detail;
   varying vec3 eye;
   varying float panel,y;
   void main(){
    panel=detail.x;y=position.y;
    vec4 p=modelViewMatrix*vec4(position,1.);
    eye=p.xyz;
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:light+`
   varying vec3 eye;
   varying float panel,y;
   void main(){
    vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
    vec3 r=reflect(normalize(eye),n);
    float x=fract(panel+.5)-.5;
    float t=(y+.062)/.047;
    float u=fract(x*3.+.5)-.5;
    float facet=step(1.,abs(t)+2.*abs(u));
    float face=sign(u)*sign(t)*(1.-2.*facet);
    float shine=.5+.5*cos(3.43*r.x+1.6*face+.83*floor(panel*3.+.5)+2.17*facet);
    vec3 jewel=mix(vec3(.019,.065,.388),vec3(.061,.443,1.15),shine);
    jewel+=vec3(.29,.52,.71)*(.87*pow(shine,8.)+.7*exp(-21.*abs(abs(t)+2.*abs(u)-1.)));
    float light=.5+.5*cos(5.76*r.x+2.6*r.y);
    vec3 metal=mix(vec3(.18,.19,.28),vec3(1.,.98,.93),.16+.76*light)+.42*exp(-38.*(.5-abs(x)));
    vec3 col=mix(jewel,metal,smoothstep(.87,.99,abs(t)));
    if(y>.013||y<-.12)col=mix(vec3(.041,.045,.105),vec3(.17,.18,.27),light);
    col+=vec3(.42,.52,.78)*(crownSweep(-.078+.033*r.x)+exp(-24.*abs(coronation-.218+.054*r.x)));
    gl_FragColor=vec4(col,1.);
   }`
 }));
 return band
}

// Level 11 retains the level 10 blank. Later studies have their own cuts.
function glassPass(){
 const wallAt={value:10},stemAt={value:10};
 function decorate(material,progress,pass){
  const at='col*=ao;';
  if(!material.fragmentShader.includes(at))throw Error('Missing glass shading pass');
  material.uniforms.glassStep=progress;
  material.fragmentShader=`uniform float glassStep;
   float atLevel(float level){return smoothstep(level-.97,level-.035,glassStep);}
   float glintLine(float gap,float width){
    float px=clamp(fwidth(gap)*.58,.0005,.027);
    return (1.-smoothstep(max(.0,width-px),width+px,abs(gap)))*min(1.,width/px);
   }
   const vec3 cobaltBlue=vec3(.063,.369,.8),inkBlue=vec3(.023,.107,.253);
   const vec3 silverBlue=vec3(.838,.929,1.),paleBlue=vec3(.533,.788,1.);
  `+material.fragmentShader.replace(at,()=>'{\n'+pass+'\n}\n'+at);
  material.needsUpdate=true
 }

 // The shorter highball keeps both diameters and the rounded shoulders
 // of the ten pressed panels. All bevel heights are measured as fractions.
 const highball={
  H:2.76,base:.677,top:.95,rounding:.043,
  wall(f){
   const t=f+(1-f)*highball.rounding/highball.H;
   return highball.base+.185*t+.023*ramp(t,.017,.114)+.065*ramp(t,.49,.604)
  },
  pressed(a,t){
   const phase=(a-.106)*10/tau;
   const x=2*(phase-Math.round(phase));
   const crest=.493+.084*Math.sqrt(1-x*x);
   const pane=ramp(t,.064,.121)*(1-ramp(t,crest-.044,crest+.034));
   const flat=1-Math.cos(pi/10)/Math.cos(x*pi/10);
   return 1-(.92*flat+.013*(1-ramp(Math.abs(x),.70,.96)))*pane
  },
  surface(panel,x,y,lift){
   const angle=.106+tau*(panel+x/100)/10;
   const h=highball.H/500*y;
   const radius=highball.wall((h-highball.rounding)/(highball.H-highball.rounding))*highball.pressed(angle,y/500);
   return v(Math.sin(angle)*(radius+lift),h,Math.cos(angle)*(radius+lift))
  }
 };
 const tall={value:0};
 wall.reshape(outline(highball));
 sculpt(wall,(p,u,t)=>{
  const width=highball.pressed(tau*(u-.5),t);
  p.x*=width;p.z*=width
 });
 const highCut=sample(wall);
 const tube=straw.shell,original=sample(tube);
 straw.bend(1,false,false);
 const blown=sample(tube);
 // On the highball the white mark belongs on the smooth upper section.
 mat.uniforms.highball=tall;
 mat.fragmentShader='uniform float highball;\n'+mat.fragmentShader
  .replace('vec4 mark=texture2D(emblem,logoUv);',`
   if(highball>0.){
    vec2 highMark=.5+vec2((xy.x-.106)*.91,(U.y-.776)*${highball.H.toFixed(3)});
    logoUv=mix(logoUv,highMark,highball);
   }
   vec4 mark=texture2D(emblem,logoUv);`);
 const amethyst=amethystPass(highball);
 let sapphire;
 decorate(mat,wallAt,`
 float graphite=0.,glossRay=0.;
 if(glassStep>14. && highball>0.){
  // A soft diagonal reflection carries the tint over the glass. Both
  // the enamel and the wall sit under the original white mark and stones.
  float phase=clamp(glassStep-14.,0.,1.);
  float sweep=phase*2.-1.-.49*sin(xy.x-.106)+.39*(U.y-.5);
  graphite=mix(smoothstep(.02,.98,phase),smoothstep(-.29,.29,sweep),.73);
  glossRay=exp(-71.*sweep*sweep);
 }
 if(gl_FrontFacing && highball>0.){
  float t=U.y;
  float cell=2.*abs(fract((xy.x-.106)*10./6.2831853+.5)-.5);
  float crown=.493+.084*sqrt(max(.0,1.-cell*cell));
  float facet=smoothstep(.064,.121,t)*(1.-smoothstep(crown-.044,crown+.034,t));
  float fresnel=pow(1.-facing,2.);
  vec2 q=gl_FragCoord.xy/screen;
  vec3 ray=refract(-e,n,1./1.48);
  vec2 uv=clamp(q+ray.xy*.37+.056*r.xy,.0,1.);
  vec3 studio=pow(texture2D(backdrop,uv).rgb,vec3(.45455));
  vec3 pane=studio*vec3(.71,.70,.81)+vec3(.032,.119,.23);
  pane+=paleBlue*(.08+.35*fresnel);
  float lamp=pow(.5+.5*cos(r.x*12.7+r.y*3.),4.);
  float smoothWall=smoothstep(.55,.65,t);
  pane+=paleBlue*(.23*lamp+.12*exp(-50.*abs(r.x+.31)))*(1.-.79*smoothWall);
  pane*=1.-.24*exp(-14.*abs(r.x-.53))-.29*exp(-26.*abs(r.x+.90));
  pane*=1.-.40*exp(-44.*(1.-t))-.32*exp(-53.*abs(t-.074));
  pane+=silverBlue*(.37*glint+.28*white+.10*wide+.44*spec);
  pane+=silverBlue*(.49*exp(-66.*abs(r.x+.813))+.25*exp(-45.*abs(r.x-.73)));
  pane+=silverBlue*.15*exp(-34.*abs(n.x-.72+.18*(t-.75)));
  pane+=paleBlue*(.49*exp(-69.*abs(r.x-.925))+.83*pow(1.-facing,5.));
  // The pane folds the studio reflection back on itself along its bevel.
  float bevel=max(cell-.83,(t-crown+.008)*3.9);
  pane*=1.-.52*exp(-17.*abs(bevel+.084))-.31*facet*pow(cell,8.);
  pane+=silverBlue*(.68*exp(-34.*abs(bevel))+.41*facet*glintLine(cell-.965,.042));
  // Soft refraction in the clear heel, without a second ring at the bottom.
  pane+=silverBlue*.18*exp(-48.*abs(t-.034))*(.45+.55*lamp);
  pane*=1.-.38*exp(-6.*radius*radius);
  if(graphite>0.){
   // Keep the refraction, ridges and studio reflections in the same places.
   float value=dot(pane,vec3(.39,.48,.13));
   vec3 smokeGlass=mix(vec3(.019,.023,.052),vec3(.194,.201,.268),smoothstep(.115,.486,value));
   smokeGlass=mix(smokeGlass,vec3(.485,.516,.623),smoothstep(.45,.744,value));
   smokeGlass=mix(smokeGlass,vec3(1.19,1.214,1.31),smoothstep(.716,1.17,value));
   smokeGlass+=vec3(.084,.087,.113)*lamp;
   smokeGlass*=1.-.38*exp(-6.3*radius*radius);
   smokeGlass+=silverBlue*.34*exp(-78.*abs(r.x+.813));
   float heel=1.-smoothstep(.11,.18,t);
   smokeGlass=mix(smokeGlass,pane,.31*heel+.15*fresnel+.09*facet*pow(cell,8.));
   smokeGlass+=vec3(.165,.069,.29)*exp(-25.*(1.-t));
   pane=mix(pane,smokeGlass,graphite)+vec3(.133,.158,.268)*glossRay;
  }
  // Show the XP fill through the highball before setting the inlays.
  if(drink.x>0.){
   vec3 contents=infusion(pane,n,r,facing,1.,engraving);
   pane=mix(pane,contents,mix(.68,.57,graphite));
  }
  // Keep the wordmark below the illuminated part of the stamp.
  vec3 printPane=mix(pane,vec3(.935,.987,1.),engraving);
  printPane-=.44*max(.0,groove-mark.r)*centre;
  if(setting.z>0.){
   float show=smoothstep(.0,.30,setting.z)*smoothstep(.402,.424,logoUv.y);
   printPane=mix(printPane,lightBadge(pane,logoUv,r.x,setting.z),show);
  }
  pane=printPane;
  col=mix(col,pane,highball);
 }
 // Lift the wide cobalt band off the foot, exposing the glass beneath.
 if(gl_FrontFacing && glassStep>10. && glassStep<17.){
  float halfBand=mix(.0315,.16,highball);
  float band=U.y-mix(.0355,.18,highball)-halfBand;
  float sheen=pow(.5+.5*cos(9.*r.x+3.*r.y),4.);
  vec3 cobalt=mix(vec3(.008,.066,.391),vec3(.034,.32,.94),.44+.32*key+.22*sheen);
  cobalt*=1.-.37*smoothstep(-.3,.86,band/halfBand);
  cobalt+=vec3(.08,.27,.54)*sheen+silverBlue*(.45*glint+.33*white);
  if(highball>0.){
   float flute=2.*abs(fract((xy.x-.106)*10./6.2831853+.5)-.5);
   float seam=smoothstep(.067,.12,U.y);
   cobalt*=1.-highball*.55*seam*exp(-13.*abs(flute-.74));
   cobalt+=highball*(vec3(.11,.35,.47)*seam*exp(-24.*abs(flute-.85))+.28*paleBlue*edge);
   cobalt+=highball*paleBlue*(.26*seam*glintLine(flute-.965,.042)+.18*exp(-44.*abs(band+halfBand-.028)));
   cobalt+=highball*silverBlue*(.22*exp(-26.*abs(r.x+.8))+.17*exp(-31.*abs(r.x-.51)));
  }
  cobalt+=paleBlue*(.52*glintLine(band-halfBand+.0035,.0017)+.23*glintLine(band+halfBand-.0025,.001));
  if(graphite>0.){
   float light=dot(cobalt,vec3(.32,.50,.18));
   vec3 onyx=mix(vec3(.008,.009,.021),vec3(.094,.087,.159),smoothstep(.055,.399,light));
   onyx=mix(onyx,vec3(.656,.657,.79),smoothstep(.322,.787,light));
   onyx+=vec3(.117,.091,.206)*exp(-43.*abs(band+halfBand-.013));
   onyx+=vec3(.462,.443,.59)*glintLine(abs(band)-halfBand+.004,.002);
   cobalt=mix(cobalt,onyx,graphite)+vec3(.176,.159,.315)*glossRay;
  }
  // The cobalt band is translucent between the gems. The advancing
  // meniscus must remain legible as it passes behind this wide stripe.
  if(drink.x>0. && highball>0.){
   vec3 through=infusion(cobalt,n,r,facing,1.,0.);
   cobalt=mix(cobalt,through,.36*highball);
  }
  float amount=atLevel(11.)*(1.-atLevel(17.));
  col=mix(col,cobalt,glintLine(band,halfBand)*amount);
 }
 // Ten cuts follow the ten pressed panels. Skip the top of the front
 // panel to leave the existing UDTL mark in an uninterrupted window.
 if(gl_FrontFacing && glassStep>12. && glassStep<17.){
  float panel=(xy.x-.106)*10./6.2831853;
  float x=fract(panel+.5)-.5;
  float upper=step(.55,U.y);
  float y=mix((U.y-.34)*5.65,(U.y-.779)*5.27,upper);
  vec2 p=abs(vec2(x,y));
  float room=mix(1.,step(.5,abs(panel)),upper);
  // A pair of tapering V cuts surrounds each four-point brilliant.
  float outline=p.x+.49*p.y-.366;
  float chase=p.x+.49*p.y-.273;
  float spear=max(.68*p.x+.32*p.y,.95*p.x+.135*p.y)-.147;
  float star=p.x+.40*p.y+.61*sqrt(p.x*p.y)-.175;
  float outerCut=mix(abs(outline)-.021,abs(p.x+.40*p.y-.281)-.011,upper);
  float innerCut=mix(abs(chase)-.010,abs(spear)-.017,upper);
  float edgeCut=min(outerCut,innerCut);
  float heart=mix(star,spear+.073,upper);
  float gap=min(edgeCut,heart);
  float aa=clamp(.57*fwidth(gap),.002,.08);
  float grooveMask=1.-smoothstep(-aa,aa,gap);
  float bevelMask=1.-smoothstep(.0,.018+aa,gap);
  float flip=sign(x*y);
  float gleam=.5+.5*cos(r.x*8.+y*4.+flip);
  float facetLight=.5+.5*cos(r.x*5.+sign(x)*1.8+sign(y)*.83);
  vec3 ice=mix(paleBlue,vec3(1.,1.09,1.14),.35+.46*gleam+.29*flip);
  ice*=1.-.32*step(heart,edgeCut)*step(.0,x)*(.95-.32*gleam);
  float polish=1.-smoothstep(-aa,aa,mix(chase,spear,upper));
  vec3 cut=mix(col,inkBlue,(.51-.22*upper)*bevelMask);
  cut+=silverBlue*.19*polish*facetLight;
  cut=mix(cut,ice,grooveMask*(.60+.38*gleam-.08*upper));
  float reveal=1.;
  if(glassStep<13.){
   // Follow each facet around the glass. The cobalt cuts lead, then
   // the two rows overlap as the light reaches the upper glass.
   float delay=.105*(1.-exp(-.74*abs(floor(panel+.5))));
   float time=glassStep-12.-delay-.265*upper;
   vec2 travel=clamp((time-vec2(.0,.115))/vec2(.36,.31),.0,1.);
   travel=mix(travel,smoothstep(vec2(.0),vec2(1.),travel),.48);
   // Split at the lower point and trace both sides. The inset line
   // starts at the opposite point and meets the outer cut on the way.
   vec2 slopes=mix(vec2(.49),vec2(.40,.32/.68),upper);
   vec2 path=.5+.5*vec2(y,-y)*slopes/max(vec2(.0001),p.x+p.y*slopes);
   vec2 lines=smoothstep(vec2(-.064),vec2(.0),travel-path)
             *smoothstep(vec2(.0),vec2(.065),travel);
   float traced=mix(lines.x,lines.y,smoothstep(-.018,.018,outerCut-innerCut));
   float centreTime=time-.13*length(p*vec2(3.5,1.7));
   float gem=smoothstep(.285,.405,centreTime);
   reveal=mix(gem,traced,smoothstep(-.018,.018,heart-edgeCut));
   // Settle the polished interior separately so it cannot appear
   // ahead of either line. Keep all highlights local to the cuts.
   reveal=mix(smoothstep(.24,.50,time),reveal,bevelMask);
   float h=2.*travel.x-1.;
   vec2 tip=mix(.366,.281,upper)*vec2(1.-abs(h),h/slopes.x);
   vec2 delta=vec2(p.x,y)-tip;
   float spark=exp(-174.*dot(delta,delta))*smoothstep(.0,.075,travel.x)
               *(1.-smoothstep(.91,1.,travel.x));
   float shine=smoothstep(.32,.43,centreTime)*(1.-smoothstep(.43,.62,centreTime))
               *(1.-smoothstep(.83,1.,glassStep-12.));
   cut+=silverBlue*(.63*spark+.42*shine*polish);
   col+=room*paleBlue*(.49*spark+.13*shine*exp(-27.*dot(p,p)));
  }
  col=mix(col,cut,room*reveal*(1.-atLevel(17.)));
  ${amethyst.inlay}
  /* sapphire inlay */
 }`);
 // The original engraved diamonds give way to the actual facets on the
 // same grid. Retire that highlight before their profiles grow apart.
 mat.fragmentShader=mat.fragmentShader.replace('rimCut*(.54+.43*bar)',
  'rimCut*(.54+.43*bar)*(1.-smoothstep(16.,17.,glassStep))');

 const light=`
  float rimShine=.52*glint+.44*white+.13*wide+.57*spec+.58*edge;
  float window=.5+.5*cos(9.*r.x+4.*r.y);
  vec3 navy=mix(inkBlue,cobaltBlue,.13+.38*key+.46*window);
  vec3 ice=mix(paleBlue,silverBlue,.29+.35*window+.35*key);
 `;
 // The hollow bend refracts the same studio as the body. Project the
 // view across the local tube axis to keep the bore round on the elbow.
 for(const m of tubeMats.slice(0,2)){
  m.uniforms.studioSize=uniforms.screen;
  m.fragmentShader='uniform vec2 studioSize;\n'+m.fragmentShader;
  decorate(m,stemAt,`
 if(glassStep>10.){
  ${light}
  vec2 q=gl_FragCoord.xy/studioSize;
  vec3 ray=refract(-e,n,1./1.48);
  vec3 skyGlass=pow(texture2D(backdrop,clamp(q+.18*ray.xy,.0,1.)).rgb,vec3(.45455));
  vec3 clear=mix(skyGlass,vec3(.64,.86,1.),.14+.24*edge);
  #ifdef STRAW
   vec3 tangent=normalize(dFdx(P)*dFdy(U.x)-dFdy(P)*dFdx(U.x));
   float along=dot(e,tangent);
   float across=sqrt(1.-clamp(facing*facing/max(.0001,1.-along*along),.0,1.));
   float inner=glintLine(across-.742,.036);
   float wall=smoothstep(.63,.82,across);
   // A narrow reflection on either wall, with the studio still visible
   // down the centre. The lid casts a pale reflection near the socket.
   float baseLight=exp(-6.*max(U.y,.0));
   clear=mix(skyGlass,vec3(.31,.74,1.),.09+.13*wall+.3*baseLight);
   clear*=1.-.49*glintLine(across-.63,.069);
   clear+=paleBlue*(.12*wall+.71*inner+.95*smoothstep(.88,.99,across));
   clear+=silverBlue*(.56*glint+.46*white+.23*wide+.54*spec)*(.4+.6*wall);
   clear+=silverBlue*(.53*exp(-154.*pow(abs(r.x+.79),2.))+.26*exp(-231.*pow(abs(r.x-.57),2.)));
   clear+=paleBlue*((.12+.27*window)*glintLine(across-.843,.037)+.17*baseLight);
  #else
   clear=mix(clear,silverBlue,.25+.39*key)+silverBlue*(.32*rimShine+.27*sky);
  #endif
  col=mix(col,clear,atLevel(11.));
 }`);
 }
 for(const m of tubeMats.slice(2))decorate(m,stemAt,`
 if(glassStep>10. && glassStep<12.){
  vec3 bore=mix(inkBlue,paleBlue,.06+.44*key+.22*edge);
  col=mix(col,bore,atLevel(11.)*(1.-atLevel(12.)));
 }`);
 // Interpolate neighbouring poses in both directions. The weight of
 // each feature also drives its shader, including on an interrupted seek.
 amethyst.coatLid();
 const setting=silverSetting(original,blown);
 const filigree=platinumPass(highball);
 let furnace,coronate;
 let last=-1;
 return (at,pull,turnLight)=>{
  // Only install the extra shader passes when their sequence is reached.
  // Keep them for reverse playback and initialise before the first moving pose.
  if(at>=16)furnace??=rubyPass();
  if(at>=18&&!sapphire){
   sapphire=sapphirePass(highball);
   mat.fragmentShader=mat.fragmentShader.replace('/* sapphire inlay */',()=>sapphire.inlay);
   mat.needsUpdate=true
  }
  if(at>=19)coronate??=crownPass(highball);
  // The crown sits on the finished stained glass, which in turn
  // keeps the ruby setting. All three clocks can be scrubbed backwards.
  const crownTime=clamp(at-19);
  at=Math.min(19,at);
  const fittings=Math.min(17,at);
  amethyst.update(fittings);
  const lo=Math.floor(at);
  const fraction=at-lo;
  const smooth=ramp(fraction,.036,.957);
  const glassAmount=lo===10?ramp(fraction,.186,.956):1;
  // The strokes use elapsed time directly and ease each path separately.
  wallAt.value=lo===12||lo===14?at:Math.min(lo+smooth,16);
  tall.value=clamp(wallAt.value-11)-clamp(wallAt.value-16);
  stemAt.value=10+glassAmount;
  const shapeAt=Math.min(at,12);
  if(last!==shapeAt){
   restoreShape(wall,cut,highCut,tall.value);
   last=shapeAt
  }
  const rise=.056*ramp(wallAt.value,16,17);
  wall.scale.y=1+rise;
  top.position.y=lip.position.y=mix(glass.H,highball.H,tall.value)*(1+rise);
  const mouth=mix(1,highball.top/glass.top,tall.value);
  top.scale.x*=mouth;top.scale.z*=mouth;
  lip.scale.x*=mouth;lip.scale.z*=mouth;
  pipe.position.y=top.position.y+lid.high*top.scale.y;
  pipe.scale.setScalar(mouth);
  const plateWidth=1-.194*tall.value;
  base.plate.scale.set(plateWidth,1,plateWidth);
  main.position.y=.16;
  setting.update(fittings,glassAmount,pull,turnLight);
  furnace?.(at);
  filigree(at);
  sapphire?.update(at);
  coronate?.(crownTime)
 }
}

 return (level,t,angle,pixels,ratio,fill,slosh,continuation,pull,turnLight,pour)=>{
  const x=level-1+t;
  const ease=(n,a=.09,b=.796)=>ramp(x,n-1+a,n-1+b);
  const wave=(n,a,b,c)=>bump(x,n-1+a,n-1+b,n-1+c);
  const spring=(n,b)=>wave(n,b-.052,b,b+.084)-.376*wave(n,b,b+.084,b+.19);
  const left=.46*ease(2,.079,.409)+.54*ease(2,.387,firstPatch);
  const right=ease(2,secondPatch-.17,secondPatch);
  const damage=.76*(1-left)+.24*(1-right);
  const soil=.381*(1-ease(3,.09,.704))+.619*damage;
  const heal=ease(3,.064,.287),wash=ease(7,.099,.797);
  const growth=ease(8,.111,.749),rainbow=ease(9,.156,.768);
  const glassify=ease(10,.149,.799),polish=ease(11,.052,.485);
  const laser=ease(11,.438,.935),cobalt=ease(12,.075,.879),smoke=ease(13,.081,.896);
  plateStone.value=ease(14,.067,.516);lidStone.value=ease(14,.324,.79);
  const lift=.111*wave(14,.255,.519,.79)-.021*spring(14,.79);
  // Insert the straight straw before bending the corrugated neck. Once
  // it seats, the short recoil is damped by the seal.
  if(x>=5&&lastBend<5)straw.bend(1);
  crystallize(ease(15,.049,.368),ease(15,.354,.72));
  if(x>4&&x<5)straw.bend(.32+.68*ease(5,.388,.82)+.095*wave(5,.678,.825,.943));
  lastBend=x;
  flash.value=ease(15,.639,.985);
  const dry=ease(3,.106,.855);
  // glassPass takes over the wall for levels 11–20. Do not generate
  // or retain intermediate forms that this rig can never visit.
  if(!glassOnly&&lastShape!==x){
   const shape=left<1?[creased,bracedWall,left]:right<1?[bracedWall,mended,right]:dry<1?[mended,smooth,dry]:
    growth<1?[smooth,big,growth]:[big,cut,glassify];
   restoreShape(wall,...shape);
   if(left<1)restoreShape(roll,bentRim,bracedRim,left);
   else if(right<1)restoreShape(roll,bracedRim,mendedRim,right);
   else restoreShape(roll,mendedRim,rim,dry);
   lastShape=x
  }
  const size=key=>mix(mix(mix(normal[key],large[key],growth),glass[key],glassify),tumbler[key],polish);
  const H=size('H'),width=size('top'),foot=size('base');
  const landed=ease(6,.044,.427),insert=wave(6,.012,.233,.456);
  const rise=.16*landed+.368*insert;
  main.position.y=rise;
  uniforms.heightOfCup.value=H;
  main.rotation.set(0,angle+.38*wave(1,0,.427,.976)-.175*wave(2,.098,.31,.512)+.094*spring(2,firstPatch)-.108*wave(2,secondPatch-.047,secondPatch,1)
   +.306*wave(4,.03,.35,.76)-.22*wave(5,.08,.348,.774)-.267*wave(6,.251,.585,.899)
   +tau*ease(7,.099,.797)+.241*wave(8,.04,.367,.933)-.562*wave(9,.08,.372,.913)
   +.767*wave(10,.129,.421,.884)-.334*wave(10,.437,.748,.998)-.83*wave(11,.04,.272,.535)
   +.565*wave(12,.051,.451,.96)+tau*ease(13,.059,.938)+.366*wave(14,.05,.402,.868)
   -.844*wave(15,.147,.49,.79)+.518*wave(15,.506,.784,.998),
   -.032*wave(1,.073,.382,.847)+.049*spring(2,.477));
  main.scale.y=1-.047*spring(4,.586)-.02*spring(5,.654)+.036*spring(8,.716);
  // Damped recoil from paper buckling, patch impacts and re-forming.
  // Position, not elapsed wall time, determines the phase in both directions.
  const remaining=pool?pool(x,fill,H,angle,pour):fill;
  const kick=x<3?wave(1,.08,.42,.98)+wave(2,.034,.45,.994)+wave(3,.01,.41,.998):0;
  const tilt=kick ? .093*kick*Math.sin(15*x)-main.rotation.z:0;
  uniforms.drink.value.set(remaining,slosh+tilt);
  uniforms.fluidWave.value.set(kick ? .062*kick*Math.cos(11*x) : 0,.027*kick,17*x);
  lip.position.y=H;lip.scale.set(width/ref.top,1,width/ref.top);
  roll.material.uniforms.tint.value.set('#ffeac6').lerp(new T.Color('#ce994f'),soil).lerp(new T.Color('#2683b4'),growth).lerp(new T.Color('#bcf7ff'),glassify).lerp(new T.Color('#17c5d6'),polish).convertLinearToSRGB();
  patches?.[0](ease(2,.275,firstPatch),ease(3,.306,.656),normal,dry);
  patches?.[1](ease(2,.547,secondPatch),ease(3,.46,.802),normal,dry);
  const capStage=ease(4,.045,.586);
  top.visible=capStage>0;top.position.set(-1.368*(1-capStage),H+lift+4.41*(1-capStage)-.041*spring(4,.586),0);
  const lidWidth=width/ref.top*(1+.035*smoke+.032*lidStone.value);
  top.scale.set(lidWidth,1+.145*growth,lidWidth);
  top.rotation.z=.38*(1-capStage)+.042*spring(4,.586);
  const color=ease(8,.326,.823);
  cover.glaze.value=color;cover.prism.value=rainbow*(1-glassify);
  cover.frost.value=glassify;cover.midnight.value=cobalt;
  cork.value=1-color;
  for(const [j,m] of ringMats.entries()){
   m.uniforms.tint.value.set(startLid[j]).lerp(new T.Color(colorLid[j]),color).lerp(new T.Color(finalLid[j]),glassify).convertLinearToSRGB()
  }
  const strawStage=ease(5,.067,.655);
  lid.milk.uniforms.occlusion.value=strawStage;
  pipe.visible=strawStage>0;
  pipe.position.set(1.886*(1-ease(5,.067,.464)),H+lift+lid.high*top.scale.y+3.683*(1-strawStage)-.118*spring(5,.655),0);
  pipe.rotation.z=-.657*(1-ease(5,.09,.489))+.045*spring(5,.655);
  pipe.rotation.y=-.44+.766*(1-strawStage)+.26*wave(5,.588,.689,.84);
  for(const [j,m] of tubeMats.entries()){
   m.uniforms.coat.value=polish;
   m.uniforms.metal.value=ease(9,.31,.792)*(1-polish);
   m.uniforms.colorFill.value=color*(1-polish);
   m.uniforms.tint.value.set(j<2?'#fff5de':'#583e30').lerp(new T.Color(j<2?'#126fd2':'#032950'),color).lerp(new T.Color(j<2?'#aff2ff':'#163555'),polish).convertLinearToSRGB()
  }
  base.plate.visible=landed>0;
  base.plate.position.x=-4.31*(1-landed)-.088*spring(6,.427);
  const span=.833+.167*growth+.05*plateStone.value;
  base.plate.scale.set(span,1,span);
  base.plate.rotation.y=-.54*(1-landed)-.67*wave(14,.055,.284,.584);
  base.paint(color,glassify);
  const badge=ease(6,.537,.846);
  sticker?.(ease(6,.318,.537),badge);
  const contact=wave(7,.017,.155,.245)+ramp(x,6.155,6.245)-ramp(x,6.759,6.943);
  stroke.visible=x>6.01&&x<6.95;
  stroke.position.set(1.287+2.455*(1-contact),1.136-.229*wash,.166);
  stroke.scale.set(.917,.949,.917);stroke.rotation.z=-.129;
  if(shadow)shadow(0,insert*.37,mix(foot,base.plate.scale.x*1.14,landed));
  uniforms.screen.value.set(pixels,Math.round(pixels*ratio));
  uniforms.repair.value=(1-damage)*(1-dry);
  uniforms.fresh.value=dry*(1-wash);
  uniforms.press.value=wave(3,.139,.52,.837)+wave(6,.526,.719,.947);
  uniforms.alloy.value=wave(9,.311,.543,.864);
  uniforms.glimmer.value=wave(10,.218,.526,.821)+wave(12,.318,.593,.78)+wave(13,.166,.499,.804);
  for(const [name,value] of Object.entries({crush:damage,soil,wearAmount:1-heal,blue:wash,grow:growth,glossLogo:rainbow,crystal:glassify,polish,laser,cobalt,smoke,badge}))uniforms[name].value=value;
  if(continuation!==null){extendGlass??=glassPass();extendGlass(continuation,pull,turnLight)}
 }
}
function model(parent,level,still){
 const info=cupLevels.info(level);
 const profile=profileFor(info),{H}=profile;
 const main=group(parent),shell=body(main,info,profile,level>=5);
 const lid=cap(main,info,profile,level>=8?2:level>=6?1:0);
 const straw=tube(main,info,level>=7);
 if(level>=9)straw.bend(1);
 if(level===10||info.finish==='full')shell.mat.uniforms.coat.value=1.1;
 lid.frame.position.y=H;straw.frame.position.y=H+lid.high;
 const shadow=still?null:ground(parent);
 shadow?.(0,0,profile.base);
 return {info,main,shell,lid,straw,profile,shadow}
}
const introBeats=[[.356,.555],[.177,.456,firstPatch,secondPatch],[.293,.544,.731],[.586,.731],[.435,.655],[.427,.568,.815],[.162,.515,.771],[.318,.715],[.42,.755],[.31,.469,.615,.79],
 [.29,.55,.81],[.216,.535,.86],[.19,.36,.53,.70,.87],[.28,.455,.54,.67,.84],[.274,.515,.723,.9],
 [.19,.4,.62,.82],[.08,.464,.584,.682,.779,.876,.946],[.14,.28,.45,.61,.77,.89],[.24,.375,.51,.645,.78,.9],[.18,.32,.44,.55,.67,.74,.85]];
function seconds(level){
 if(level<=introBeats.length)return [2.26,2.88,2.293,1.886,2.09,2.876,2.64,2.58,2.524,3.54,1.28,1.38,1.85,2.8,1.75,2.12,5.6,2.68,3.4,4.8][level-1];
 const {action}=cupLevels.info(level);
 if(['wheel','china','stamp','reveal','split','sleeve'].includes(action))return 2.67;
 if(['snap','lock','scope','whip','shorten','fold','chill','bow','spring','fountain'].includes(action))return 1.26;
 if(['hop','leaf','handLid','rollCap','capFlip','bubble','puff','icicle','buoy'].includes(action))return 1.71;
 if(routes[action])return 1.9+cue[action].length*.127;
 return 1.649+cue[action].length*.132
}
// The following shots run on a reversible timeline. Each motion controls
// its own contact beats; the sound envelope and the camera use those beats.
const cue={
 tide:[.23,.59],buoy:[.27,.49,.655],fountain:[.368,.53],ripples:[.24,.39,.54,.69],floatCap:[.284,.618],lagoon:[.486],surf:[.382,.609],whip:[.299,.52],bubble:[.498,.641],whirlpool:[.331,.695],
 hop:[.251,.51,.687],squeeze:[.344,.566],shorten:[.274,.376,.485],dip:[.418,.609],capFlip:[.263,.611],thick:[.315,.67],puff:[.304,.55],foam:[.222,.411,.576],curl:[.417,.63],bounce:[.282,.52,.672],
 freeze:[.192,.458,.68],chill:[.328,.594],draw:[.458,.72],icicle:[.213,.634],blow:[.389,.673],fog:[.565],neck:[.365,.663],slide:[.392,.589],thaw:[.23,.572],iceLight:[.334,.634],
 wheel:[.232,.68],pinch:[.419,.614],comb:[.29,.399,.51,.621],open:[.283,.579],foot:[.399,.624],kiln:[.281,.675],potLid:[.445,.59,.736],ceramic:[.25,.567,.65],glaze:[.317,.622],cool:[.591],
 stamp:[.365,.535,.68],deepDraw:[.263,.53],flare:[.331,.666],blue:[.318,.64],temper:[.223,.399,.656],snap:[.259,.496,.62],bow:[.43,.57],waist:[.376,.606],rollCap:[.315,.515,.69],buff:[.301,.601],
 split:[.31,.545,.704],sleeve:[.347,.67],thread:[.296,.425,.55,.69],anode:[.245,.722],scope:[.266,.446,.641],crimp:[.261,.474,.53],brush:[.294,.381,.475,.58],fold:[.227,.386,.56],lock:[.289,.477,.591],balance:[.24,.462,.706],
 mint:[.287,.669],sprout:[.314,.511,.691],uncurl:[.202,.565],leaf:[.236,.426,.688],dimple:[.272,.36,.451,.542,.635],fresh:[.345,.552],spring:[.256,.43,.603],petal:[.24,.443,.655],dew:[.263,.506,.619],settle:[.545,.714],
 prism:[.401,.672],twist:[.365,.559],orbit:[.373,.709],ribbon:[.351,.63],eclipse:[.43,.614],melt:[.519,.695],prismTube:[.257,.47,.685],lens:[.335,.554],pearl:[.223,.465,.731],sunset:[.341,.64],
 china:[.264,.63],trim:[.316,.526,.678],ivory:[.368,.69],ring:[.299,.61],flute:[.312,.541],bloom:[.41,.655],handLid:[.491,.668],fineBend:[.256,.484,.668],gild:[.292,.679],reveal:[.248,.461,.694]
};
const mix=(a,b,u)=>a+(b-a)*u;
function interpolateParts(from,to){
 const changes=[];
 function link(a,b){
  if(b.geometry){
   const src=a.geometry.attributes,m=b.material;
   b.geometry.setAttribute('priorUv',src.uv);
   b.geometry.setAttribute('priorPoint',src.position);
   b.geometry.setAttribute('priorNormal',src.normal);
   m.defines.FORMING=1;
   m.uniforms.phase={value:0};
   const end=m.uniforms.tint.value.clone(),begin=a.material.uniforms.tint.value;
   changes.push(u=>{m.uniforms.phase.value=u;m.uniforms.tint.value.lerpColors(begin,end,u)})
  }
  if(!a.position.equals(b.position)||!a.quaternion.equals(b.quaternion)){
   const end=b.position.clone(),q=b.quaternion.clone();
   changes.push(u=>{b.position.lerpVectors(a.position,end,u);b.quaternion.slerpQuaternions(a.quaternion,q,u)})
  }
  b.children.forEach((child,j)=>link(a.children[j],child))
 }
 link(from,to);
 return u=>{for(const update of changes)update(u)}
}
// Each value controls the path of a colour front in cylindrical coordinates.
// Painting the actual wall leaves the print attached when viewed from behind.
const routes={tide:1,lagoon:2,whirlpool:3,dip:4,bounce:1,freeze:5,fog:1,iceLight:2,
 comb:3,kiln:1,glaze:6,cool:4,blue:7,temper:4,buff:2,anode:1,brush:8,
 mint:6,fresh:9,settle:1,prism:7,ribbon:3,pearl:10,sunset:2,ivory:6,gild:9,reveal:10};
function toolHead(root,style,c){
 const tool=group(root);
 const wood=finish('#b75924',.33),steel=finish('#a5bdc5',.85),tip=finish(c,.66);
 const rows=[[0,0]];
 const height=style==='rod'?.96:style==='wheel'?.186:.29;
 const radius=style==='brush'?.198:style==='wheel'?1.21:style==='rod'?.247:.728;
 arc(rows,radius-.076,.075,.076,.075,-pi/2,0);
 arc(rows,radius-.076,height-.078,.076,.078,0,pi/2);rows.push([0,height]);
 lathe(tool,tip,rows,72);
 if(style==='wheel'){
  round(tool,steel,.865,height,.022);round(tool,wood,1.095,height,.038);
  return tool
 }
 lathe(tool,steel,[[.089,height-.03],[radius*.77,height],[radius*.72,height+.089],[.114,height+.12]],48);
 lathe(tool,wood,[[.126,height],[.152,height+.25],[.152,5],[0,5]],48);
 return tool
}
// A short-lived burst starts at the contact point. At both ends of a shot
// there is no loose geometry left in the scene.
function spray(root,color,kind){
 const holder=group(root),bits=[];
 for(let j=0;j<20;j++){
  const mat=finish(j%4?color:vanilla,.96);
  const piece=mesh(holder,new T.SphereGeometry(.025+.029*(1+Math.sin(j*17))*.5,12,8),mat);
  bits.push(piece)
 }
 return (t,start,y,radius,origin=0)=>{
  holder.visible=t>=start&&t<start+.365;
  if(!holder.visible)return;
  for(const [j,obj] of bits.entries()){
   const f=clamp((t-start-.061*(j%4)/3)/.304),a=2.4*j;
   const height=.365+.074*(j%6);
   const r=radius+(.67+.34*Math.cos(j*2.7))*f;
   const fall=height*4*f*(1-f);
   obj.position.set(origin+r*Math.sin(a),y+(kind==='mist'?f*(1.9+.5*Math.sin(j)):fall-.52*f),r*Math.cos(a));
   const scale=Math.sin(pi*f);
   obj.scale.set(scale,scale*(kind==='mist'?1:1.75),scale);
   obj.rotation.z=-Math.sin(a)*f*2.8
  }
 }
}
function workshopShot(root,cup,level){
 const {main,info,profile,shell,lid,straw,shadow}=cup;
 const id=info.action,old=model(root,level-1,true),previous=old.main;
 const H=profile.H,R=profile.top,from=old.profile;
 const a=cue[id][0],b=cue[id].at(-1);
 const turn=(t,n=1,start=.106,stop=.79)=>tau*n*ramp(t,start,stop);
 const change=(t,start=.154,stop=b)=>ramp(t,start,stop);
 const contact=(t,at=b)=>bump(t,at-.056,at,at+.094)-.39*bump(t,at,at+.094,at+.183);
 const top=lid.frame,stem=straw.frame;
 const oldTop=old.lid.frame,oldStem=old.straw.frame;
 const strength=info.colors[3];
 // The old mesh is a source of vertex positions only. A single shell,
 // lid and tube are drawn, including when a new series begins.
 const shellMorph=interpolateParts(old.shell.frame,shell.frame);
 const lidMorph=interpolateParts(oldTop,top);
 const pipeMorph=interpolateParts(oldStem,stem);
 const wall=shell.mat,paint=wall.uniforms,under=old.shell.mat.uniforms;
 wall.defines.FINISHING=1;
 paint.groundCoat={value:under.label.value};
 paint.path={value:routes[id]||0};
 paint.progress={value:0};
 const shine=paint.gloss.value,clear=paint.coat.value,series=paint.series.value;
 previous.visible=false;
 const wheel=['wheel','pinch','comb','open','foot','trim','bloom'].includes(id)?toolHead(root,'wheel','#d89757'):null;
 const jaw=['squeeze','dimple','crimp','waist','neck','pinch'].includes(id)?[-1,1].map(side=>roller(root,false).arm):null;
 const stamp=['stamp','deepDraw','chill','lock','temper'].includes(id)?toolHead(root,'stamp','#638299'):null;
 const brush=['comb','gild','ring','trim','brush','buff','blue','foot','flare'].includes(id)?
  toolHead(root,['brush','buff','flare'].includes(id)?'rod':'brush',id==='gild'||id==='ring'?'#ffbf2f':strength):null;
 const wet=['tide','lagoon','whirlpool','dip','foam','blow','glaze','fresh','dew','mint','settle','ivory','bubble','puff'].includes(id);
 const hot=['kiln','temper','melt','cool'].includes(id);
 const cold=['freeze','fog','thaw','iceLight','chill'].includes(id);
 const sprayAt=wet||hot||cold?spray(root,hot?'#ffb32e':cold?'#adfaff':strength,wet?'water':'mist'):null;
 const slideAt=['flare','draw','open'].includes(id);
 const sleeve=id==='sleeve'?group(root):null;
 if(sleeve){
  const inner=finish('#a6bccb',.929);
  lathe(sleeve,inner,[[0,0],[.491,0],[.62,.054],[.718,2.09],[.711,2.14],[.674,2.14],[.604,.065],[0,.06]]);
  round(sleeve,inner,.696,2.123,.042)
 }
 const light=['sunset','iceLight','prism','pearl','reveal','prismTube','kiln','temper','cool','melt'].includes(id);
 if(light){
  wall.defines.GLEAM=1;
  paint.band={value:-2};paint.heat={value:hot?1:0}
 }
 return t=>{
  const mid=bump(t,0,.418,.92),hit=contact(t),first=contact(t,a);
  const ease=(start,finish)=>ramp(t,start,finish);
  const peak=(p,q,r)=>bump(t,p,q,r);
  const spin=(n,start,finish)=>turn(t,n,start,finish);
  let u=change(t),yaw=0,tilt=0,lift=0,capLift=0,pipeLift=0;
  let sx=1,sy=1,stemYaw=0,coverTilt=0,coverYaw=0;
  if(wheel){
   lift=.188*(ease(.015,.133)-ease(.869,.965));wheel.position.set(4.71*(1-ease(.068,.211)+ease(.751,.918)),.16,0);
   wheel.rotation.y=turn(t,3,.07,.87)
  }
  if(jaw)for(const [j,arm] of jaw.entries()){
   const sign=j?1:-1;
   const touch=ease(.03,a)-ease(b,.842);
   const track=id==='crimp'?.792:id==='pinch'?.667:id==='neck'?.294:.448;
   arm.position.set(sign*(mix(from.wall(track),profile.wall(track),u)+.441+(1-touch)*2.556),
    H*track+.125+lift+(id==='waist'?.443*(1-u):id==='squeeze'?.325*u:0),0);
   arm.rotation.z=sign*(id==='crimp'?.172:0)
  }
  if(sleeve){
   const reveal=peak(.11,.365,.67);
   sleeve.visible=reveal>0;
   sleeve.position.set(0,.163+1.853*reveal,0);
   sleeve.rotation.y=turn(t,1,.12,.646)
  }
  if(brush){
   const touch=ease(.037,a)-ease(b,.905);
   const height={ring:H+.118,gild:H*(.069+.893*ease(.344,.596)),trim:.396-.16*u,foot:.228,comb:.324+u*(H-.616),
    flare:H-.195,blue:H*(.923-.81*u),brush:H*(.165+.665*u),buff:H*(.63+.19*Math.sin(2*tau*u))}[id];
   const sign=['ring','trim','blue','brush'].includes(id)?-1:1;
   brush.position.set(sign*(profile.wall(clamp((height-profile.rounding)/(H-profile.rounding)))+2.462*(1-touch)),height+lift+.16,.074);
   brush.rotation.z=-sign*pi/2
  }
  if(stamp){
   const down=peak(.123,id==='temper'?.399:a,.607);
   stamp.position.y=H+.16+(id==='deepDraw'?-.89*down:lid.high)+4.728*(1-down);
   stamp.position.x=id==='deepDraw'?0:.07*first
  }
  if(sprayAt)sprayAt(t,a,id==='tide'||id==='freeze'||id==='kiln'?.284:H*.824,R*.93);
  if(light)paint.band.value=mix(-1.68,1.83,ease(.08,.847));
  if(slideAt)capLift=2.563*(ease(.024,.225)-ease(.537,.757));
  switch(id){
  // Polymer is soft: spring response, fluid waves and air pressure.
  case 'tide':u=ease(.124,.646);tilt=-.126*first+.064*hit;sy-=.078*first;break;
  case 'buoy':u=ease(.117,.449);lift=.648*peak(.091,.288,.49)+.173*peak(.49,.565,b);sy+=.174*first-.14*contact(t,.49);break;
  case 'fountain':u=ease(.14,.41);pipeLift=.341*peak(.204,.374,b)-.078*hit;stemYaw=spin(1,.125,.606);break;
  case 'ripples':u=ease(.162,.741);sy+=.093*mid*Math.sin(13*pi*t);sx-=.47*(sy-1);yaw=1.179*mid;break;
  case 'floatCap':capLift=(.443+.092*Math.sin(t*23))*peak(.048,a,b);coverTilt=-.161*mid;coverYaw=.531*mid;break;
  case 'lagoon':u=ease(.131,.686);yaw=-.99*peak(.044,.334,.873);tilt=.136*mid;break;
  case 'surf':u=ease(.142,.483);tilt=.253*peak(.042,.349,.553)-.17*peak(.47,.586,.779);sx+=.097*hit;break;
  case 'whip':u=ease(.112,.512);stemYaw=-spin(1,.106,.601)-.46*hit;pipeLift=.158*first;break;
  case 'bubble':u=ease(.152,.485);coverTilt=.071*first;pipeLift=.15*peak(.315,.53,.648);sy+=.048*first;break;
  case 'whirlpool':yaw=spin(2,.051,.747);sx-=.101*mid;sy+=.106*mid;stemYaw=-yaw;break;
  // Short, elastic changes of shape in the berry collection.
  case 'hop':
   u=ease(.115,.494);lift=1.006*peak(.051,a,.51)+.21*peak(.51,.582,b);
   tilt=-.287*peak(.099,a,.51)+.091*hit;yaw=-spin(1,.062,.59);
   sy+=.104*first-.183*contact(t,.51)-.074*hit;sx+=.097*contact(t,.51);break;
  case 'squeeze':u=ease(.293,.559);sx-=.108*first;sy+=.144*first-.054*hit;coverTilt=-.148*first;break;
  case 'shorten':u=.43*ease(.171,a)+.57*ease(.335,b);pipeLift=-.136*first-.091*hit;stemYaw=pi*mid;break;
  case 'dip':u=ease(.271,.483);lift=.755*peak(0,.222,.422)+.213*peak(.429,.53,b);tilt=.158*first;sy-=.118*first;break;
  case 'capFlip':u=ease(.164,.584);capLift=.678*peak(.04,.341,b);coverYaw=spin(1,.108,b);coverTilt=.356*peak(.052,a,b);tilt=.062*hit;break;
  case 'thick':u=ease(.287,.604);pipeLift=.374*first-.082*hit;stemYaw=-.587*mid;yaw=-.251*mid;coverTilt=.062*hit;break;
  case 'puff':u=.425*ease(.13,a)+.575*ease(.373,b);sx+=.113*first+.09*hit;sy-=.068*(first+hit);break;
  case 'foam':u=.267*ease(.1,a)+.366*ease(.273,.411)+.367*ease(.46,b);pipeLift=.138*(first+contact(t,.411)+hit);coverYaw=spin(1);break;
  case 'curl':stemYaw=spin(2,.077,.708);u=ease(.235,.576);pipeLift=.231*mid;break;
  case 'bounce':lift=.92*peak(.009,.17,a)+.42*peak(a,.376,.52)+.129*peak(.52,.595,b);sy-=.182*first+.108*contact(t,.52)+.052*hit;sx+=.102*first;tilt=.146*first-.105*hit;break;
  // Glass follows the temperature and air in the vessel.
  case 'freeze':u=ease(.069,.717);yaw=-.446*mid+.179*hit;sy-=.027*mid;break;
  case 'chill':u=ease(.206,.42);sy-=.089*first;pipeLift=1.67*peak(.002,.273,.618);stemYaw=2.26*mid;break;
  case 'draw':yaw=spin(1,.214,.702);u=ease(.172,.587);sy+=.118*first;capLift*=.45;break;
  case 'icicle':u=ease(.128,.45);pipeLift=.524*peak(.024,a,b)-.096*hit;sy-=.047*hit;break;
  case 'blow':u=ease(.187,.657);sx+=.102*peak(.24,.416,.679);sy-=.127*first;pipeLift=-.182*mid;stemYaw=-spin(1);break;
  case 'fog':u=ease(.1,.72);yaw=spin(-1,.11,.843);lift=.11*mid;break;
  case 'neck':u=ease(.218,.59);yaw=spin(-2,.128,.859);sy+=.073*hit;break;
  case 'slide':capLift=.119*mid;coverYaw=-spin(1,.054,.542);stemYaw=1.042*mid;u=ease(.285,.596);break;
  case 'thaw':u=ease(.195,.612);stemYaw=.77*Math.sin(12*t)*mid;pipeLift=.209*peak(.12,.365,.642);break;
  case 'iceLight':yaw=1.052*peak(.02,.291,.57)-.864*peak(.378,.625,.868);u=ease(.248,.627);break;
  // Wheel, kiln, and cooling glaze.
  case 'wheel':
   yaw=spin(3,.113,.834);u=ease(.247,.691);
   sy-=.36*peak(.157,.367,b);sx+=.194*peak(.189,.398,.753);
   capLift=.188*first+.136*hit;stemYaw=-yaw*.667*mid;break;
  case 'pinch':yaw=spin(3);u=ease(.27,.615);sy+=.154*mid;break;
  case 'comb':yaw=spin(-3,.153,.844);u=ease(.217,.657);break;
  case 'open':yaw=spin(2,.073,.801);sy+=.077*hit;u=ease(.256,.585);capLift*=.38;break;
  case 'foot':yaw=spin(2,.141,.771);u=ease(.182,.486);lift+=.096*first;break;
  case 'kiln':yaw=-.64*peak(.005,.53,.84);sy-=.079*mid;u=ease(.223,.695);break;
  case 'potLid':capLift=.436*peak(.063,.371,b);coverTilt=.251*peak(.077,.34,.556);coverYaw=1.9*peak(.217,.59,b);break;
  case 'ceramic':tilt=-.105*peak(.362,.558,.76);pipeLift=.414*peak(.1,.274,.556)-.067*hit;stemYaw=1.28*mid;break;
  case 'glaze':yaw=spin(1,.036,.69);u=ease(.223,.774);tilt=.103*mid;break;
  case 'cool':u=ease(.078,.625);yaw=.688*peak(0,.195,.9);sx-=.065*mid;break;
  // Metal forming, enamelling and fastening.
  case 'stamp':
   u=ease(.218,.438);sy-=.137*first+.057*contact(t,.535);sx+=.138*first;
   yaw=.38*peak(.352,.523,.736);break;
  case 'deepDraw':sy-=.142*first;u=ease(.243,.515);lift=.066*hit;break;
  case 'flare':yaw=spin(-1,.194,.749);u=ease(.236,.647);capLift*=.521;break;
  case 'blue':yaw=spin(2,.171,.762);u=ease(.267,.688);break;
  case 'temper':sy-=.065*contact(t,.399);u=ease(.169,.519);pipeLift=1.977*peak(.017,.266,.683);break;
  case 'snap':coverTilt=-.192*peak(.085,.29,.496)+.078*contact(t,.496);capLift=.216*peak(.051,.29,.496);sy-=.055*hit;break;
  case 'bow':u=ease(.13,.402);stemYaw=-2.33*peak(.103,a,.716);pipeLift=-.122*hit;break;
  case 'waist':u=ease(.29,.663);yaw=spin(-1,.267,.74);break;
  case 'rollCap':coverTilt=.412*peak(.07,.269,.485)-.173*peak(.414,.538,b);capLift=.664*peak(.043,.301,b);coverYaw=spin(1,.237,.668);break;
  case 'buff':yaw=spin(3,.078,.796);u=ease(.156,.718);tilt=.056*mid;break;
  case 'split':
   u=ease(.207,.546);yaw=spin(1,.14,.578);
   capLift=.711*peak(.048,a,.545)-.051*contact(t,.545);
   coverYaw=-yaw;stemYaw=-yaw;pipeLift=.341*peak(.272,.513,b);sy-=.061*hit;break;
  case 'sleeve':u=ease(.118,.338);capLift=1.94*(ease(.01,.212)-ease(.47,b));sy-=.043*hit;break;
  case 'thread':u=ease(.172,.282);capLift=.811*peak(.007,.269,.713);coverYaw=spin(3,.204,.741);stemYaw=.222*first;break;
  case 'anode':u=ease(.172,.769);lift=.218*peak(.007,.313,.898);yaw=.401*mid;break;
  case 'scope':u=.31*ease(.17,a)+.343*ease(.339,.446)+.347*ease(.521,b);pipeLift=.127*(first+hit+contact(t,.446));break;
  case 'crimp':u=ease(.231,.51);sx-=.056*first;sy+=.046*hit;lift=.163*mid;break;
  case 'brush':yaw=spin(-3,.23,.743);u=ease(.197,.62);break;
  case 'fold':stemYaw=pi*peak(.096,.371,.762);u=ease(.152,.54);pipeLift=-.084*first;break;
  case 'lock':u=ease(.124,.384);coverYaw=pi*peak(.115,.407,.68);pipeLift=1.883*peak(.001,.338,.699);capLift=.218*first;sy-=.067*hit;break;
  case 'balance':tilt=.347*peak(0,.229,.42)-.232*peak(.38,.51,.678);lift=Math.abs(tilt)*.804;u=ease(.178,.65);stemYaw=-2.5*tilt;break;
  // Glazed ceramic.
  case 'mint':u=ease(.102,.736);yaw=spin(-1,.244,.692);coverTilt=.094*first;break;
  case 'sprout':tilt=.152*Math.sin(15*t)*mid;sy+=.077*first+.108*contact(t,.511);u=ease(.108,.601);break;
  case 'uncurl':stemYaw=-spin(2,.069,.721);u=ease(.269,.642);pipeLift=-.139*mid;break;
  case 'leaf':capLift=(.78+.12*Math.sin(t*23))*peak(.041,.276,b);coverTilt=.357*Math.sin(t*17)*peak(.054,.29,b);tilt=-.084*hit;break;
  case 'dimple':yaw=spin(1,.174,.746);u=ease(.213,.652);sx+=.049*Math.sin(69*t)*mid;break;
  case 'fresh':u=ease(.147,.558);yaw=.474*first-.478*hit;break;
  case 'spring':pipeLift=-.294*first+.222*contact(t,.43)-.086*hit;stemYaw=.97*hit;u=ease(.302,.613);break;
  case 'petal':sx+=.084*first-.048*contact(t,.443);yaw=-spin(1,.061,.793);u=.5*ease(.04,.443)+.5*ease(.438,b);break;
  case 'dew':u=ease(.314,.55);capLift=.156*peak(.411,.498,b);stemYaw=-.871*hit;break;
  case 'settle':u=ease(.074,.69);yaw=.883*Math.sin(8*t)*mid;sy+=.044*hit;break;
  // Iridescence and glass twisting.
  case 'prism':yaw=spin(1,.041,.65);tilt=-.146*mid;lift=.117*mid;u=ease(.152,.661);break;
  case 'twist':yaw=spin(1,.083,.695);coverYaw=-2*yaw;stemYaw=coverYaw;sy+=.156*first;u=ease(.215,.553);break;
  case 'orbit':u=ease(.206,.697);stemYaw=spin(2,.018,.812);pipeLift=.213*peak(.051,.339,.707);break;
  case 'ribbon':yaw=spin(-2,.142,.736);u=ease(.226,.664);sy+=.047*mid;break;
  case 'eclipse':capLift=.565*peak(.061,.381,b);coverTilt=-.312*peak(.079,.326,.56);coverYaw=spin(-1,.117,b);stemYaw=coverYaw;break;
  case 'melt':u=ease(.24,.693);sy+=.124*first;sx-=.086*first;yaw=.659*mid;break;
  case 'prismTube':u=ease(.216,.672);stemYaw=spin(1,.03,.776);pipeLift=.207*contact(t,.47);break;
  case 'lens':u=ease(.289,.604);capLift=.142*first+.069*hit;stemYaw=.782*peak(.068,.316,.817);break;
  case 'pearl':u=ease(.071,.724);yaw=spin(2,.037,.826);lift=.283*mid;break;
  case 'sunset':u=ease(.175,.675);yaw=-spin(1,.036,.896);tilt=.09*mid;break;
  // Finishing the porcelain.
  case 'china':
   u=ease(.116,.69);yaw=.916*peak(.078,.411,.914);
   sy+=.147*peak(.062,.341,.716)-.057*hit;sx-=.11*mid;
   coverTilt=.111*first;capLift=.166*peak(.083,a,.649);break;
  case 'trim':u=ease(.322,.611);yaw=spin(-2,.039,.873);break;
  case 'ivory':u=ease(.211,.718);yaw=.717*peak(.076,.569,.889);break;
  case 'ring':coverYaw=spin(2,.263,.69);u=ease(.293,.623);capLift=.065*mid;break;
  case 'flute':u=ease(.123,.531);pipeLift=.278*peak(.041,.363,.574);stemYaw=spin(1,.209,.623);break;
  case 'bloom':u=ease(.251,.65);sy+=.106*first;yaw=spin(1,.061,.731);break;
  case 'handLid':capLift=.616*peak(.022,.31,b);coverTilt=-.347*peak(.094,.392,b);coverYaw=.397*peak(.181,.47,.666);sy-=.024*hit;break;
  case 'fineBend':u=.635*ease(.107,a)+.365*ease(.382,.555);stemYaw=1.68*peak(.139,.482,.709);break;
  case 'gild':yaw=spin(1,.157,.396)+spin(1,.53,.791);u=.5*ease(.161,.372)+.5*ease(.542,.727);break;
  case 'reveal':yaw=spin(1,.035,.873);lift=.395*peak(.027,.47,.77);tilt=-.128*mid;u=ease(.244,.687);stemYaw=.398*hit;break;
  default:throw Error('Missing motion '+id)
  }
  shellMorph(u);lidMorph(u);pipeMorph(u);
  paint.progress.value=u;paint.gloss.value=mix(under.gloss.value,shine,u);
  paint.coat.value=mix(under.coat.value,clear,u);
  paint.series.value=u<.5?under.series.value:series;
  straw.frame.children[0].material.uniforms.series.value=u<.5?old.info.i:info.i;
  main.rotation.set(0,yaw,tilt);main.scale.set(sx,sy,sx);main.position.y=lift;
  shadow(0,lift,1.14);
  const height=mix(old.lid.high,lid.high,u);
  const offset=id==='slide'?-.512*peak(.068,.319,.597):id==='eclipse'?.431*mid:0;
  top.position.set(offset,mix(from.H,H,u)+capLift,0);
  top.rotation.set(0,coverYaw,coverTilt);
  if(stamp){
   const off=ease(0,.154)-ease(.55,.79);
   top.position.x=2.68*off;top.position.y+=1.34*off;
   top.rotation.z=-.367*off;pipeLift=0
  }
  // The hole and the straw move together even while the lid tilts.
  stem.position.set(top.position.x-height*Math.sin(top.rotation.z)*Math.cos(coverYaw),
   top.position.y+height*Math.cos(top.rotation.z)+pipeLift,
   height*Math.sin(top.rotation.z)*Math.sin(coverYaw));
  stem.rotation.set(0,coverYaw,top.rotation.z);
  stem.rotateY(-.44+stemYaw-coverYaw);
 }
}
function dispose(root){
 const materials=new Set(),textures=new Set();
 root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)materials.add(o.material)});
 for(const m of materials){
  if(m.map)textures.add(m.map);
  // The backdrop belongs to the viewer. Masks and decals belong to each
  // model and must be released even when they are custom shader uniforms.
  for(const [key,uniform] of Object.entries(m.uniforms||{})){
   if(key!=='backdrop'&&uniform.value?.isTexture)textures.add(uniform.value)
  }
  m.dispose()
 }
 textures.forEach(t=>t.dispose());root.removeFromParent()
}
// The two palettes follow the account header. A single painted sky is
// used both by the visible stage and by the refraction in the glass.
function waveStudio(dark){
 const image=document.createElement('canvas');image.width=image.height=1280;
 const c=image.getContext('2d');c.scale(1.28,1.28);
 // A seamless studio sweep. Keep the floor and light panels in the same
 // texture used by the glass, including when the account theme changes.
 const sky=c.createLinearGradient(0,0,0,1000);
 gradient(sky,dark?[[0,'#061329'],[.4,'#102e65'],[.69,'#1c5e9c'],[.82,'#17345e'],[1,'#060f24']]:
  [[0,'#a2c6fc'],[.42,'#d4ebff'],[.7,'#f8fcff'],[.83,'#d2e4ff'],[1,'#90b5ed']]);
 c.fillStyle=sky;c.fillRect(0,0,1000,1000);
 function softbox(x,y,w,h,angle,color){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(w,h);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  gradient(g,[[0,color],[.42,color.slice(0,7)+'73'],[1,color.slice(0,7)+'00']]);
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 }
 softbox(275,192,185,760,.68,dark?'#3473e089':'#ffffffd4');
 softbox(825,415,315,524,.58,dark?'#0879bd94':'#84d8ffe6');
 softbox(486,604,495,405,0,dark?'#50d2ef96':'#fffffffa');
 softbox(490,820,516,148,0,dark?'#5ea7f6bd':'#ffffffef');
 // Soft grazing light on the tabletop. These ellipses stay still while
 // the cast shadow tracks the cup, including the jump onto its coaster.
 for(const [w,h,a] of [[370,76,.43],[399,83,.19],[497,108,.14]]){
  const edge=c.createLinearGradient(500-w,0,500+w,0);
  gradient(edge,[[0,'#ffffff00'],[.16,'#ebffff'],[.5,'#b3daff29'],[.84,'#eeffff'],[1,'#ffffff00']]);
  c.beginPath();c.ellipse(500,826,w,h,0,0,tau);
  c.lineWidth=2.8;c.strokeStyle=edge;c.globalAlpha=a;c.stroke()
 }
 c.globalAlpha=1;
 return image
}
function darkStudio(){
 return typeof udtlTheme==='undefined'?matchMedia('(prefers-color-scheme: dark)').matches:udtlTheme.dark
}
// One job per idle slice. Preparing the painted surfaces needs no GL context,
// sound, level data, or interaction state. The first viewer takes ownership.
function prepare(surfaces,level){
 T=globalThis.THREE;
 if(!T)return false;
 if(!surfaces.mark){surfaces.mark=stampMark();return true}
 if(!surfaces.sky){
  surfaces.dark=darkStudio();surfaces.sky=waveStudio(surfaces.dark);return true
 }
 if(level<=10&&!surfaces.stock){surfaces.stock=kraftStock();return level>0&&level<=introBeats.length}
 // Build only the current family, without a renderer or a GPU context.
 // The viewer either consumes this kit once or drops it on navigation.
 if(!surfaces.rig&&level>0&&level<=introBeats.length&&surfaces.dark===darkStudio()){
  const root=new T.Group(),sky=new T.Texture(surfaces.sky);
  const rig=paperCup(root,false,sky,level>10,surfaces);
  Object.assign(surfaces,{root,rig,texture:sky,glass:level>10})
 }
 return false
}
function create(canvas,size=820,thumb=false,ratio=1,environment=null,prepared=null,dense=false,initialSize=size,retain=false){
 T=globalThis.THREE;
 // r186 requires WebGL 2. Let the viewer show its 2D badge if it is unavailable.
 // A dense phone canvas already downsamples to CSS pixels. Avoid a second
 // multisample buffer there. Keep MSAA for thumbnails and lower densities.
 const options={antialias:!dense,alpha:true,preserveDrawingBuffer:thumb||retain,powerPreference:'default'};
 const context=T&&canvas.getContext('webgl2',options);
 if(!context)throw Error('WebGL 2 unavailable');
 const renderer=new T.WebGLRenderer({canvas,context,...options});
 renderer.setSize(initialSize,Math.round(initialSize*ratio),false);
 const camera=new T.PerspectiveCamera(Math.atan(Math.tan(13*pi/180)*ratio)*360/pi,1/ratio,.1,80);
 const scene=new T.Scene();
 // The standalone workshop has no app preference and follows the device.
 const palette=typeof udtlTheme==='undefined'?matchMedia('(prefers-color-scheme: dark)'):udtlTheme;
 const background=()=>waveStudio(palette.dark??palette.matches);
 if(prepared&&prepared.dark!==darkStudio())prepared=null;
 const backdrop=prepared?.texture||new T.Texture(environment||prepared?.sky||background());
 if(prepared)prepared.sky=null;
 backdrop.colorSpace=T.SRGBColorSpace;backdrop.needsUpdate=true;
 if(!thumb)scene.background=backdrop;
 let current,rig,root,spin,lastAngle=0,lastTime,lastFill=-1,lastSlosh=0,primed=false;
 let resting=null;
 const reusable=retain&&context.getContextAttributes()?.preserveDrawingBuffer;
 function updateTheme(){
  resting=null;
  backdrop.image=background();backdrop.needsUpdate=true;
  if(current&&canvas.isConnected)render(lastTime,lastAngle,false,lastFill,lastSlosh)
 }
 if(!thumb&&!environment)palette.addEventListener('change',updateTheme);
 function set(level){
  if(!Number.isInteger(level)||level<1||level>cupLevels.max)throw RangeError('Level unavailable');
  if(level===current)return;
  // The highball modifies the level 10 shaders and geometry in place.
  // Never reuse those materials for the paper and chrome sequence.
  if(current<=introBeats.length&&level<=introBeats.length&&(current>10)===(level>10)){current=level;return}
  if(root)dispose(root);
  current=level;
  if(prepared?.rig&&prepared.glass===(level>10)&&level<=introBeats.length){
   root=prepared.root;scene.add(root);rig=prepared.rig;spin=null;prepared=null;return
  }
  root=group(scene);
  if(level<=introBeats.length){
   spin=null;rig=paperCup(root,thumb,backdrop,level>10,prepared);prepared=null;return
  }
  const cup=model(root,level,thumb);
  spin=cup.main;
  if(!thumb)rig=workshopShot(root,cup,level);
  stand(root).paint(1,1)
 }
 function render(t=1,angle=0,quick=false,fill=-1,slosh=0,pull=0,turnLight=0,compileOnly=false,pour=0){
  // A reattached canvas can keep its exact final pose. Never reuse a
  // smaller buffer, a moving pose or a different user's fill amount.
  const still=reusable&&!pour&&!quick&&t===1&&!angle&&!slosh&&!pull&&!turnLight;
  if(still&&resting?.level===current&&resting.fill===fill&&canvas.width===size&&!context.isContextLost())return;
  resting=null;
  lastFill=Number.isFinite(fill)&&fill>=0?clamp(fill):-1;
  lastSlosh=Number.isFinite(slosh)?Math.min(.13,Math.max(-.13,slosh)):0;
  lastAngle=angle;lastTime=t;
  const pixels=quick?Math.min(size,typeof quick==='number'?quick:448):size;
  if(!compileOnly&&canvas.width!==pixels)renderer.setSize(pixels,Math.round(pixels*ratio),false);
  const u=clamp(t),move=thumb?0:bump(u,0,.365,.942);
  let view=thumb?5.136:5.16,target=thumb?1.909:1.978,tilt=.228;
  root.rotation.y=thumb?-.193:-.106;
  const continuation=current>10&&current<=introBeats.length?current-1+u:null;
  if(current<=introBeats.length){
   // The glass workshop starts with the completed level 10 blank.
   const x=continuation===null?current-1+u:10;
   rig(Math.min(current,10),current>10?1:u,angle,pixels,ratio,lastFill,lastSlosh,continuation,pull,turnLight,pour);
   const uncovered=1-ramp(x,3.021,3.65),small=1-ramp(x,4.027,4.74);
   const expand=ramp(x,7.114,7.789);
   view=thumb?3.528+.198*(1-uncovered)+.867*(1-small)+.543*expand+.31*(1-ramp(x,1,1.44)):3.935+.244*(1-uncovered)+.573*(1-small)+.408*expand;
   target=1.148+.137*(1-uncovered)+.486*(1-small)+.367*expand;
   if(thumb)target-=.095+.071*(1-expand);
   const tall=ramp(x,10.052,10.485);
   target+=.221*tall;view+=.22*tall;
   tilt=.228+.15*uncovered+.057*small-.054*tall;
   if(!thumb){
    // Drive the small focus move from the visible pose, including reverse
    // playback. Both end poses are exact even after an interrupted seek.
    const phase=x-Math.floor(x);
    const focus=bump(phase,.075,.53,.98);
    const glass=ramp(x,8.05,9);
    tilt+=focus*(.018+.025*glass);
    view*=1-focus*(.014+.027*glass)
   }
   if(!thumb)view+=.134*bump(x,5.013,5.21,5.57)
  }else{
   const pull=(current===62?1.991:current===12||current===21||current===30?1.245:.642)*move;
   view+=pull;target+=.16+.475*pull;tilt+=.032*move;
   spin.rotation.y=0;
   if(!thumb)rig(u);
   spin.position.y=.16+(thumb?0:spin.position.y);
   spin.rotation.y+=angle;
  }
  if(!thumb)view*=1.061;
  if(continuation>11){
   const framing=Math.min(continuation,12);
   const rise=.055*(framing-10)*ramp(framing,11,12);
   const tall=ramp(continuation,11,12);
   view+=rise;target+=rise*.34+.054*tall;tilt-=.032*tall
  }
  const dist=view/(2*Math.tan(13*pi/180));
  camera.position.set(0,target+dist*Math.sin(tilt),dist*Math.cos(tilt));
  camera.lookAt(0,target,0);
  if(!thumb&&!primed){
   // Submit the first visible shaders together before any draw waits for
   // linking. Use references only: reparenting would change world transforms.
   const batch=new T.Group();
   scene.traverseVisible(object=>{if(object.isMesh)batch.children.push(object)});
   renderer.compile(batch,camera,scene);primed=true
  }
  // Let the GPU link the actual visible programs during a press. No
  // speculative pixels, polling loop, readback or second renderer.
  if(compileOnly){context.flush();return}
  renderer.render(scene,camera)
  if(still)resting={level:current,fill}
 }
 function destroy(){palette.removeEventListener('change',updateTheme);dispose(scene);backdrop.dispose();renderer.dispose();renderer.forceContextLoss()}
 return {set,render,destroy,lost:()=>context.isContextLost(),fit(pixels){size=pixels}}
}
// Only called for an explicit cup press after CPU preparation. The 1px
// buffer is fitted to the dialog once its actual dimensions are known.
function prime(kit,level){
 if(!kit?.rig||kit.dark!==darkStudio()||kit.glass!==(level>10)||level<1||level>introBeats.length)return;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=1;
 let scene;
 try{
  const dense=devicePixelRatio>=1.8||innerWidth<=390;
  const retain=innerWidth*devicePixelRatio<=820;
  scene=create(canvas,640,false,1,null,kit,dense,1,retain);
  scene.set(level);scene.render(1,0,false,-1,0,0,0,true);
  return {canvas,scene,ratio:1,pressed:true}
 }catch{scene?.destroy()}
}
let audio,noise,muted=false;
try{muted=localStorage.getItem('udtl-cup-muted')==='1'}catch{}
function unlock(){
 if(muted)return;
 try{
  if(!audio){
   audio=new (window.AudioContext||window.webkitAudioContext)();
   noise=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate);
   const samples=noise.getChannelData(0);
   for(let j=0;j<samples.length;j++)samples[j]=Math.random()*2-1
  }
  if(audio.state!=='running')audio.resume().catch(()=>{})
 }catch{}
}
function score(ctx,buffer,level,reverse=false,badgeSeconds=0,cues=null){
 const {i,k,action}=cupLevels.info(level),duration=badgeSeconds||seconds(level);
 const bus=ctx.createGain(),now=ctx.currentTime;
 bus.gain.value=.78;bus.connect(ctx.destination);
 const echo=ctx.createDelay(),wet=ctx.createGain();
 echo.delayTime.value=.093;wet.gain.value=.135;
 bus.connect(echo);echo.connect(wet);wet.connect(ctx.destination);
 const sources=[];
 function note(at,...voice){
  if(cues)cues.push({at,play:offset=>sound(ctx.currentTime+offset,...voice)});
  else sound(now+Math.max(0,at),...voice)
 }
 function sound(t,len,hz,end,vol,type='sine',attack=.005,pan=0){
  const g=ctx.createGain();
  let src,out,freq;
  if(type==='air'){
   src=ctx.createBufferSource();src.buffer=buffer;
   out=ctx.createBiquadFilter();out.type='bandpass';out.Q.value=.97;freq=out.frequency;src.connect(out)
  }else{
   src=out=ctx.createOscillator();src.type=type;freq=src.frequency
  }
  freq.setValueAtTime(hz,t);freq.exponentialRampToValueAtTime(end,t+len);
  g.gain.setValueAtTime(.00001,t);g.gain.linearRampToValueAtTime(vol,t+attack);
  g.gain.exponentialRampToValueAtTime(.00001,t+len);
  out.connect(g);
  if(pan&&ctx.createStereoPanner){
   const stereo=ctx.createStereoPanner();stereo.pan.value=pan;g.connect(stereo);stereo.connect(bus)
  }else g.connect(bus);
  src.start(t);src.stop(t+len);sources.push(src)
 }
 function click(t,pitch,volume,pan=0){
  note(t,.072,6300,1250,.19*volume,'air',.001,pan);
  note(t,.131,pitch,pitch*.68,.108*volume,'sine',.002,pan)
 }
 // Foley follows the same timeline as the animated surfaces. On rewind
 // mirror both the contact times and the pitch sweep of each gesture.
 const sweep=(a,b,hz,end,vol=.16,type='air',pan=0)=>{
  const length=(b-a)*duration;
  note((reverse?1-b:a)*duration,length,reverse?end:hz,reverse?hz:end,vol,type,length*.47,pan)
 };
 function silence(){
  const stop=ctx.currentTime+.027;
  bus.gain.setTargetAtTime(.0001,ctx.currentTime,.005);
  for(const s of sources)try{s.stop(stop)}catch{}
 }
 // Use the same motif for the large model and its shorter badge cue.
 const glassNotes=[
  [622,932,1244],[415,622,831],[659,831,988,1318,1661],[440,1318,1760,2217,880],[494,370,294,247],
  [587,880,1175,1760],[196,247,392,494,587,784,988],[659,784,988,1318,1568,1976],
  [554,831,1109,1397,1661,2217],[277,415,554,698,831,1109,1661]
 ][level-11];
 // A shorter second score, triggered only once the badge is in focus.
 if(badgeSeconds){
  const tap=(at,pitch,pan=0)=>click(at*duration,pitch,.94,pan);
  const chime=(at,pitch,len=.62,pan=0)=>{
   note(at*duration,len,pitch*1.006,pitch,.109,'sine',.003,pan);
   note(at*duration,len*.54,pitch*2.7,pitch*2.7,.03,'sine',.004,pan)
  };
  if(level>10&&level<=introBeats.length){
   introBeats[level-1].forEach((t,j)=>chime(t,glassNotes[j],.44,.39*Math.cos(2*j)));
   sweep(.17,.79,910,5220,.076)
  }
  switch(level){
   case 1:
    sweep(.1,.45,1710,170,.15);
    sweep(.36,.63,89,44,.12,'triangle');
    sweep(.57,.74,395,1186,.11,'sine',.44);break;
   case 2:
    sweep(.09,.43,345,2266,.22);
    for(const [j,t] of [.57,.76].entries()){
     const pan=j?.53:-.53;sweep(t-.16,t,782,3500,.25,'air',pan);
     tap(t,405+j*242,pan);note(t*duration,.16,158,78,.23,'triangle')
    }break;
   case 3:
    for(let i=0;i<2;i++){
     const a=.1+i*.17;sweep(a,a+.26,760,5910,.21,'air',i?.49:-.49)
    }
    sweep(.33,.86,425,876,.067,'sine');chime(.77,880);break;
   case 4:
    sweep(.21,.56,1367,239,.12,'sine');
    tap(.55,791,-.2);tap(.62,1140,.2);note(.55*duration,.21,133,61,.19);break;
   case 5:
    sweep(.08,.68,315,1270,.098,'sine');
    for(let i=0;i<8;i++)tap(.48+i*.035,660+54*i,Math.sin(i)*.54);break;
   case 6:
    sweep(.09,.4,280,1060,.19);tap(.43,370);
    note(duration*.61,.32,202,59,.26);tap(.61,880);chime(.72,1108.73);break;
   case 7:
    sweep(.08,.82,297,3552,.23);
    for(let i=0;i<6;i++)sweep(.26+i*.091,.37+i*.091,248+i*97,690+i*214,.098,'sine',i%2?.54:-.54);
    break;
   case 8:
    sweep(.08,.61,93,371,.11,'triangle');sweep(.27,.75,234,7140,.25);
    for(const [i,f] of [392,587,784].entries())chime(.54+i*.08,f,.57);break;
   case 9:
    sweep(.07,.82,876,13733,.14);
    for(const [i,f] of [659,988,1319,1976].entries())chime(.22+i*.147,f,.71,i*.33-.5);
    break;
   case 10:
    for(const [i,f] of [554,831,1109,1397,1661,2217].entries())chime(.19+i*.109,f,1.05,Math.cos(i*2.1)*.52);
    chime(.69,277.18,1.23);sweep(.15,.83,1760,7300,.129);break
  }
  return silence
 }
 if(level>10&&level<=introBeats.length){
  switch(level){
   case 11:sweep(.04,.44,3880,1100,.095);sweep(.52,.87,1760,3650,.052,'sine');break;
   case 12:sweep(.085,.856,245,1430,.098,'sine');break;
   case 13:sweep(.09,.87,910,6740,.109);break;
   case 14:
    sweep(.07,.46,317,1780,.129);
    for(let i=0;i<9;i++)click((reverse?.56-.029*i:.44+.029*i)*duration,1568+i*107,.41,Math.sin(i)*.56);
    break;
   case 15:sweep(.21,.82,4120,640,.118);break;
   case 16:sweep(.06,.68,1410,6900,.087);break;
   case 17:
    // Ignition, falling embers, then the four passes of the cloth.
    sweep(.05,.4,130,570,.33);sweep(.22,.54,1200,164,.29);
    for(let i=0;i<4;i++)sweep(.541+.097*i,.638+.097*i,2100,760,.17,'air',i%2?.38:-.38);
    break;
   case 18:sweep(.05,.73,843,2980,.082);sweep(.45,.94,810,4220,.06);break;
   case 19:sweep(.13,.57,1086,6890,.09);sweep(.53,.87,1760,8240,.08);break;
   case 20:
    sweep(.08,.31,182,655,.093,'triangle');
    sweep(.44,.8,1730,6711,.11);
    for(const f of [277,415,698])note((reverse?.26:.74)*duration,1.2,f,f,.064,'sine',.04);
    break
  }
  introBeats[level-1].forEach((at,j)=>{
   const t=(reverse?1-at:at)*duration,f=glassNotes[j],pan=.4*Math.cos(j*pi);
   const vol=level===17&&j<6?.047:.107;
   note(t,level===20?1.26:.84,f*1.008,f,vol,'sine',.006,pan);
   note(t,.49,f*2.7,f*2.7,vol*.23,'sine',.005,pan)
  });
  return silence
 }
 if(action){
  const times=cue[action],first=times[0],last=times.at(-1),start=Math.max(0,first-.174);
  const pitch=[0,507,241,1291,392,874,634,446,1114,795][i];
  const pan=level%2?.42:-.42;
  sweep(start,Math.min(.96,last+.111),.87*pitch,pitch*3.7,.161,'air',pan);
  if(routes[action]){
   sweep(.17,.811,pitch*.45,pitch*1.41,.054,'sine',-pan);
   if(i===1||i===2||i===7)for(let j=0;j<5;j++)sweep(.161+j*.084,.267+j*.084,pitch*(1+.143*j),pitch*2.88,.063,'sine',.51*Math.sin(j*2.3))
  }else if(i===6||i===5){
   for(let j=0;j<7;j++)click((reverse?1-last+j*.022:first+j*.022)*duration,pitch+j*55,.312,pan);
   sweep(start,last,pitch*.193,pitch*.693,.039,'triangle')
  }else if(i===3||i===8||i===9){
   for(let j=0;j<3;j++)sweep(.191+.106*j,.413+.1*j,pitch*(1+.5*j),pitch*(1.121+.5*j),.051,'sine',-pan)
  }else sweep(start,last,pitch*.463,pitch*1.842,.076,'sine')
 }else switch(level){
 case 1:
  // A soft drip rings out against the paper rustle.
  sweep(.439,.511,514,1139,.067,'sine',.24);
  sweep(.065,.397,580,2070,.07,'air',-.24);
  sweep(.389,.766,2144,681,.055,'air',.19);
  break;
 case 2:
  sweep(.103,.395,510,2600,.083,'air',-.3);
  for(const [t,p] of [[firstPatch,-.4],[secondPatch,.4]]){
   sweep(t-.141,t,876,5297,.23,'air',p);sweep(t-.008,t+.065,194,61,.19,'sine',p)
  }
  break;
 case 3:
  for(const [t,p] of [[.304,-.4],[.476,.44]]){
   sweep(t,t+.264,571,5405,.234,'air',p);
   for(let j=0;j<12;j++)sweep(t+.013*j,t+.013*j+.021,711+j*280,1790,.292,'air',p);
   sweep(t+.037,t+.203,210,693,.068,'triangle',p)
  }
  break;
 case 4:
  sweep(.068,.593,2918,183,.2,'air',-.22);
  sweep(.569,.68,356,72,.25,'sine');
  for(const [t,f] of [[.586,918],[.604,1304],[.732,789]])click((reverse?1-t:t)*duration,f,1.08);
  break;
 case 5:
  sweep(.111,.614,2990,660,.186,'air',.39);
  sweep(.312,.549,1201,547,.048,'sine',.216);
  sweep(.451,.667,3645,221,.171);sweep(.624,.757,873,126,.107,'triangle');
  break;
 case 6:
  sweep(.051,.432,397,2437,.242,'air',-.48);sweep(.166,.418,343,94,.092,'triangle',-.29);
  sweep(.48,.83,1762,4611,.176,'air');sweep(.584,.823,496,1208,.047,'sine');
  break;
 case 7:
  for(let j=0;j<7;j++){
   const t=.116+.089*j;
   sweep(t,t+.177,412+j*56,2336,.192,'air',.42);
   sweep(t+.026,t+.089,4617,860,.103,'air',.53)
  }
  sweep(.785,.931,2945,372,.146,'air',.64);
  break;
 case 8:
  sweep(.107,.744,98,392,.091,'sine');sweep(.218,.804,287,2787,.192);
  for(let j=0;j<4;j++)sweep(.319+j*.088,.464+j*.088,254+j*169,557+j*183,.079,'sine',.31*Math.cos(j*2.7));
  break;
 case 9:
  sweep(.152,.775,695,9140,.167,'air',-.3);
  for(const [j,f] of [739.99,987.77,1479.98,1975.53,2217.46,2959.96].entries()){
   const t=.221+j*.092;sweep(t,t+.174,f*.834,f,.065,'sine',.53*Math.cos(j*2.61))
  }
  break;
 case 10:
  sweep(.133,.793,336,3000,.168);sweep(.145,.65,136,281,.067,'sine');
  for(const [j,f] of [659.26,987.77,1318.51,1661.22].entries()){
   const t=introBeats[9][j],at=(reverse?1-t:t)*duration;
   for(const [n,ratio] of [1,2.7,4.35].entries())note(at,1.45-.31*n,f*ratio*1.003,f*ratio,.123/(n+1),'sine',.003,.37*Math.cos(j*2.21))
  }
  break
 }
 const beats=action?cue[action]:introBeats[level-1];
 const events=reverse?[...beats].reverse().map(t=>1-t):beats;
 const last=events.at(-1)*duration;
 for(const [j,event] of events.entries()){
  const t=event*duration;
  if(!action){
   if(level===6&&j===0)note(t,.276,202,79,.24);
   if(level===2||level===5||level===6||level===8)click(t,[0,0,313,0,0,774,461,0,341][level]+j*132,.596);
   if(level===9)note(t,.733,1318.5*(1+j),1318.5*(1+j),.086);
   continue
  }
  const f=[0,387,255,901,534,672,495,347,886,798][i]*(1+.027*i+.137*j);
  note(t,.241,k===8?541:137,61,k===8?.064:.214);
  note(t,.122,2210,525,.157,'air',.002);
  click(t,f*2.15,.84);
  const ring=[.27,.234,.365,.21,.33,.23,.157,.29,.12,.537][k];
  [1,2.38,4.19].forEach((ratio,n)=>note(t,ring*(1.16-.17*n),f*ratio,f*ratio*.938,.16/(n+1),'sine',.002));
  if(k===5||k===7)click(t+.038,f*3.1,.64);
  if(k===4&&j===1)note(t,.33,136,35,.23);
  if(k===6)note(t+.031,.154,480,1043,.088)
 }
 if(!reverse&&(level>=10||level===8||level===3)){
  const base=329.628*Math.pow(2,[0,0,3,5,7,12,0,3,7,12][k]/12);
  const chord=k===9?[0,4,7,12,16,19]:k===7?[0,7,14,19]:[0,7,12];
  chord.forEach((semi,n)=>{
   const at=last+.105+n*.076,hz=base*Math.pow(2,semi/12);
   note(at,.88,hz,hz,.077,'sine',.006);
   note(at,.445,hz*2.003,hz*2,.023,'sine',.002)
  });
  if(k===9)note(last+.082,1.19,164.81,164.81,.135,'triangle',.026)
 }
 return silence
}
// One native buffer on Retina, including the first visible frame. On lower
// density displays only the extra samples above native are discretionary.
function cupResolution(width,dpr,limited,size){
 const ceiling=limited?1080:1440;
 const native=Math.min(ceiling,Math.ceil(width*Math.max(1,dpr)));
 const still=size||Math.min(ceiling,Math.max(640,Math.ceil(width*1.48),native));
 const floor=Math.min(still,Math.max(352,native));
 const motion=[floor,Math.ceil((floor+still)/2),still];
 return {still,motion,first:floor===still?0:floor}
}
function attach(canvas,{onEnd=()=>{},size,ratio=1,progress=null,quiet=false,pool=null}={}){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const limited=navigator.hardwareConcurrency<=4||navigator.deviceMemory<=4;
 let width=canvas.clientWidth,dpr=devicePixelRatio;
 let resolution=cupResolution(width,dpr,limited,size);
 let pixels=resolution.still;
 const saved=pool?.take();
 let scene;
 let firstSize=0,detailFrame=0,detailTimer=0;
 if(saved&&(saved.pressed||saved.pixels===pixels)&&saved.ratio===ratio&&!saved.scene.lost()){
  if(saved.pressed){
   saved.canvas.setAttribute('aria-label',canvas.getAttribute('aria-label')||'');
   saved.scene.fit(pixels);
   if(width>0&&!size&&!reduced.matches)firstSize=resolution.first
  }
  canvas.replaceWith(saved.canvas);
  canvas=saved.canvas;scene=saved.scene
 }else{
  saved?.scene.destroy();
  // Only for the first visible frame of a cold interactive viewer. Keep
  // thumbnails, the level editor and warm reopens at their requested size.
  if(pool&&width>0&&!size&&!reduced.matches)firstSize=resolution.first;
  // Allocate the first buffer at its actual draw size. Creating the full
  // buffer and immediately resizing it stalls some software GL drivers.
  const retain=!!pool&&pixels<=820&&!(navigator.deviceMemory<=2||navigator.hardwareConcurrency<=2)&&!navigator.connection?.saveData;
  scene=create(canvas,pixels,false,ratio,null,pool?.materials?.(),!!pool&&width>0&&pixels>=width*1.8,firstSize||pixels,retain)
 }
 let value=0,head=0,spin=0,raf=0,grip,stopAudio,dead=false;
 // Display only. The XP ledger and the thresholds stay in the application.
 let displayed=-1,previewFill=-1,turn=null,touchFrame=0,pull=0,sway=null;
 function amount(at){
  if(!progress)return previewFill;
  const {start,next,xp,level}=progress;
  const fraction=next===null?1:clamp((xp-start)/(next-start));
  if(level===1)return fraction;
  // Completed cups stay full. The last change reveals the new cup's own
  // progress, and traversing the same poses in reverse restores the fill.
  return mix(1,fraction,ramp(at,level-.81,level-.05))
 }
 // Sample only automatic level and fill transitions. Keep the chosen
 // budget for this viewer, with a much longer recovery than downgrade.
 // Every still, including the reduced-motion path, uses the original size.
 // Ignore isolated misses, allocation spikes and the gap between two plays.
 // Recovery requires a sustained run of fast frames, not one quick sample.
 let quality=1,slow=0,fast=0,lastPaint;
 function movingSize(now){
  const elapsed=now-lastPaint;
  lastPaint=now;
  if(!document.hidden&&elapsed>0&&elapsed<1000){
   slow=elapsed>34?slow+1:0;
   fast=elapsed<21?fast+1:0;
   if(slow>=3&&quality>0){quality--;slow=fast=0;lastPaint=undefined}
   if(fast>=48&&quality<resolution.motion.length-1){quality++;fast=0;lastPaint=undefined}
  }else{fast=slow=0}
  return resolution.motion[quality]
 }
 function paint(t,angle,quick,fill,slosh=0,pour=0){
  displayed=fill;
  const now=performance.now();
  if(!quick){lastPaint=undefined;slow=fast=0}
  scene.render(t,angle,typeof quick==='number'?quick:quick&&movingSize(now),fill,slosh,pull,glint(now),false,pour)
 }
 function cancelDetail(){
  cancelAnimationFrame(detailFrame);clearTimeout(detailTimer);detailFrame=detailTimer=0
 }
 function stop(){
  lastPaint=undefined;slow=fast=0;
  cancelDetail();
  cancelAnimationFrame(touchFrame);touchFrame=0;turn=null;pull=0;sway=null;
  cancelAnimationFrame(raf);raf=0;stopAudio?.();stopAudio=null;grip=null
 }
 function play(level,animate=true,reverse=false,opening=null,initialFill=null){
  stop();
  const first=firstSize&&!reduced.matches?firstSize:false;
  firstSize=0;
  const moving=animate&&!reduced.matches;
  if(moving&&!quiet)unlock();
  const startAngle=Math.atan2(Math.sin(spin),Math.cos(spin));
  // A tap on another early level can interrupt a repair or a paint pass.
  // Seek from the exact visible pose. Give the last step its full timing.
  const seek=moving&&value>0&&value<=introBeats.length&&level<=introBeats.length&&value!==level;
  const from=seek?head:level+(reverse?1:-1);
  value=level;
  if(!moving){
   scene.set(level);paint(1,0,first,amount(level));head=level;spin=0;
   if(first){
    // Let the first pose reach the compositor before requesting extra
    // samples. A drag, a new level or backgrounding owns the next draw.
    function refine(){
     detailFrame=0;
     detailTimer=setTimeout(()=>{
      detailTimer=0;
      if(dead||document.hidden||!canvas.isConnected||canvas.closest('dialog.closing')||grip?.moved||turn||touchFrame)return;
      paint(1,spin,false,amount(level))
     },95)
    }
    detailFrame=requestAnimationFrame(()=>{detailFrame=requestAnimationFrame(refine)})
   }
   return
  }
  reverse=from>level;
  const step=reverse?level+1:level;
  const lead=Math.max(0,Math.abs(from-level)-1);
  const approach=lead*.309;
  const contact=from+(reverse?-lead:lead);
  const duration=seconds(step)*Math.abs(contact-level);
  function draw(at,angle,quick=false){
   const key=at===level?level:Math.abs(at-level)<=1?step:Math.max(1,Math.ceil(at));
   head=at;spin=angle;
   const fill=amount(at);
   const current=initialFill===null?fill:mix(initialFill,fill,ramp(at,level-1,level-.82));
   scene.set(key);paint(at-key+1,angle,quick,current)
  }
  // A fast second level tap starts at the last submitted pose. Rebuilding
  // it at full resolution would block input before the first moving frame.
  if(!seek)draw(from,startAngle,first||movingSize(performance.now()));
  // Keep the first frame in place until the dialog has finished opening.
  // Start the soundtrack only after the first pose has reached the screen.
  // Shader compilation or a slow GPU must not skip the short flight of
  // either patch. Dispatch the repair sounds against the displayed poses.
  const cues=step===2||step>10?[]:null;
  let age=0,last,started=false,ready=false;
  function frame(t){
   if(opening&&(opening.pending||opening.playState==='running')){
    raf=requestAnimationFrame(frame);return
   }
   if(!ready){ready=true;raf=requestAnimationFrame(frame);return}
   const delta=Math.max(0,t-(last??t));
   last=t;
   // Protect the short patch flights. For later cups a slow GPU should
   // spend its limited frames on the actual contacts, not stretch a
   // two-second reveal to seven seconds or reduce the drawing buffer.
   if(step>10&&delta>90){
    const target=age+Math.min(delta,240)*.001;
    let end=target;
    for(const beat of introBeats[step-1]||[]){
     const hit=approach+seconds(step)*(step-1+beat-contact)*(reverse?-1:1);
     if(hit>=approach&&hit>age+.045&&hit<end)end=hit
    }
    age=end
   }else age+=(cues?Math.min(delta,90):delta)*.001;
   if(age>=approach+duration){
    raf=0;draw(level,0);onEnd(level,reverse);return
   }
   if(!started&&age>=approach){
    started=true;
    if(!quiet&&audio&&!muted&&duration>seconds(step)*.91){
     stopAudio=score(audio,noise,step,reverse,0,cues);
     cues?.sort((a,b)=>a.at-b.at)
    }
   }
   const at=age<approach?mix(from,contact,age/approach):mix(contact,level,(age-approach)/duration);
   if(delta>0)draw(at,startAngle*(1-ramp(age,0,.52)),true);
   while(stopAudio&&cues?.length&&cues[0].at<=age-approach+.018){
    const cue=cues.shift();cue.play(Math.max(0,approach+cue.at-age))
   }
   raf=requestAnimationFrame(frame)
  }
  raf=requestAnimationFrame(frame)
 }
 // Only the inline demo changes XP with the viewer still mounted. Keep
 // the current height when another tap interrupts a pour.
 function update(next){
  const previous=value;
  progress=next;
  if(!previous||next.level!==previous||reduced.matches||document.hidden){
   const promote=previous>0&&next.level===previous+1&&!document.hidden;
   play(next.level,promote,false,null,promote?displayed:null);return
  }
  changeFill(amount(value))
 }
 // The sample viewer has no player progress. Its fill control cannot
 // override the real level or write to the XP ledger.
 function preview(fraction){
  if(progress||!Number.isFinite(fraction))return;
  previewFill=clamp(fraction);
  if(value)changeFill(previewFill)
 }
 function changeFill(to){
  const from=Math.max(0,displayed);
  if(raf&&head!==value)return;
  stop();
  if(from===to||reduced.matches||document.hidden){paint(1,spin,false,to);return}
  let start;
  function pour(now){
   start??=now;
   const t=clamp((now-start)/680);
   const slosh=Math.min(.12,Math.abs(to-from)*.42)*Math.sin(4*pi*t)*(1-t)**2;
   const feed=value===1&&to>from?ramp(t,0,.14)*(1-ramp(t,.81,1)):0;
   paint(1,spin,t<1,mix(from,to,ramp(t,0,.81)),slosh,feed);
   raf=t<1?requestAnimationFrame(pour):0
  }
  raf=requestAnimationFrame(pour)
 }
 function settle(){if(raf||grip||touchFrame||detailFrame||detailTimer)play(value,false)}
 // The emblem stays silver at rest. Only a change of yaw lights the glint.
 function glint(now){
  if(!turn)return 0;
  return mix(turn.from,1,ramp(now-turn.start,0,100))*(1-ramp(now-turn.last,70,620))
 }
 function touch(now){
  touchFrame=0;
  if(turn&&now-turn.last>=620)turn=null;
  // During direct manipulation, keep the same backing store as at rest.
  // Input is already coalesced to one draw per animation frame. A slow
  // pointer sample must never lower resolution or resize the GL buffer.
  const elapsed=sway?Math.max(0,now-sway.time):0;
  if(elapsed>=690||reduced.matches)sway=null;
  const tilt=sway?sway.force*Math.cos(elapsed*.014)*Math.exp(-elapsed*.006):0;
  paint(1,spin,false,amount(value),tilt);
  if(turn||sway)touchFrame=requestAnimationFrame(touch)
 }
 function down(e){
  if(raf||grip||!e.isPrimary||e.button!==0||document.hidden)return;
  const box=canvas.getBoundingClientRect();
  const x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height;
  const bend=value>=17&&y<.24&&Math.abs(x-.5)<.225;
  cancelAnimationFrame(touchFrame);touchFrame=0;
  grip={id:e.pointerId,x:e.clientX,y:e.clientY,angle:spin,bend,width:box.width};canvas.setPointerCapture(e.pointerId);
  pull=bend?-.29:0;
  if(bend||turn||sway)touchFrame=requestAnimationFrame(touch)
 }
 function move(e){
  if(!grip||!e.isPrimary||e.pointerId!==grip.id)return;
  const samples=e.getCoalescedEvents?.();
  if(samples?.length)e=samples[samples.length-1];
  const dx=e.clientX-grip.x;
  if(grip.bend){
   const displacement=e.clientY-grip.y+.42*dx*Math.cos(spin-.546);
   pull=Math.min(.38,Math.max(-.85,-.29+4.8*displacement/grip.width))
  }else{
   const angle=grip.angle+dx*tau/grip.width;
   if(angle===spin)return;
   if(value<=3&&!reduced.matches){
    const time=performance.now();
    const previous=sway?sway.force*Math.exp(-(time-sway.time)*.012):0;
    sway={time,force:Math.max(-.105,Math.min(.105,previous+.18*(spin-angle)))}
   }
   spin=angle;
   if(value>=16&&!reduced.matches){
    const now=performance.now();
    if(!turn||now-turn.last>100)turn={start:now,from:glint(now)};
    turn.last=now
   }
  }
  cancelDetail();grip.moved=true;
  if(!touchFrame)touchFrame=requestAnimationFrame(touch)
 }
 function up(e){
  if(!grip||e.pointerId!==grip.id)return;
  const changed=grip.moved||grip.bend||turn||sway;
  grip=null;cancelAnimationFrame(touchFrame);touchFrame=0;
  if(!changed||document.hidden)return;
  if(!pull||reduced.matches){
   pull=0;
   if(!touchFrame)touchFrame=requestAnimationFrame(touch);
   return
  }
  const start=performance.now(),from=pull;
  function spring(now){
   const age=Math.max(0,now-start)/1000;
   if(age>.67){pull=0;touch(now);return}
   pull=from*Math.exp(-7.3*age)*(Math.cos(16*age)+.45625*Math.sin(16*age));
   paint(1,spin,false,amount(value));touchFrame=requestAnimationFrame(spring)
  }
  touchFrame=requestAnimationFrame(spring)
 }
 const listeners=new AbortController(),opt={signal:listeners.signal};
 canvas.addEventListener('pointerdown',down,opt);canvas.addEventListener('pointermove',move,opt);
 canvas.addEventListener('pointercancel',up,opt);
 canvas.addEventListener('lostpointercapture',up,opt);
 reduced.addEventListener('change',settle,opt);
 // The dialog controls its canvas through CSS. Watch the live element (it
 // may have come from the pool), never the intrinsic width of an editor.
 let observer,density;
 function watchDensity(){
  density?.removeEventListener('change',fit);
  density=matchMedia('(resolution: '+devicePixelRatio+'dppx)');
  density.addEventListener('change',fit,opt)
 }
 function fit(){
  if(dead||!canvas.isConnected||scene.lost())return;
  const next=canvas.clientWidth;
  if(!next||next===width&&dpr===devicePixelRatio)return;
  if(dpr!==devicePixelRatio)watchDensity();
  width=next;dpr=devicePixelRatio;
  resolution=cupResolution(width,dpr,limited);
  lastPaint=undefined;slow=fast=0;
  if(pixels===resolution.still)return;
  pixels=resolution.still;scene.fit(pixels);
  // A playing sequence owns the next draw. An idle canvas needs an
  // explicit repaint, retaining its angle and exact displayed liquid level.
  if(value&&!raf&&!document.hidden){
   cancelDetail();paint(1,spin,false,displayed)
  }
 }
 if(pool&&!size){
  if(typeof ResizeObserver!=='undefined'){
   observer=new ResizeObserver(fit);observer.observe(canvas)
  }
  window.addEventListener('resize',fit,opt);
  watchDensity()
 }
 let suspended=false;
 function suspend(){
  suspended=!!value;stop()
 }
 function resume(){
  if(!suspended||document.hidden||dead||!value||!canvas.isConnected||scene.lost())return;
  suspended=false;play(value,false)
 }
 document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume(),opt);
 window.addEventListener('pagehide',suspend,opt);
 window.addEventListener('pageshow',resume,opt);
 document.addEventListener('freeze',suspend,opt);
 document.addEventListener('resume',resume,opt);
 function toggle(){
  muted=!muted;
  try{localStorage.setItem('udtl-cup-muted',muted?'1':'0')}catch{}
  stopAudio?.();stopAudio=null;
  if(!muted)unlock()
  return !muted
 }
 function destroy(){
  if(dead)return;
  dead=true;stop();observer?.disconnect();listeners.abort();
  // Keep only GPU resources for a quick reopen. Interaction, sounds, XP
  // and playback callbacks belong to the session that just ended.
  if(pool&&!scene.lost()){
   canvas.remove();pool.put({canvas,scene,pixels,ratio})
  }else scene.destroy()
 }
 function repaint(){
  if(!dead&&value&&!raf&&!touchFrame&&!scene.lost()&&canvas.isConnected)
   paint(1,spin,false,displayed)
 }
 return {play,update,preview,destroy,toggle,repaint,get audible(){return !muted},get playing(){return !!raf}}
}
// The badge plays after the interactive session has ended.
function badgeSound(n,duration){
 if(audio&&!muted)return score(audio,noise,n,false,duration)
}
return {create,attach,prepare,prime,seconds,score,badgeSound,unlock}
})();
