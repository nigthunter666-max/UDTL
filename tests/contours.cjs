// Feed known geometry and deliberately imperfect scores to the real worker.
// Image quality checks stay independent of model and browser variability.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const worker=fs.readFileSync(require.resolve('../studio/v1/processor.js'),'utf8');
const api=vm.compileFunction(worker+'\nreturn {focusMap,enhance}', ['self'])({});
const N=320;
function sample(slope,colour){
 const scores=new Float32Array(N*N),pixels=new Uint8ClampedArray(N*N*4);
 const center=y=>159.5+slope*(y-129);
 const index=(x,y)=>y*N+Math.round(x);
 const red=colour==='red',neutral=colour==='grey';
 for(let y=0;y<N;y++){
  const radius=y<22||y>237?39:45;
  for(let x=0;x<N;x++){
   const i=index(x,y),dx=x-center(y);
   const body=Math.abs(dx)<radius&&y>=6&&y<252;
   const dent=dx< -37&&y>=75&&y<101||dx>37&&y>=124&&y<145;
   const finger=dx>=42&&dx<78&&y>=178&&y<217;
   scores[i]=(body&&!dent||finger) ? .99 : 0;
   // Alternating details on both label and background.
   const v=((x>>1)&1)*36;
   const grey=(y<110?100:150)+v;
   const label=neutral?[56+v,56+v,56+v]:red?[105+v,25+v,25+v]:[25+v,25+v,105+v];
   pixels.set([...(body?label:[grey,grey,grey]),255],i*4)
  }
 }
 const map=api.focusMap(scores,pixels,pixels,N,N);
 for(const y of [81,137,191]){
  for(const sign of [-1,1])assert.ok(map[index(center(y)+sign*41,y)]>.75,'edge of label')
 }
 assert.ok(map[index(center(195)+58,195)]<.12,'attached background should be soft');
 assert.ok(map[index(center(12)+47,12)]<.1,'rounded top');
 const frame=api.enhance(scores,pixels,pixels.slice(),N,N);
 const rgb=(x,y)=>Array.from(frame.subarray(4*index(x,y),4*index(x,y)+3));
 const bg=rgb(24,160),label=rgb(156,129);
 if(neutral)assert.ok(Math.abs(bg[0]-bg[2])<2);
 else assert.ok((red?1:-1)*(bg[0]-bg[2])>14,'background hue follows the label');
 assert.ok(label[1]>pixels[4*index(156,129)+1],'lift dark midtones');
 assert.ok(rgb(24,160)[1]-rgb(24,40)[1]>25,'preserve background structure');
 assert.ok(Math.abs(rgb(24,160)[1]-rgb(26,160)[1])<4,'soften texture behind drink');
 assert.ok(rgb(158,129)[1]-label[1]>30,'keep label detail');
 for(let i=3;i<frame.length;i+=4)assert.equal(frame[i],255)
}
sample(-.31,'red');sample(0,'grey');sample(.224,'blue');
const empty=new Float32Array(N*N),px=new Uint8ClampedArray(N*N*4);
const fallback=api.focusMap(empty,px,px,N,N);
assert.ok(fallback[160*N+160]>.95&&fallback[0]<.15);
const badge=empty.slice();
for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(Math.hypot(x-160,y-160)<53)badge[y*N+x]=1;
const wide=api.focusMap(badge,px,px,N,N);
assert.ok(wide[25*N+150]>.95&&wide[290*N+160]>.95,'do not isolate a logo');
console.log('PASS tilted edges, attached fingers, opaque frame, light, detail, selective blur, colour and fallback');
