// Test the same tone curve as the camera preview without JPEG rounding.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const light=vm.runInNewContext(fs.readFileSync(require.resolve('../media.js'),'utf8')+';udtlPhotoLight');

function frame(value){
 const width=96,height=128,data=new Uint8ClampedArray(width*height*4);
 for(let i=0;i<data.length;i+=4)data.set([value,value,value,255],i);
 // Landmarks at each corner and a grey ramp in a fixed position.
 const corners=[0,width-1,width*(height-1),width*height-1];
 const colours=[[255,0,0],[0,255,0],[0,0,255],[0,0,0]];
 corners.forEach((p,i)=>data.set([...colours[i],255],p*4));
 const start=width*60;
 for(let v=0;v<256;v++)data.set([v,v,v,255],(start+v)*4);
 data.set([90,60,30,255],width*40*4);
 light({data,width,height});
 const rgb=p=>Array.from(data.subarray(4*p,4*p+3));
 corners.forEach((p,i)=>assert.deepEqual(rgb(p),colours[i]));
 const [r,g,b]=rgb(width*40);
 assert(Math.abs(r-3*b)<=2&&Math.abs(g-2*b)<=2);
 assert(data.every((v,i)=>i%4!==3||v===255));
 let prev=0;
 for(let v=0;v<256;v++){
  const [x,y,z]=rgb(start+v);
  assert(x===y&&y===z&&x>=prev&&Math.abs(x-v)<=32);
  if(!v||v===255)assert.equal(x,v);
  prev=x
 }
 return rgb(width*10)[0]
}
assert(frame(48)>62);
assert(Math.abs(frame(130)-130)<=6);
assert(frame(210)<205);
console.log('PASS adaptive exposure, hue, full frame, monotone tones and black/white endpoints')
