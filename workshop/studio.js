// Real-time cup workshop. World units: the tabletop is y=0, the front is +z.
const cupStudio=(()=>{
'use strict';
const T=globalThis.THREE,pi=Math.PI,tau=2*pi;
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
  float top=.109+.782*drink.x;
  float depth=length(L.xz);
  float bend=dot(L.xz,ray.xz)/max(.3,depth);
  float wave=drink.y*L.x/heightOfCup;
  float line=U.y-top-wave;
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
   vec3 paper=mix(vec3(.836,.656,.442),vec3(.994,.871,.666),U.y);
   vec3 kraftPaper=texture2D(kraft,U).rgb;
   c=mix(paper,pow(kraftPaper,vec3(.45455)),soil*.86);
   float grain=texture2D(kraft,U*vec2(1.,.98)).g;
   c+=.071*(grain-.31);
   // The torn outer sheet exposes the dark liner. A capillary halo
   // travels further into the paper than the reflective surface film.
   float a=xy.x, y=xy.y;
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
   float stripeEdge=fract(.729-U.x+.018*(U.y-.5)+.003*cos(12.*U.y));
   float dye=smoothstep(-.009,.009,blue*1.02-.01-stripeEdge);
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
   vec2 logoUv=vec2(.5+xy.x/(1.217+.04*grow+.34*polish),
                    .5+(U.y-.546+.028*polish)*(1.725+.244*grow-.175*polish));
   // CanvasTexture already clamps at the edge. Keep UV derivatives intact
   // for anisotropic filtering outside the logo (WebKit can return NaNs).
   vec4 mark=texture2D(emblem,logoUv);
   float curl=logoUv.x+.1*abs(logoUv.y-.53)-badge*1.31+.096;
   float spread=1.-smoothstep(-.005,.005,curl);
   float alpha=mark.a*spread*(gl_FrontFacing?1.:0.);

   float wet=smoothstep(-.073,.073,glossLogo*1.51-.25-logoUv.x+.048*sin(logoUv.y*7.));
   float etch=smoothstep(-.122,.122,crystal*1.49-.246-U.y+.038*cos(xy.x*8.));
   vec3 sticker=brandInk(mark,logoUv);
   sticker+=.31*exp(-51.*abs(curl+.053))-.271*exp(-88.*abs(curl+.009));
   c=mix(c,sticker,alpha);
   shine=mix(shine,.293,alpha);
   float shadow=texture2D(emblem,logoUv+vec2(-.004,.012)).a;
   if(gl_FrontFacing)ao*=1.-.294*spread*max(.0,shadow-alpha);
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
   vec3 chrome=mirror(r,facing,U.y);
   float stroke=mark.r+mark.g*(1.-mark.r);
   float emboss=texture2D(emblem,logoUv+vec2(.005,.007)).r;
   col=mix(col,vec3(.218)+.967*chrome,alpha*stroke*wet);
   col+=vec3(.56,.64,.78)*alpha*wet*max(0.,mark.r-emboss);
   col+=dye*(1.-dye)*vec3(.077,.601,.728)*(1.-alpha);
   vec3 glass=cutGlass(n,e,r,facing,U.y,xy.x);
   float radius=length(logoUv-.5);
   // Raised foil rim and a satin reflection that follows the stamp.
   float brass=exp(-101.*abs(radius-.437))+.7*exp(-139.*abs(radius-.481));
   vec3 gold=vec3(1.,.72,.298)*(.76+.33*cos(11.*r.x)+.29*white)+.22*wide;
   col=mix(col,mix(gold,chrome,glossLogo),brass*alpha*(1.-.56*dye));
   col+=alpha*(1.-stroke)*vec3(.059,.134,.21)*pow(.5+.5*cos(6.*logoUv.y+3.*r.x),4.);
   col+=vec3(.8,.85,.67)*alpha*press*exp(-17.*abs(logoUv.x+.34*logoUv.y-.82));
   float centre=1.-smoothstep(.405,.435,radius);
   float engraving=stroke*alpha*centre;
   float groove=texture2D(emblem,logoUv+vec2(-.0038,.0068)).r;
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
   if(drink.x>=0.){
    vec3 measured=infusion(col,n,r,facing,etch,alpha*stroke);
    col=mix(col,measured,1.-crush*(1.-smoothstep(.0,.11,drink.x)*.80));
   }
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
   ao=mix(ao,.98,etch);
   col+=crush*vec3(.74,.477,.194)*(drip*.72+film*.37*glint+.54*soaked*white+
     .76*wick*exp(-65.*abs(runoff-.016))+.73*streak*exp(-68.*abs(overLip-.044)));
   if(!gl_FrontFacing){
    col=mix(c,vec3(.035,.388,.485),polish);
    // Intersect the eye ray with the free surface inside the cup. Using
    // the back wall as the mask keeps the drink inside every folded edge.
    vec3 ray=normalize(localEye);
    float top=heightOfCup*(.109+.782*drink.x)*(1.-.437*crush);
    float rise=top+drink.y*L.x-L.y;
    if(drink.x>0.&&rise>0.&&grow<.01&&crush<.005){
     vec3 hit=L+ray*(rise/max(.001,ray.y-drink.y*ray.x));
     float caustic=exp(-62.*abs(rise-.026));
     vec3 tea=mix(vec3(.78,.263,.015),vec3(1.,.681,.136),.51+.376*sin(3.*hit.x-.8*hit.z));
     col=tea+vec3(.413,.628,.362)*(caustic+.66*exp(-76.*abs(hit.z+.55+.054*cos(10.*hit.x))));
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
   const [r,y,t=0,bend=0,x=0]=rows[i],c=Math.cos(bend),s=Math.sin(bend);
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
 function bend(amount,faceted=false){
  const rows=[];
  const a=(spec?.[2]??silhouettes[info.i][9])*amount,start=info.pipe==="stub"?.242:.403,span=info.pipe==="stub"?.292:.43;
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
   point(start+span*d,r+(!faceted&&wide?.005+.011*amount:0)*Math.pow(Math.sin(d*pi*8),2))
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
function spiltTea(table){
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
 // Attach the bead to the lower tear before release. After release the
 // angle is frozen and gravity pulls it to the centre of its own ripple.
 const liquid=finish('#d4600c',.97);
 const drop=mesh(table,new T.SphereGeometry(1,24,16),liquid);
 const start=v(.82*Math.sin(.59),1.885*.318,.82*Math.cos(.59));
 crease(start,.5+.59/tau,.318);
 start.z+=.048;
 const turn=drop.rotation.clone();
 return (amount,x,angle)=>{
  const release=.356,land=.439;
  const held=clamp((x-release)/(land-release));
  const time=Math.min(x,release);
  turn.set(0,angle+.38*bump(time,0,.427,.976),-.032*bump(time,.073,.382,.847));
  drop.position.copy(start).applyEuler(turn);
  drop.position.y=mix(drop.position.y,.021,held*held);
  drop.position.z+=.147*held;
  const bead=.051*ramp(x,.09,release)*(1-ramp(x,land,land+.029));
  drop.visible=bead>.001;drop.scale.set(bead,bead*(1.55-.76*held),bead);
  impact.value.set(drop.position.x-pool.position.x,drop.position.z-pool.position.z);
  ripple.value=ramp(x,land,.796);
  pool.visible=amount>0;
  pool.scale.set(amount,Math.sqrt(amount),amount)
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
function paperCup(root,thumb,backdrop){
 // One shared wall, lip and lid. No spare printed body behind the glass.
 const parts={...cupLevels.info(11),form:'cone',cap:'milk',pipe:'hook'};
 const main=group(root),lip=group(main),ref=profileFor(parts);
 const roll=round(lip,finish(vanilla),ref.top-.016,-.025,.052,.059);
 const lid=cap(main,parts,ref,2),straw=tube(main,parts,true);
 straw.bend(1);
 const shadow=thumb?null:ground(root);
 const mat=finish('#ffffff',.25,'PAPER');
 const table=group(root),base=stand(table),pool=spiltTea(table);
 add(root,new T.HemisphereLight(0xffefd9,0xc0ad9a,1.71));
 add(root,new T.DirectionalLight(0xffedd7,1.91),-4,5,4);
 const patches=[makePatch(main,-.56,.632,.586,.418,-.24),makePatch(main,.59,.318,.54,.394,.22)];
 const stock=kraftStock();
 const mark=stampMark();
 const relief={value:0},flash={value:0};
 mat.side=T.DoubleSide;
 const uniforms=mat.uniforms;
 for(const key of ['crush','repair','fresh','press','alloy','glimmer','soil','wearAmount','blue','grow','glossLogo','crystal','polish','laser','cobalt','smoke','badge'])uniforms[key]={value:0};
 Object.assign(uniforms,{relief,kraft:{value:stock},emblem:{value:mark},backdrop:{value:backdrop},screen:{value:new T.Vector2()}});
 const normal={H:1.885,top:.989,base:.715,rounding:.105,wall:t=>.715+.274*t+.025*Math.sin(pi*t)};
 const sticker=transferMark(main,mark,normal);
 const large={H:2.49,top:1.147,base:.897,rounding:.158,wall:t=>.897+.25*t+.047*Math.sin(pi*t)};
 const glass={H:2.538,top:1.113,base:.864,rounding:.072,wall:t=>.864+.243*t+.031*ramp(t,.782,.825)-.025*ramp(t,.861,1)};
 const wall=lathe(main,mat,outline(normal),196);
 uniforms.drink={value:new T.Vector2(-1,0)};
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
 const blank=sample(wall);
 sculpt(wall,crease);
 const creased=sample(wall);
 // Let the pressed-out folds retain some of their old shape until the
 // patches come off. Use the same rings for each pose, including reverse.
 restoreShape(wall,blank,blank,0);
 sculpt(wall,(p,u,t)=>{
  const a=tau*u;
  const r=pressedRadius(a,t);
  p.x*=r;p.z*=r;p.y+=.034*t*Math.sin(5*a+.6)
 });
 const mended=sample(wall);
 restoreShape(wall,blank,blank,0);
 sculpt(wall,(p,u,t)=>{
  const r=1+.016*bell(t-.163,.019)+.013*bell(t-.816,.018);
  p.x*=r;p.z*=r
 });
 const smooth=sample(wall);
 wall.reshape(outline(large));
 sculpt(wall,(p,u,t)=>{
  const rib=.023*bell(t-.87,.048)+.017*bell(t-.138,.032);
  const grip=.016*Math.cos(tau*40*u)*ramp(t,.2,.3)*(1-ramp(t,.685,.765));
  p.x*=1+rib+grip;p.z*=1+rib+grip
 });
 const big=sample(wall);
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
 wall.reshape(outline(tumbler));
 sculpt(wall,(p,u,t)=>{
  const panel=.5+.5*Math.cos(12*tau*(u-.5));
  const arch=.539+.106*Math.sqrt(panel);
  const relief=.046*Math.pow(panel,.65)*ramp(t,.051,.118)*(1-ramp(t,arch-.058,arch));
  p.x*=1-relief;p.z*=1-relief
 });
 const polished=sample(wall);
 // Three continuous cuts. Keep the centre under the crystal lettering
 // flush, and do not change the diameter of either mating surface.
 function glassCut(sea){
  wall.reshape(outline(tumbler));
  sculpt(wall,(p,u,t)=>{
   const a=tau*(u-.5),zone=ramp(t,.062,.157)*(1-ramp(t,.948,1));
   const flutes=sea?Math.cos(8*a+1.12*Math.sin(5.1*t)):Math.cos(10*a+5.9*t);
   const relief=(sea?.033:.024)*flutes;
  const shoulder=sea?.049*bell(t-.832,.101):.037*bell(t-.786,.081);
   const bend=sea?-.077*bell(t-.342,.19):-.037*bell(t-.59,.163);
   const seat=ramp(Math.abs(a),.404,.7)+ramp(t,.64,.768);
   const r=1+zone*clamp(seat)*(relief+shoulder+bend);
   p.x*=r;p.z*=r
  });
  return sample(wall)
 }
 const twisted=glassCut(false),marine=glassCut(true);
 const rim=sample(roll);
 sculpt(roll,(p,u)=>{
  const relief=.011*Math.cos(8*tau*u+5);
  p.y+=.034*Math.sin(5*tau*u+.6);p.x*=1-relief;p.z*=1-relief
 });
 const mendedRim=sample(roll);
 restoreShape(roll,rim,rim,0);
 sculpt(roll,(p,u)=>{
  p.x*=normal.top/ref.top;p.z*=normal.top/ref.top;p.y+=normal.H;
  crease(p,u,clamp(p.y/normal.H));p.y-=normal.H;
  p.x*=ref.top/normal.top;p.z*=ref.top/normal.top
 });
 const bentRim=sample(roll);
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
 let lastShape,lastBend=5;
 return (level,t,angle,pixels,ratio,fill,slosh)=>{
  const x=level-1+t;
  const ease=(n,a=.09,b=.796)=>ramp(x,n-1+a,n-1+b);
  const wave=(n,a,b,c)=>bump(x,n-1+a,n-1+b,n-1+c);
  const spring=(n,b)=>wave(n,b-.052,b,b+.084)-.376*wave(n,b,b+.084,b+.19);
  const damage=1-ease(2,.079,.487);
  pool(1-ease(2,.035,.343),x,angle);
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
  const shape=damage>0?[creased,mended,1-damage]:dry<1?[mended,smooth,dry]:
   growth<1?[smooth,big,growth]:glassify<1?[big,cut,glassify]:polish<1?[cut,polished,polish]:
   cobalt<1?[polished,twisted,cobalt]:[twisted,marine,smoke];
  const shapeTime=smoke===1?13:x;
  if(shapeTime!==lastShape){
   restoreShape(wall,...shape);
   if(damage>0)restoreShape(roll,bentRim,mendedRim,1-damage);
   else restoreShape(roll,mendedRim,rim,dry);
   lastShape=shapeTime
  }
  const size=key=>mix(mix(mix(normal[key],large[key],growth),glass[key],glassify),tumbler[key],polish);
  const H=size('H'),width=size('top'),foot=size('base');
  const landed=ease(6,.044,.427),insert=wave(6,.012,.233,.456);
  const rise=.16*landed+.368*insert;
  main.position.y=rise;
  uniforms.drink.value.set(fill,slosh);
  uniforms.heightOfCup.value=H;
  main.rotation.set(0,angle+.38*wave(1,0,.427,.976)-.175*wave(2,.098,.31,.512)+.094*spring(2,firstPatch)-.108*wave(2,secondPatch-.047,secondPatch,1)
   +.306*wave(4,.03,.35,.76)-.22*wave(5,.08,.348,.774)-.267*wave(6,.251,.585,.899)
   +tau*ease(7,.099,.797)+.241*wave(8,.04,.367,.933)-.562*wave(9,.08,.372,.913)
   +.767*wave(10,.129,.421,.884)-.334*wave(10,.437,.748,.998)-.83*wave(11,.04,.272,.535)
   +.565*wave(12,.051,.451,.96)+tau*ease(13,.059,.938)+.366*wave(14,.05,.402,.868)
   -.844*wave(15,.147,.49,.79)+.518*wave(15,.506,.784,.998),
   -.032*wave(1,.073,.382,.847)+.049*spring(2,.477));
  main.scale.y=1-.047*spring(4,.586)-.02*spring(5,.654)+.036*spring(8,.716);
  lip.position.y=H;lip.scale.set(width/ref.top,1,width/ref.top);
  roll.material.uniforms.tint.value.set('#ffeac6').lerp(new T.Color('#ce994f'),soil).lerp(new T.Color('#2683b4'),growth).lerp(new T.Color('#bcf7ff'),glassify).lerp(new T.Color('#17c5d6'),polish).convertLinearToSRGB();
  patches[0](ease(2,.275,firstPatch),ease(3,.306,.656),normal,dry);
  patches[1](ease(2,.547,secondPatch),ease(3,.46,.802),normal,dry);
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
  sticker(ease(6,.318,.537),badge);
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
 [.453,.615,.785,.883],[.216,.535,.86],[.225,.4,.561,.755,.92],[.64,.81],[.274,.515,.723,.93]];
function seconds(level){
 if(level<=introBeats.length)return [2.26,2.88,2.293,1.886,2.09,2.876,2.64,2.58,2.524,3.54,3.12,2.42,3.04,2.46,3.19][level-1];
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
  for(const name of ['label','kraft','emblem'])if(m.uniforms?.[name]?.value)textures.add(m.uniforms[name].value);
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
function create(canvas,size=820,thumb=false,ratio=1,environment=null){
 // r186 requires WebGL 2. Let the viewer show its 2D badge if it is unavailable.
 const options={antialias:true,alpha:true,preserveDrawingBuffer:thumb,powerPreference:'high-performance'};
 const context=T&&canvas.getContext('webgl2',options);
 if(!context)throw Error('WebGL 2 unavailable');
 const renderer=new T.WebGLRenderer({canvas,context,...options});
 renderer.setSize(size,Math.round(size*ratio),false);
 const camera=new T.PerspectiveCamera(Math.atan(Math.tan(13*pi/180)*ratio)*360/pi,1/ratio,.1,80);
 const scene=new T.Scene();
 // The standalone workshop has no app preference and follows the device.
 const palette=typeof udtlTheme==='undefined'?matchMedia('(prefers-color-scheme: dark)'):udtlTheme;
 const background=()=>waveStudio(palette.dark??palette.matches);
 const backdrop=new T.Texture(environment||background());
 backdrop.colorSpace=T.SRGBColorSpace;backdrop.needsUpdate=true;
 if(!thumb)scene.background=backdrop;
 let current,rig,root,spin,lastAngle=0,lastTime,lastFill=-1,lastSlosh=0;
 function updateTheme(){
  backdrop.image=background();backdrop.needsUpdate=true;
  if(current)render(lastTime,lastAngle,false,lastFill,lastSlosh)
 }
 if(!thumb&&!environment)palette.addEventListener('change',updateTheme);
 function set(level){
  if(!Number.isInteger(level)||level<1||level>cupLevels.max)throw RangeError('Level unavailable');
  if(level===current)return;
  if(current<=introBeats.length&&level<=introBeats.length){current=level;return}
  if(root)dispose(root);
  current=level;root=group(scene);
  if(level<=introBeats.length){spin=null;rig=paperCup(root,thumb,backdrop);return}
  const cup=model(root,level,thumb);
  spin=cup.main;
  if(!thumb)rig=workshopShot(root,cup,level);
  stand(root).paint(1,1)
 }
 function render(t=1,angle=0,quick=false,fill=-1,slosh=0){
  lastFill=Number.isFinite(fill)&&fill>=0?clamp(fill):-1;
  lastSlosh=Number.isFinite(slosh)?Math.min(.13,Math.max(-.13,slosh)):0;
  lastAngle=angle;lastTime=t;
  const pixels=quick?Math.min(size,448):size;
  if(canvas.width!==pixels)renderer.setSize(pixels,Math.round(pixels*ratio),false);
  const u=clamp(t),move=thumb?0:bump(u,0,.365,.942);
  let view=thumb?5.136:5.16,target=thumb?1.909:1.978,tilt=.228;
  root.rotation.y=thumb?-.193:-.106;
  if(current<=introBeats.length){
   const x=current-1+u;
   rig(current,u,angle,pixels,ratio,lastFill,lastSlosh);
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
  const dist=view/(2*Math.tan(13*pi/180));
  camera.position.set(0,target+dist*Math.sin(tilt),dist*Math.cos(tilt));
  camera.lookAt(0,target,0);renderer.render(scene,camera)
 }
 function destroy(){palette.removeEventListener('change',updateTheme);dispose(scene);backdrop.dispose();renderer.dispose();renderer.forceContextLoss()}
 return {set,render,destroy}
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
 // A shorter second score, triggered only once the badge is in focus.
 if(badgeSeconds){
  const tap=(at,pitch,pan=0)=>click(at*duration,pitch,.94,pan);
  const chime=(at,pitch,len=.62,pan=0)=>{
   note(at*duration,len,pitch*1.006,pitch,.109,'sine',.003,pan);
   note(at*duration,len*.54,pitch*2.7,pitch*2.7,.03,'sine',.004,pan)
  };
  if(level>10&&level<=introBeats.length){
   introBeats[level-1].forEach((t,j)=>chime(t,440*2**((level-11+4*j)/12),.51,.39*Math.cos(2*j)));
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
  const pitches=[[622,932,1244,1865],[554,831,1109],[659,831,988,1318,1661],[293,440],[659,988,1318,1976]][level-11];
  if(level===11){sweep(.04,.44,3880,1100,.095);sweep(.52,.87,1760,3650,.052,'sine')}
  if(level===12)sweep(.085,.856,245,1430,.098,'sine');
  if(level===13)sweep(.09,.87,910,6740,.109);
  if(level===14)sweep(.145,.595,317,1780,.129);
  if(level===15)sweep(.335,.72,2100,6820,.067);
  introBeats[level-1].forEach((at,j)=>{
   const t=(reverse?1-at:at)*duration,f=pitches[j],pan=.4*Math.cos(j*pi);
   if(level===15)note(t,1.21,.5*f,.5*f,.057,'sine',.003,-pan);
   note(t,level===15?1.32:.84,f*1.008,f,.123,'sine',.006,pan);
   note(t,.59,f*2.7,f*2.7,.027,'sine',.005,pan);
   if(level===14)click(t,f*.71,1.3,pan)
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
function attach(canvas,{onEnd=()=>{},size,ratio=1,progress=null,quiet=false}={}){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const scene=create(canvas,size||Math.min(1080,Math.max(640,Math.ceil(canvas.clientWidth*Math.max(1.48,devicePixelRatio)))),false,ratio);
 let value=0,head=0,spin=0,raf=0,grip,stopAudio,dead=false;
 // Display only. The XP ledger and the thresholds stay in the application.
 let displayed=-1,previewFill=-1;
 function amount(at){
  if(!progress)return previewFill;
  const {start,next,xp,level}=progress;
  const fraction=next===null?1:clamp((xp-start)/(next-start));
  if(level===1)return fraction;
  // Completed cups stay full. The last change reveals the new cup's own
  // progress, and traversing the same poses in reverse restores the fill.
  return mix(1,fraction,ramp(at,level-.81,level-.05))
 }
 function paint(t,angle,quick,fill,slosh=0){
  displayed=fill;
  scene.render(t,angle,quick,fill,slosh)
 }
 function stop(){
  cancelAnimationFrame(raf);raf=0;stopAudio?.();stopAudio=null;grip=null
 }
 function play(level,animate=true,reverse=false,opening=null,initialFill=null){
  stop();
  const moving=animate&&!reduced.matches;
  if(moving&&!quiet)unlock();
  const startAngle=Math.atan2(Math.sin(spin),Math.cos(spin));
  // A tap on another early level can interrupt a repair or a paint pass.
  // Seek from the exact visible pose. Give the last step its full timing.
  const seek=moving&&value>0&&value<=introBeats.length&&level<=introBeats.length&&value!==level;
  const from=seek?head:level+(reverse?1:-1);
  value=level;
  if(!moving){
   scene.set(level);paint(1,0,false,amount(level));head=level;spin=0;return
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
  draw(from,startAngle);
  // Keep the first frame in place until the dialog has finished opening.
  // Start the soundtrack only after the first pose has reached the screen.
  // Shader compilation or a slow GPU must not skip the short flight of
  // either patch. Dispatch the repair sounds against the displayed poses.
  const cues=step===2?[]:null;
  let age=0,last,quick=false,started=false,ready=false;
  function frame(t){
   if(opening&&(opening.pending||opening.playState==='running')){
    raf=requestAnimationFrame(frame);return
   }
   if(!ready){ready=true;raf=requestAnimationFrame(frame);return}
   const delta=Math.max(0,t-(last??t));
   last=t;
   age+=(cues?Math.min(delta,90):delta)*.001;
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
   if(delta>60&&age>.08)quick=true;
   const at=age<approach?mix(from,contact,age/approach):mix(contact,level,(age-approach)/duration);
   if(delta>0)draw(at,startAngle*(1-ramp(age,0,.52)),quick);
   while(cues?.length&&cues[0].at<=age-approach+.018){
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
   paint(1,spin,t<1,mix(from,to,ramp(t,0,.81)),slosh);
   raf=t<1?requestAnimationFrame(pour):0
  }
  raf=requestAnimationFrame(pour)
 }
 function settle(){if(raf)play(value,false)}
 function down(e){
  if(raf||!e.isPrimary)return;
  grip={x:e.clientX,angle:spin};canvas.setPointerCapture(e.pointerId)
 }
 function move(e){
  if(!grip||!e.isPrimary)return;
  spin=grip.angle+(e.clientX-grip.x)*tau/canvas.clientWidth;paint(1,spin,false,amount(value))
 }
 function up(){grip=null}
 const listeners=new AbortController(),opt={signal:listeners.signal};
 canvas.addEventListener('pointerdown',down,opt);canvas.addEventListener('pointermove',move,opt);
 canvas.addEventListener('lostpointercapture',up,opt);
 reduced.addEventListener('change',settle,opt);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)settle()},opt);
 function toggle(){
  muted=!muted;
  try{localStorage.setItem('udtl-cup-muted',muted?'1':'0')}catch{}
  stopAudio?.();
  if(!muted)unlock()
  return !muted
 }
 function destroy(){if(dead)return;dead=true;stop();listeners.abort();scene.destroy()}
 return {play,update,preview,destroy,toggle,get audible(){return !muted},get playing(){return !!raf}}
}
// The badge plays after the WebGL scene has been disposed.
function badgeSound(n,duration){
 if(audio&&!muted)return score(audio,noise,n,false,duration)
}
return {create,attach,seconds,score,badgeSound,unlock}
})();
