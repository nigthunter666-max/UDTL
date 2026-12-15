// Only the rendered silhouette is cached. The image's actual src stays intact
// for zoom, licence attribution, SHA-256 verification, retries and publication.
const cache=new Map();
let busy=Promise.resolve(),worker,idleTimer;
const side=320;
function closeWorker(){
 clearTimeout(idleTimer);
 worker?.terminate();worker=null
}
function run(input){
 clearTimeout(idleTimer);
 return new Promise((resolve,reject)=>{
  worker??=new Worker(new URL('./processor.js?v=0.65.0',import.meta.url));
  const timeout=setTimeout(failed,35000);
  function failed(){
   clearTimeout(timeout);closeWorker();reject(Error('mask'))
  }
  worker.onerror=failed;
  worker.onmessage=({data})=>{
   if(data.stage)return;
   if(data.error)return failed();
   clearTimeout(timeout);
   idleTimer=setTimeout(closeWorker,25000);
   resolve(data.alpha)
  };
  worker.postMessage(input,[input.rgba.buffer])
 })
}
function raster(w,h){
 const canvas=document.createElement('canvas');
 canvas.width=w;canvas.height=h;
 return canvas.getContext('2d',{willReadFrequently:true})
}
async function isolate(image){
 const ratio=image.naturalWidth/image.naturalHeight;
 const height=288,width=Math.round(height*Math.min(1,Math.max(.5,ratio)));
 const offsetX=Math.floor((side-width)/2),offsetY=(side-height)/2;
 const input=raster(side,side);
 // Extend the edge colours through the padding. A contrasting border can
 // otherwise cause the model to treat the whole photograph as the subject.
 input.drawImage(image,0,0,1,image.naturalHeight,0,offsetY,offsetX,height);
 input.drawImage(image,image.naturalWidth-1,0,1,image.naturalHeight,offsetX+width,offsetY,side-offsetX-width,height);
 input.drawImage(image,offsetX,offsetY,width,height);
 input.drawImage(input.canvas,0,offsetY,side,1,0,0,side,offsetY);
 input.drawImage(input.canvas,0,offsetY+height-1,side,1,0,offsetY+height,side,offsetY);
 const rgba=input.getImageData(0,0,side,side).data;
 // Avoid an expensive network load for a blank or broken image.
 let low=255,high=0;
 for(let y=offsetY;y<offsetY+height;y+=8)for(let x=offsetX;x<offsetX+width;x+=8){
  const v=rgba[(y*side+x)*4+1];low=Math.min(low,v);high=Math.max(high,v)
 }
 if(high-low<25)return null;
 const alpha=await run({pack:true,width,height,offsetX,offsetY,rgba});
 if(!alpha)return null;
 const mask=raster(width,height),pixels=mask.createImageData(width,height);
 for(let i=0;i<alpha.length;i++){
  const k=i*4;
  pixels.data[k]=pixels.data[k+1]=pixels.data[k+2]=255;pixels.data[k+3]=alpha[i]
 }
 mask.putImageData(pixels,0,0);
 const out=raster(Math.round(height*ratio),height);
 out.drawImage(mask.canvas,0,0,out.canvas.width,height);
 return out.canvas.toDataURL('image/png')
}
async function photoKey(src){
 const data=atob(src.slice(src.indexOf(',')+1));
 // The publication handler attaches a per-review JPEG comment. Match the
 // same underlying product across the editing screen and the rating list.
 const start=data.slice(6,13)==='UDTL59:'?4+data.charCodeAt(4)*256+data.charCodeAt(5):2;
 const bytes=Uint8Array.from(data.slice(start),ch=>ch.charCodeAt(0));
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return String.fromCharCode(...new Uint8Array(hash))
}
export async function showPackage(image,generate){
 const src=image.currentSrc;
 if(!src.startsWith('data:image/jpeg;base64,')||!image.isConnected||
    image.naturalWidth<50||image.naturalHeight<96||image.naturalWidth>image.naturalHeight||
    !CSS.supports('mask-size','contain')&&!CSS.supports('-webkit-mask-size','contain'))return;
 const id=await photoKey(src);
 if(!cache.has(id)&&generate){
  const job=busy.then(()=>image.isConnected&&image.currentSrc===src?isolate(image):undefined);
  busy=job.catch(()=>null);
  cache.set(id,job);
  if(cache.size>36)cache.delete(cache.keys().next().value);
  job.then(result=>{if(result===undefined)cache.delete(id)},()=>cache.delete(id))
 }
 const mask=await cache.get(id);
 if(!mask||!image.isConnected||image.currentSrc!==src)return;
 const url='url("'+mask+'")';
 image.style.setProperty('--package-mask',url);
 image.classList.add('pack-cut')
}
