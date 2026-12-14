// Feed known geometry and intentionally incorrect neural masks to the worker.
// This isolates postprocessing from changes in model confidence across engines.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const api={self:{}};
vm.runInNewContext(fs.readFileSync(require.resolve('../studio/v1/processor.js'),'utf8'),api);
const N=320,w=960,h=1280;
function sample(slope,neck=false){
 const scores=new Float32Array(N*N);
 const center=y=>159.5+slope*(y-129);
 const radius=y=>neck&&y<65?19:y<22||y>237?44:53;
 function pixels(width,height){
  const rgb=new Uint8ClampedArray(width*height*4);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
   const x=(i+.5)*N/width-.5,y=(j+.5)*N/height-.5;
   const body=Math.abs(x-center(y))<radius(y)&&y>=6&&y<252;
   const k=4*(width*j+i);
   rgb[k]=body?36:178;rgb[k+1]=body?35:124;rgb[k+2]=body?44:91;rgb[k+3]=255
  }
  return rgb
 }
 for(let y=6;y<252;y++){
  // A dent in each side and a connected, high-confidence finger.
  const l=center(y)-radius(y)+(y>=75&&y<101?9:0);
  const r=center(y)+radius(y)-(y>=124&&y<145?8:0)+(y>=178&&y<217?36:0);
  scores.fill(.99,N*y+Math.ceil(l),N*y+Math.ceil(r))
 }
 const rgba=pixels(N,N),frame=pixels(w,h),box=api.subject(scores);
 api.checkOutline(box,rgba,w,h,frame);
 const alpha=api.refine(box,rgba);
 const bounds=api.lightSubject(frame,w,h,alpha,rgba,box);
 function opacity(x,y){
  const px=Math.floor((x+.5)*w/N),py=Math.floor((y+.5)*h/N);
  if(px<bounds.left||px>=bounds.left+bounds.width||py<bounds.top||py>=bounds.top+bounds.height)return 0;
  return frame[4*(py*w+px)+3]
 }
 if(neck){
  assert.equal(box.sides,undefined);
  assert.equal(opacity(center(40)+32,40),0);
  return
 }
 assert.ok(box.sides);
 assert.ok(Math.abs((bounds.left+bounds.width/2)-w/2)<5);
 for(let y=46;y<=211;y++)for(const sign of [-1,1]){
  assert.equal(opacity(center(y)+sign*52,y),255,'body at '+[slope,y,sign]);
  assert.equal(opacity(center(y)+sign*54,y),0,'background at '+[slope,y,sign])
 }
 assert.equal(opacity(center(195)+78,195),0);
 assert.equal(opacity(center(12)+49,12),0);
 assert.equal(opacity(center(246)-39,246),255)
}
for(const slope of [-.31,-.18,0,.224,.37])sample(slope);
sample(.18,true);
console.log('PASS tilted edges, missing label pixels, attached protrusion, centring, rims and bottle neck');
