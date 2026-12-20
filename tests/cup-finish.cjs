// A bright matte makes even small openings between the avatar and metal visible.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const asset=name=>path.join(root,name);
(async()=>{
 const small=process.env.NARROW==='1';
 const browser=await (small?webkit:chromium).launch({executablePath:small?webkit.executablePath():process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage({viewport:{width:640,height:512},reducedMotion:'reduce'});
  const html=fs.readFileSync(asset('index.html'),'utf8');
  await page.setContent('<main id="shell" class="p19-card"></main>');
  await page.addStyleTag({path:asset('workshop/individual.css')});
  await page.addStyleTag({content:`
   body{margin:0;background:#00ff00}
   #shell{display:grid;grid-template-columns:repeat(5,128px)}
   .tile{display:grid;width:128px;height:128px;place-items:center}
   .look-frame{display:grid;position:relative}
   #shell .look-frame{filter:none}
   .avatar{display:grid;place-items:center;object-fit:cover;border-radius:50%;font:bold 30px sans-serif}
  `});
  await page.addScriptTag({path:asset('cup-levels.js')});
  await page.addScriptTag({path:asset('workshop/badges.js')});
  await page.addScriptTag({content:html.slice(html.indexOf('function matchCup190('),html.indexOf('function matchProfile190('))});
  const photo='data:image/png;base64,'+fs.readFileSync(asset('icon-192.png')).toString('base64');
  for(const size of [42,63,94]){
   for(const picture of [false,true]){
    await page.evaluate(async({size,src})=>{
     const root=document.getElementById('shell');root.replaceChildren();
     const load=async src=>{const img=new Image();img.src=src;await img.decode()};
     for(let i=1;i<=20;i++){
      const box=document.createElement('div');box.className='tile';
      const frame=document.createElement('span');frame.className='look-frame frame-level';
      const face=document.createElement(src?'img':'span');
      if(src){face.src=src;await face.decode()}else face.textContent='М';
      face.className='avatar';face.style.width=face.style.height=size+'px';
      frame.append(face);box.append(frame);root.append(box);matchCup190(box,i);
      const {rim,aperture}=cupBadges.finish(i);
      await Promise.all([load(rim),load(aperture)])
     }
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    },{size,src:picture?photo:null});
    const image=await page.screenshot();
    if(process.env.CAPTURE&&size===94)fs.writeFileSync(path.join(process.env.CAPTURE,'trim'+(small?'wk':'')+(picture?'photo':'letter')+'.png'),image);
    const gaps=await page.evaluate(async data=>{
     const img=new Image();img.src=data;await img.decode();
     const canvas=document.createElement('canvas');canvas.width=640;canvas.height=512;
     const c=canvas.getContext('2d');c.drawImage(img,0,0);
     const bad=[];
     for(let i=0;i<20;i++){
      const rgba=c.getImageData(i%5*128,Math.floor(i/5)*128,128,128).data;
      const green=new Set();
      for(let j=0;j<128*128;j++)if(rgba[j*4+1]-Math.max(rgba[j*4],rgba[j*4+2])>48)green.add(j);
      if(!green.has(0)||green.has(8256))throw Error('Missing matte or avatar');
      // Remove only the exterior. Any remaining matte is trapped behind the rim.
      const q=[0];green.delete(0);
      for(let k=0;k<q.length;k++)for(const p of [q[k]-128,q[k]+128,q[k]-1,q[k]+1])if(green.delete(p))q.push(p);
      if(green.size)bad.push([i+1,green.size])
     }
     return bad
    },'data:image/png;base64,'+image.toString('base64'));
    assert.deepEqual(gaps,[],size+' px '+(picture?'photo':'letter'));
   }
  }
  console.log('PASS 20 rim shapes, initial and image, 42/63/94 px, '+(small?'WebKit':'Chromium'))
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
