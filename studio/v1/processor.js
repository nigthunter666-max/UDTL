// Runs in a dedicated worker with the local ONNX Runtime. Only the finished frame goes back to the editor.
'use strict';
const N=320,area=N*N;
async function predict(model,wasm,moduleUrl,rgba){
 ort.env.wasm.numThreads=1;
 ort.env.wasm.wasmPaths={mjs:moduleUrl,wasm:URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}))};
 ort.env.logLevel='error';
 const session=await ort.InferenceSession.create(new Uint8Array(model),{executionProviders:['wasm']});
 return runSession(session,rgba)
}
async function runSession(session,rgba){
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
 if(best<area*.015||selected.length>area*.94)return;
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
 if(strong<selected.length*.25||x1-x0<18||bottom-top<22)return;
 return {mask,left,right,top,bottom,x0,x1}
}
// Look for two long, nearly parallel edges. A finger can be part of the same
// connected component as the drink, even at very high model confidence.
function canSides(box,rgba,frame,w,h){
 const {left,right,top,bottom,mask}=box,height=bottom-top;
 const a=Math.round(top+.15*height),b=Math.round(top+.85*height);
 const maxDrift=Math.ceil(.48*(b-a)*h/w);
 const width=median(Array.from({length:b-a+1},(_,i)=>right[a+i]-left[a+i]+1));
 if(width<24||height*h/(width*w)<1.3)return;
 function diff(data,i,j){
  return Math.abs(data[i]-data[j])+Math.abs(data[i+1]-data[j+1])+Math.abs(data[i+2]-data[j+2])
 }
 // Score an entire line, so a short protrusion or dent cannot determine
 // either endpoint. Prefer transitions close to the outside of the mask.
 const votes=new Float32Array(area);
 function side(edges,sign){
  const tolerance=Math.max(2,width*.035);
  for(let y=a;y<=b;y+=2){
   for(let x=2;x<N-2;x++){
    const i=y*N+x,d=sign*(x-edges[y]);
    const edge=Math.min(1,diff(rgba,4*i-4,4*i+4)/135);
    votes[i]=edge+.95*Math.max(0,1-Math.abs(d-.5)/tolerance)-(d>2*tolerance?1:0)
   }
  }
  let best=0,start,end;
  const from=Math.max(2,Math.floor(edges[a]-.3*width)),to=Math.min(N-3,Math.ceil(edges[a]+.3*width));
  for(let x=from;x<=to;x++)for(let z=Math.max(2,x-maxDrift);z<=Math.min(N-3,x+maxDrift);z++){
   const slope=(z-x)/(b-a);
   let score=0;
   for(let y=a;y<=b;y+=2)score+=votes[y*N+Math.round(x+slope*(y-a))];
   if(score>best){best=score;start=x;end=z}
  }
  if(best<.4*(b-a))return;
  // Refine subpixel placement against original RGB, not the 320px mask.
  // Limit each endpoint's correction to the vicinity of the consensus.
  const radius=clamp(Math.round(.035*width*w/N),2,18);
  let u=0,v=0,peak=0;
  for(let p=-radius;p<=radius;p++)for(let q=-radius;q<=radius;q++){
   let score=0;
   for(let y=a;y<=b;y+=2){
    const t=(y-a)/(b-a),py=Math.floor((y+.5)*h/N);
    const x=Math.round((start+.5+(end-start)*t)*w/N+p+(q-p)*t);
    if(x<2||x>=w-1)continue;
    const i=4*(py*w+x);
    score+=Math.min(1,(diff(frame,i-4,i)+diff(frame,i-8,i+4)*.35)/110)
   }
   score*=1-.09*(Math.abs(p)+Math.abs(q))/radius;
   if(score>peak){peak=score;u=p;v=q}
  }
  if(peak<.13*(b-a))return;
  return y=>start+u*N/w+(end-start+(v-u)*N/w)*(y-a)/(b-a)
 }
 const l=side(left,-1),r=side(right,1);
 if(!l||!r)return;
 const span=y=>r(y)-l(y),body=span((a+b)/2),aspect=height*h/(body*w);
 if(body<24||aspect<1.6||aspect>4.8||Math.abs(span(a)-span(b))>.13*body)return;
 // Require both shoulders and broad support inside the silhouette. This
 // protects necks, straws, garnishes and containers with tapered sides.
 for(const t of [.1,.9]){
  const y=Math.round(top+height*t);
  if(right[y]-left[y]<body*.66||left[y]>l(y)+body*.26||right[y]<r(y)-body*.26)return
 }
 for(const [line,edges,sign] of [[l,left,-1],[r,right,1]]){
  let near=0,inside=0;
  for(let y=a;y<=b;y++){
   const x=line(y),d=sign*(edges[y]-x);
   if(Math.abs(d)<body*.055)near++;
   if(mask[y*N+Math.round(x-sign*body*.12)]>.4)inside++;
  }
  if(near<(b-a)*.14||inside<(b-a)*.82)return
 }
 // When the model follows a hand or reflection off the bottom of the
 // photo, let focus fall off past the last supported part of the sides.
 let end=bottom;
 if(bottom>=N-2){
  while(end>b-height*.2&&Math.min(Math.abs(left[end]-l(end)),Math.abs(right[end]-r(end)))>body*.055)end--
 }
 return {l,r,a,b,end}
}
// Three separable box passes approximate a Gaussian in linear time. Replicate
// border pixels and compensate for the aspect ratio of the 320 x 320 input.
function blur(values,radius,w,h){
 const tmp=new Float32Array(area);
 function pass(input,output,step,r){
  const stride=step===1?N:1;
  for(let row=0;row<N;row++){
   const start=row*stride;
   let sum=input[start]*(r+1);
   for(let j=1;j<=r;j++)sum+=input[start+j*step];
   for(let j=0;j<N;j++){
    output[start+j*step]=sum/(2*r+1);
    sum+=input[start+Math.min(N-1,j+r+1)*step]-input[start+Math.max(0,j-r)*step]
   }
  }
 }
 const scale=radius*Math.min(w,h);
 for(let i=0;i<3;i++){
  pass(values,tmp,1,Math.max(1,Math.round(scale/w)));
  pass(tmp,values,N,Math.max(1,Math.round(scale/h)))
 }
 return values
}
function smooth(x){
 const t=clamp(x,0,1);
 return t*t*(3-2*t)
}
// Confidence controls focus only. No pixel is made transparent or cropped.
// If segmentation is uncertain, fall back to a broad, forgiving focal area.
function focusMap(scores,rgba,frame,w,h){
 const box=subject(scores),focus=new Float32Array(area);
 const sides=box&&canSides(box,rgba,frame,w,h);
 // A round logo can be more salient than the rest of a close-up can.
 // Keep a wider vertical band in focus instead of isolating that badge.
 const compact=box&&(box.bottom-box.top)*h<1.32*(box.x1-box.x0)*w&&box.bottom-box.top<N*.68;
 const broad=compact||!box;
 for(let y=0;y<N;y++){
  for(let x=0;x<N;x++){
   const i=y*N+x;
   let f=box?smooth((box.mask[i]-.24)/.6):0;
   if(broad){
    const cx=box?(box.x0+box.x1)/2:159.5;
    const spread=box?clamp((box.x1-box.x0)*.73,58,86):65;
    const d=Math.abs(x-cx);
    f=Math.max(f,1-smooth((d-spread)/(spread*.84)))
   }
   // Suppress fingers beside a can, even if they received a high score.
   // Preserve the model's curved rims and taper the correction near them.
   if(sides){
    const {l,r,a,b,end}=sides,lo=l(y),hi=r(y),dist=Math.min(x-lo,hi-x);
    const body=smooth(1+Math.min(y-a,b-y)/((b-a)*.09));
    f=Math.max(f,body)*smooth((dist+2)/3);
    // If a finger crosses the side, soften the matching patch inside
    // the outline too. Never synthesize any covered part of the label.
    const span=hi-lo;
    if(f>0&&dist<span*.25){
     const left=x-lo<hi-x,edge=left?lo:hi;
     const step=Math.max(2,Math.round(span*.04))*(left?-1:1);
     const outside=y*N+clamp(Math.round(edge)+step,0,N-1);
     const inside=y*N+clamp(Math.round(edge)-step,0,N-1);
     if(box.mask[outside]>.5){
      const difference=k=>Math.abs(rgba[4*k]-rgba[4*outside])+Math.abs(rgba[4*k+1]-rgba[4*outside+1])+Math.abs(rgba[4*k+2]-rgba[4*outside+2]);
      const match=smooth(1-difference(inside)/70)*smooth(1-difference(i)/100);
      f*=1-body*match*smooth(1.7-dist*6/span)
     }
    }
    if(end<box.bottom)f*=1-smooth((y-end)/((b-a)*.17))
   }
   focus[i]=f
  }
 }
 return blur(focus,2,w,h)
}
const luminance=(r,g,b)=>.2126*r+.7152*g+.0722*b;
// Vote for a coherent accent among well-focused pixels. Weight by chroma
// so white type, dark glass and metallic highlights don't dominate the hue.
function palette(rgba,focus){
 const bins=Array.from({length:24},()=>({weight:0,r:0,g:0,b:0}));
 let sum=0,light=0;
 for(let i=0;i<area;i++){
  if(focus[i]<.8)continue;
  const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2],y=luminance(r,g,b);
  light+=y;sum++;
  const range=Math.max(r,g,b)-Math.min(r,g,b);
  if(range<26||y<20||y>235)continue;
  const angle=Math.atan2(Math.sqrt(3)*(g-b),2*r-g-b);
  const bin=bins[(Math.round(angle*12/Math.PI)+24)%24];
  const weight=range*range;
  bin.weight+=weight;
  bin.r+=weight*(r-y)/range;bin.g+=weight*(g-y)/range;bin.b+=weight*(b-y)/range
 }
 const best=bins.reduce((a,b)=>a.weight>b.weight?a:b);
 const amount=32/Math.max(1,best.weight,sum*300);
 const mean=sum?light/sum:128;
 return {tint:[best.r*amount,best.g*amount,best.b*amount],lift:clamp((132-mean)*.43,-20,34)}
}
// Normalised convolution keeps colours from the label out of the defocused
// surroundings. The tiny weight floor handles large uniform foregrounds.
function background(rgba,focus,w,h,tint){
 const weights=new Float32Array(area),rgb=Array.from({length:3},()=>new Float32Array(area));
 for(let i=0;i<area;i++){
  const weight=.0001+(1-smooth(focus[i]*2.6))**2;
  weights[i]=weight;
  for(let c=0;c<3;c++)rgb[c][i]=weight*rgba[4*i+c]**2
 }
 // Soften the transition in depth, especially the supporting surface.
 // This retains a little of the nearby texture without a sharp halo.
 const near=blur(focus.slice(),16,w,h);
 const softWeight=blur(weights.slice(),2,w,h);
 blur(weights,9,w,h);
 for(const channel of rgb){
  const soft=blur(channel.slice(),2,w,h);
  blur(channel,9,w,h);
  for(let i=0;i<area;i++){
   const floor=smooth((Math.floor(i/N)/N-.78)/.18);
   const mix=.62*smooth(near[i]*1.8)+.31*floor;
   const far=channel[i]/weights[i],close=soft[i]/softWeight[i];
   channel[i]=Math.sqrt(Math.max(0,far+(close-far)*mix))
  }
 }
 for(let i=0;i<area;i++){
  const y=luminance(rgb[0][i],rgb[1][i],rgb[2][i]);
  const mid=4*y*(255-y)/(255*255);
  const edge=((i%N-159.5)**2+(Math.floor(i/N)-159.5)**2)/51200;
  for(let c=0;c<3;c++){
   rgb[c][i]=y*.93+7+(rgb[c][i]-y)*.73+(tint[c]-18*edge)*mid
  }
 }
 return rgb
}
function enhance(scores,rgba,frame,w,h){
 const focus=focusMap(scores,rgba,frame,w,h);
 const {tint,lift}=palette(rgba,focus);
 const bg=background(rgba,focus,w,h,tint);
 // Read neighbours from the untouched luminance plane. Limit sharpening
 // to detail on the drink and avoid boosting noise or bright reflections.
 const luma=new Uint8ClampedArray(w*h);
 for(let i=0;i<w*h;i++)luma[i]=luminance(frame[4*i],frame[4*i+1],frame[4*i+2]);
 function sample(map,i,fx,fy){
  return (1-fy)*(map[i]*(1-fx)+map[i+1]*fx)+fy*(map[i+N]*(1-fx)+map[i+N+1]*fx)
 }
 for(let y=0;y<h;y++){
  const v=clamp((y+.5)*N/h-.5,0,N-1),iy=Math.min(N-2,Math.floor(v)),fy=v-iy;
  for(let x=0;x<w;x++){
   const u=clamp((x+.5)*N/w-.5,0,N-1),ix=Math.min(N-2,Math.floor(u)),fx=u-ix;
   const i=iy*N+ix,j=y*w+x,light=luma[j];
   const sharp=smooth(sample(focus,i,fx,fy)*1.32);
   const tone=4*light*(255-light)/(255*255);
   const exposure=tone*(lift+.085*(light-128));
   let detail=0;
   if(x>0&&x<w-1&&y>0&&y<h-1){
    const d=light-(luma[j-1]+luma[j+1]+luma[j-w]+luma[j+w])/4;
    detail=Math.abs(d)<4?-.24*d:clamp(.24*d,-6,6)
   }
   for(let c=0;c<3;c++){
    const value=frame[j*4+c];
    const lit=value+exposure*(.7+.3*value/Math.max(32,light))+detail;
    frame[j*4+c]=sharp*lit+(1-sharp)*sample(bg[c],i,fx,fy)
   }
  }
 }
 return frame
}
// Display-only segmentation, separate from the legacy JPEG enhancement above.
// Use a single local session while the worker is alive. Never send image bytes
// over the network or include a mask in a rating upload.
let packageSession;
async function packageMask({rgba,width,height,offsetX,offsetY}){
 if(!packageSession){
  importScripts('./ort.wasm.min.js');
  ort.env.wasm.numThreads=1;
  ort.env.wasm.wasmPaths=new URL('./',self.location.href).href;
  ort.env.logLevel='error';
  packageSession=ort.InferenceSession.create(new URL('./u2netp.onnx',self.location.href).href,{executionProviders:['wasm']})
 }
 const scores=await runSession(await packageSession,rgba);
 const box=subject(scores);
 if(!box)return null;
 const {x0,x1,top,bottom,mask,left,right}=box;
 // A logo, a cropped insignia or a nearly full-frame mask is not a silhouette.
 if(bottom-top<height*.64||x1-x0<width*.19||top>offsetY+.29*height||bottom<offsetY+.71*height)return null;
 // Estimate each straight side from the middle of the pack. Remove small
 // protrusions (e.g. fingertips). Keep both tapered bottles and rounded ends.
 const span=bottom-top;
 const ends=[left,right].map(edge=>{
  const sample=f=>median(Array.from({length:11},(_,i)=>edge[Math.round(top+span*f)+i-5]));
  const start=sample(.38),delta=(sample(.79)-start)/.41;
  return f=>start+(f-.38)*delta
 });
 const body=ends[1](.5)-ends[0](.5);
 if(body<width*.19)return null;
 let aligned=0;
 for(let y=top;y<=bottom;y++){
  const f=(y-top)/span;
  if(Math.abs(left[y]-ends[0](f))<.035*body&&Math.abs(right[y]-ends[1](f))<.035*body)aligned++
 }
 const straight=aligned>.54*span&&Math.abs(ends[1](1)-ends[0](1)-body)<body*.11;
 // Compare with the lower body, below the neck of a bottle. If the upper
 // part is much wider, the mask may include a hand or an adjacent drink.
 const widths=[];
 for(let y=top+Math.floor(.48*span);y<top+.88*span;y++)widths.push(right[y]-left[y]);
 const lowerWidth=median(widths);
 let irregular=0;
 for(let y=top;y<=bottom;y++){
  const f=(y-top)/span;
  if(f>.1&&f<.87&&right[y]-left[y]>1.2*lowerWidth)irregular++;
  if(!straight||f<.25)continue;
  const margin=Math.max(2,.021*body);
  left[y]=Math.max(left[y],Math.floor(ends[0](f)-margin));
  right[y]=Math.min(right[y],Math.ceil(ends[1](f)+margin))
 }
 if(irregular>.05*span)return null;
 const alpha=new Uint8ClampedArray(width*height);
 let visible=0,solid=0,rows=0;
 for(let y=0;y<height;y++){
  const row=offsetY+y;
  if(right[row]-left[row]>.2*width)rows++;
  for(let x=0;x<width;x++){
   const k=row*N+offsetX+x;
   if(offsetX+x<left[row]||offsetX+x>right[row])continue;
   let confidence=mask[k];
   // A reflection or transparent window in the middle of the label should
   // not punch a hole through the pack. Preserve narrow necks and curved rims.
   if(confidence<.45&&offsetX+x>left[row]+3&&offsetX+x<right[row]-3&&
      row>top+5&&row<bottom-5)confidence=1;
   const a=smooth((confidence-.2)/.58);
   alpha[y*width+x]=Math.round(255*a);
   visible+=a;if(confidence>.9)solid++
  }
 }
 const count=width*height;
 if(visible<count*.18||visible>count*.955||solid<visible*.48||rows<height*.57)return null;
 return alpha
}
self.onmessage=async({data})=>{
 try{
  if(data.pack){
   const alpha=await packageMask(data);
   postMessage({alpha},alpha?[alpha.buffer]:[]);
   return
  }
  const {model,wasm,moduleUrl,rgba,frame,w,h}=data;
  const scores=await predict(model,wasm,moduleUrl,rgba);
  postMessage({stage:'light'});
  enhance(scores,rgba,frame,w,h);
  postMessage({frame},[frame.buffer])
 }catch{
  postMessage({error:'engine'})
 }
}
