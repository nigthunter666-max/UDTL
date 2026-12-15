// Original UDTL category pictograms. Run only to add a new version of the
// artwork. Keep existing JPEGs byte-for-byte stable for previously pinned scans.
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const output=path.resolve(__dirname,'../../supabase/functions/drink-barcode/illustrations.json');
const styles={
  fizzy:['can','#ff795f','#b51a58'], energy:['can','#7562ff','#272269'], sport:['sport','#19cebe','#00629e'],
  water:['sport','#6bceff','#247acc'], juice:['carton','#ffbe38','#df531c'], milk:['carton','#54b1ff','#1454b5'],
  plant:['carton','#8cc952','#167e67'], tea:['cup','#3ac9a7','#166449'], coffee:['cup','#da925d','#773339'],
  smoothie:['cup','#ff8393','#a13491'], berry:['bottle','#ed6487','#7e2357'], malt:['bottle','#da9035','#743128'],
  wine:['tall','#b34d79','#451b4c'], sparkling:['tall','#6eae64','#0e584e'], spirit:['square','#ffb442','#9f3c28'],
  clear:['square','#58c5dd','#284c85']
};
async function render(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage();
  const images=await page.evaluate(styles=>{
   const result={};
   for(const [key,[type,light,dark]] of Object.entries(styles)){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=192;
    const c=canvas.getContext('2d');
    function gradient(x,y,X,Y,...colors){
     const g=c.createLinearGradient(x,y,X,Y);
     colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
    }
    const fill=(p,color)=>{c.fillStyle=color;c.fill(p)};
    const rect=(x,y,w,h,r,color)=>{const p=new Path2D();p.roundRect(x,y,w,h,r);fill(p,color)};
    const oval=(x,y,w,h,color)=>{const p=new Path2D();p.ellipse(x,y,w,h,0,0,Math.PI*2);fill(p,color)};
    const draw=(s,color)=>fill(new Path2D(s),color);
    rect(0,0,192,192,0,gradient(25,0,166,192,'#fcfdff','#ebf5ff','#d7eafc'));
    oval(96,96,68,68,'#ffffffaa');
    for(const [x,y,s] of [[43,55,7],[147,38,5],[153,131,8],[32,123,4]]){
     c.save();c.translate(x,y);c.scale(s,s);
     draw('M0 -1Q.1 -.1 1 0Q.1 .1 0 1Q-.1 .1 -1 0Q-.1 -.1 0 -1',light);c.restore()
    }
    for(const [x,y,r] of [[38,96,5],[138,56,3],[163,80,5],[50,144,3],[56,37,2]]){
     oval(x,y,r,r,'#ffffff');oval(x,y,r*.54,r*.54,'#b8d7f0')
    }
    for(let i=12;i>0;i--)oval(96,166,18+2.6*i,2+i*.64,'#29436b09');
    c.translate(96,96);c.rotate(.118);c.translate(-96,-96);
    const metal=gradient(56,0,136,0,'#506c92','#f5fbff','#c6dbec','#f5fbff','#657fa0');
    const ink=gradient(62,45,128,160,light,dark);
    let shape,cy=103,scale=1;
    if(type==='can'){
     shape='M66 38 Q66 33 72 33 H120 Q126 33 126 38 L132 48 V150 L126 160 H66 L60 150 V48Z';
     rect(64,156,64,7,3,metal);
     rect(64,30,64,6,3,metal);cy=96
    }else if(type==='carton'){
     shape='M61 58L75 35H121L133 58V156Q133 162 127 162H67Q61 162 61 156Z';
     rect(74,29,48,8,2,dark);cy=105
    }else if(type==='cup'){
     shape='M53 56H139L128 153Q127 160 121 160H71Q65 160 64 153Z';
     if(key==='coffee')rect(57,42,78,16,6,dark);
     else{
      draw('M94 55V28Q94 23 99 22L128 15L130 23L103 30V55Z',dark);
      oval(96,55,39,22,'#95c7e4ba');oval(84,42,10,3,'#fff')
     }
    }else{
     const wide=type==='square',sport=type==='sport',tall=type==='tall';
     const neck=tall?72:wide?58:54,w=wide?38:sport?33:tall?27:30;
     shape='M83 31H109V'+neck+' Q109 '+(neck+5)+' '+(96+w-7)+' '+(neck+10)+' Q'+(96+w)+' '+(neck+13)+' '+(96+w)+' '+(neck+24)+' V154Q'+(96+w)+' 162 '+(96+w-9)+' 162H'+(96-w+9)+'Q'+(96-w)+' 162 '+(96-w)+' 154V'+(neck+24)+'Q'+(96-w)+' '+(neck+13)+' '+(96-w+7)+' '+(neck+10)+' Q83 '+(neck+5)+' 83 '+neck+'Z';
     rect(80,23,32,14,4,wide||tall?metal:dark);cy=tall?121:111;scale=tall?.76:wide?1:.86
    }
    const p=new Path2D(shape);
    fill(p,ink);c.save();c.clip(p);
    draw('M40 104Q75 134 107 98T155 66V170H39Z','#ffffff30');
    draw('M39 144Q87 147 117 115L157 95V180H30Z','#131e4e40');
    if(type==='carton'){
     rect(50,34,90,24,0,'#ffffff70');rect(118,58,18,106,0,'#17336744')
    }else rect(49,25,95,141,0,gradient(58,0,134,0,'#18314f50','#ffffff38','#ffffff00','#ffffff05','#20365952'));
    rect(type==='tall'?74:68,53,4,42,2,'#ffffff66');
    rect(49,156,96,2,1,'#ffffff60');c.restore();
    if(type==='cup')rect(48,52,96,9,4,metal);
    if(type==='can')rect(65,32,63,4,2,metal);
    c.translate(type==='carton'?91:96,cy);c.scale(scale,scale);
    oval(0,0,25,25,'#ffffff');
    draw('M-12 -10H12L10 9Q9 13 6 13H-6Q-9 13 -10 9Z',ink);
    draw('M-14 -14H14V-10H-14ZM0 -13V-19H10V-16H4V-13Z',dark);
    draw('M-6 -5V4Q-6 10 0 10Q6 10 6 4V-5H2V3Q2 6 0 6Q-2 6 -2 3V-5Z','#fff');
    result[key]=canvas.toDataURL('image/jpeg',.84).split(',')[1]
   }
   return result
  },styles);
  if(fs.existsSync(output))throw Error('Do not replace pinned JPEGs. Use new keys for new artwork.');
  fs.writeFileSync(output,JSON.stringify(images,null,1)+'\n')
 }finally{await browser.close()}
}
render().catch(e=>{console.error(e);process.exitCode=1});
