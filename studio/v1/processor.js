// Runs in a dedicated worker with the local ONNX Runtime. No image leaves this worker.
'use strict';
const N=320,area=N*N;
async function predict(model,wasm,moduleUrl,rgba){
 ort.env.wasm.numThreads=1;
 ort.env.wasm.wasmPaths={mjs:moduleUrl,wasm:URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}))};
 ort.env.logLevel='error';
 const session=await ort.InferenceSession.create(new Uint8Array(model),{executionProviders:['wasm']});
 const pixels=new Float32Array(area*3);
 for(let i=0;i<area;i++){
  pixels[i]=(rgba[4*i]/255-.485)/.229;
  pixels[i+area]=(rgba[4*i+1]/255-.456)/.224;
  pixels[i+area*2]=(rgba[4*i+2]/255-.406)/.225
 }
 const result=session.outputNames[0];
 postMessage({stage:'mask'});
 const output=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',pixels,[1,3,N,N])},[result]);
 return output[result].data
}
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
// Find one connected subject rather than boxing disconnected bright spots.
function subject(scores){
 const seen=new Uint8Array(area),queue=new Int32Array(area);
 let best=0,selected;
 for(let i=0;i<area;i++){
  if(seen[i]||!(scores[i]>.27))continue;
  let n=1,sum=0;
  seen[i]=1;queue[0]=i;
  for(let k=0;k<n;k++){
   const j=queue[k],x=j%N,y=Math.floor(j/N);
   sum+=scores[j]*(1-((x-160)**2+(y-160)**2)/64000);
   for(const p of [x?j-1:-1,x<N-1?j+1:-1,j-N,j+N]){
    if(p>=0&&p<area&&!seen[p]&&scores[p]>.27){queue[n++]=p;seen[p]=1}
   }
  }
  if(sum>best){best=sum;selected=queue.slice(0,n)}
 }
 if(best<area*.015||selected.length>area*.88)throw Error('subject');
 const left=new Int16Array(N).fill(N),right=new Int16Array(N).fill(-1),mask=new Float32Array(area);
 let top=N,bottom=-1,x0=N,x1=-1,strong=0;
 for(const i of selected){
  const y=Math.floor(i/N),x=i%N;
  if(scores[i]>.85)strong++;
  left[y]=Math.min(left[y],x);right[y]=Math.max(right[y],x);
  top=Math.min(y,top);bottom=Math.max(y,bottom);
  x0=Math.min(x0,x);x1=Math.max(x1,x);
  mask[i]=scores[i]
 }
 if(strong<selected.length*.32||x1-x0<24||bottom-top<38)throw Error('subject');
 if(x0<2||x1>N-3||top<2)throw Error('edges');
 return {mask,left,right,x0,x1,top,bottom}
}
function checkOutline(box,rgba,w,h){
 const {left,right,top}=box;
 let {bottom}=box;
 const width=y=>right[y]-left[y]+1;
 const at=t=>Math.round(top+(bottom-top)*t);
 const band=(fn,a,b)=>median(Array.from({length:at(b)-at(a)+1},(_,i)=>fn(i+at(a))));
 const middle=band(width,.35,.72);
 // A shiny table can mirror the whole can. Only split at a narrow bright
 // metal base with a darker, widening reflection. Otherwise require a retake.
 if(bottom>=N-2){
  let base=-1,contrast=0;
  const light=y=>{
   let value=0;
   for(let x=left[y];x<=right[y];x++){
    const i=4*(y*N+x);value+=(rgba[i]+rgba[i+1]+rgba[i+2])/3
   }
   return value/width(y)
  };
  for(let y=at(.72);y<N-12;y++){
   if(width(y)<middle*.8||width(y)>middle*1.03||light(y)<145)continue;
   const delta=light(y)-light(y+9);
   if(delta>Math.max(contrast,50)&&width(y+4)+2<=width(y+11)){base=y+5;contrast=delta}
  }
  if(base<0)throw Error('edges');
  bottom=box.bottom=base;
  box.mask.fill(0,(bottom+1)*N);
  // Follow the curved lower rim at the join with its reflection.
  const cx=(left[base]+right[base])/2,rx=width(base)/2;
  for(let y=base-5;y<=base;y++)for(let x=left[y];x<=right[y];x++){
   if(y>base-1-4*((x-cx)/rx)**4)box.mask[y*N+x]=0
  }
 }
 // Exclude weak, sideways table shadows at the foot of a straight glass.
 const footL=band(y=>left[y],.77,.91),footR=band(y=>right[y],.77,.91);
 const footWidth=footR-footL+1;
 if(footWidth>.8*middle&&footWidth<1.17*middle){
  // A solid cast shadow often widens abruptly below the base. Remove it
  // only if its colour also continues underneath the entire drink.
  for(let y=at(.93);y<bottom;y++){
   if(width(y)<1.24*footWidth)continue;
   const outside=footL-left[y]>right[y]-footR?footL-5:footR+5;
   const ref=4*(y*N+outside);
   let matching=0;
   for(let x=footL;x<=footR;x++){
    const i=4*(y*N+x);
    if(Math.abs(rgba[i]-rgba[ref])+Math.abs(rgba[i+1]-rgba[ref+1])+Math.abs(rgba[i+2]-rgba[ref+2])<36)matching++
   }
   if(matching<.9*footWidth)continue;
   bottom=box.bottom=y-1;
   box.mask.fill(0,y*N);
   for(let j=y-1;j>=y-7;j--){
    for(let x=left[j];x<=right[j];x++){
     const i=4*(j*N+x);
     const ground=Math.abs(rgba[i]-rgba[ref])+Math.abs(rgba[i+1]-rgba[ref+1])+Math.abs(rgba[i+2]-rgba[ref+2])<45;
     if(x<footL-1||x>footR+1||ground&&(x<footL+.11*footWidth||x>footR-.11*footWidth))box.mask[j*N+x]=0
    }
   }
   break
  }
  for(let y=at(.92);y<=bottom;y++){
   if(width(y)>1.12*footWidth||left[y]<footL-.14*footWidth||right[y]>footR+.14*footWidth){
    for(let x=left[y];x<=right[y];x++){
     if((x<footL-1||x>footR+1)&&box.mask[y*N+x]<.8)box.mask[y*N+x]=0
    }
   }
  }
 }
 // Centre the light and framing on the retained subject.
 box.x0=N;box.x1=0;
 for(let y=top;y<=bottom;y++)for(let x=left[y];x<=right[y];x++){
  if(box.mask[y*N+x]>.27){box.x0=Math.min(box.x0,x);box.x1=Math.max(box.x1,x)}
 }
 const aspect=(bottom-top+1)*h/((box.x1-box.x0+1)*w);
 // A circular badge isolated in the centre of a close-up is not a full can.
 if(aspect<1.27&&band(width,.03,.13)<.78*middle&&band(width,.87,.97)<.78*middle)throw Error('subject');
 // Fit the two long sides separately, including a mild camera tilt. Repair
 // short inward bites, never trim the wider portions of the actual mask.
 const a=at(.28),b=at(.74);
 function side(array){
  const start=band(y=>array[y],.21,.35),end=band(y=>array[y],.67,.81);
  return y=>start+(end-start)*(y-a)/(b-a)
 }
 const l=side(left),r=side(right);
 if(aspect<1.12||Math.abs(width(a)-width(b))>.13*middle)return;
 let aligned=0;
 for(let y=a;y<=b;y++){
  if(Math.abs(l(y)-left[y])<middle*.055&&Math.abs(r(y)-right[y])<middle*.055)aligned++
 }
 if(aligned<.78*(b-a))return;
 for(let y=at(.09);y<=at(.91);y++){
  const start=Math.min(left[y],Math.max(Math.round(l(y)),left[y]-Math.ceil(middle*.1)));
  const end=Math.max(right[y],Math.min(Math.round(r(y)),right[y]+Math.ceil(middle*.1)));
  box.mask.fill(1,y*N+start+1,y*N+end)
 }
}
function refine(box,rgba){
 const {mask,x0,x1,top,bottom}=box;
 // Keep the low-confidence rim immediately next to the subject. Smoothing
 // uses the original colours to retain thin edges and lettering.
 const alpha=new Float32Array(area);
 for(let y=top-1;y<=bottom+1;y++)for(let x=x0-1;x<=x1+1;x++){
  const i=y*N+x;
  let sum=0,weight=0;
  for(let j=i-N;j<=i+N;j+=N)for(let k=j-1;k<=j+1;k++){
   const diff=Math.abs(rgba[i*4]-rgba[k*4])+Math.abs(rgba[i*4+1]-rgba[k*4+1])+Math.abs(rgba[i*4+2]-rgba[k*4+2]);
   const factor=1/(1+diff*diff/3600);
   sum+=mask[k]*factor;weight+=factor
  }
  const v=clamp((sum/weight-.09)/.65,0,1);
  alpha[i]=v*v*(3-2*v)
 }
 return alpha
}
function lightSubject(frame,w,h,alpha,small,box){
 const {x0,x1,top,bottom}=box;
 const left=Math.max(0,Math.floor((x0-2)*w/N)),right=Math.min(w,Math.ceil((x1+3)*w/N));
 const start=Math.max(0,Math.floor((top-2)*h/N)),end=Math.min(h,Math.ceil((bottom+3)*h/N));
 let light=0,count=0;
 for(let i=0;i<area;i++)if(alpha[i]>.8){
  light+=.2126*small[i*4]+.7152*small[i*4+1]+.0722*small[i*4+2];count++
 }
 const gain=clamp((145-light/Math.max(count,1))*.0018,-.08,.18);
 for(let y=start;y<end;y++)for(let x=left;x<right;x++){
  const u=(x+.5)*N/w-.5,v=(y+.5)*N/h-.5;
  const ix=Math.floor(u),iy=Math.floor(v),fx=u-ix,fy=v-iy;
  const i=iy*N+ix,j=(y*w+x)*4;
  let opacity=0;
  if(ix>=0&&iy>=0&&ix<N-1&&iy<N-1){
   opacity=(1-fy)*(alpha[i]*(1-fx)+alpha[i+1]*fx)+fy*(alpha[i+N]*(1-fx)+alpha[i+N+1]*fx)
  }
  frame[j+3]=255*opacity;
  if(opacity<.003)continue;
  const nx=(u-x0)/(x1-x0),ny=(v-top)/(bottom-top);
  const fill=gain+.095*(1-nx)-.045*ny;
  for(let c=0;c<3;c++){
   const channel=frame[j+c]/255;
   frame[j+c]=255*(channel+fill*channel*(1-channel)*2)
  }
 }
 return {left,top:start,width:right-left,height:end-start}
}
self.onmessage=async({data})=>{
 try{
  const {model,wasm,moduleUrl,rgba,frame,w,h}=data;
  const scores=await predict(model,wasm,moduleUrl,rgba);
  const box=subject(scores);
  checkOutline(box,rgba,w,h);
  postMessage({stage:'light'});
  const alpha=refine(box,rgba);
  const bounds=lightSubject(frame,w,h,alpha,rgba,box);
  postMessage({frame,bounds},[frame.buffer])
 }catch(error){
  postMessage({error:['edges','subject'].includes(error.message)?error.message:'engine'})
 }
}
