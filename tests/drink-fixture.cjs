// An original can with coloured stripes close to both edges of the label.
// Rendered locally, so the tests need no network or private photos.
function drawCan({width=1200,height=900,offset=.49,clipped=false,blank=false}={}){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.width=width;canvas.height=height;
 const room=ctx.createLinearGradient(0,0,width,height);
 room.addColorStop(0,'#adb9b2');room.addColorStop(.8,'#e7d4be');room.addColorStop(1,'#968373');
 ctx.fillStyle=room;ctx.fillRect(0,0,width,height);
 if(blank)return canvas.toDataURL('image/png');
 ctx.fillStyle='#95836e';ctx.fillRect(0,height*.68,width,height*.32);
 ctx.fillStyle='#a8947e';ctx.fillRect(0,height*.69,width,height*.31);
 const scale=Math.min(height/900,width/540);
 ctx.translate(clipped?scale*85:width*offset,height*.48);ctx.scale(scale,scale);
 ctx.fillStyle='#44322755';ctx.beginPath();ctx.ellipse(32,329,218,23,0,0,Math.PI*2);ctx.fill();
 const metal=ctx.createLinearGradient(-121,0,121,0);
 ['#758493','#fff','#acbac1','#657585','#f8fbff','#9199a1'].forEach((value,i)=>metal.addColorStop(i/5,value));
 ctx.fillStyle=metal;ctx.beginPath();ctx.roundRect(-123,-323,246,646,18);ctx.fill();
 ctx.beginPath();ctx.roundRect(-120,-329,240,13,6);ctx.fill();
 ctx.beginPath();ctx.roundRect(-139,-305,278,610,32);ctx.clip();
 ctx.fillStyle='#ea4e22';ctx.fillRect(-142,-305,284,610);
 ctx.fillStyle='#ff9e38';ctx.beginPath();ctx.arc(0,65,194,0,2*Math.PI);ctx.fill();
 ctx.fillStyle='#ffe299';ctx.beginPath();ctx.arc(0,144,177,0,2*Math.PI);ctx.fill();
 ctx.fillStyle='#db411d';ctx.beginPath();ctx.arc(0,215,164,0,2*Math.PI);ctx.fill();
 ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font='bold 72px sans-serif';ctx.fillText('SUN',0,-32);
 ctx.font='bold 21px sans-serif';ctx.fillText('O R A N G E',0,8);
 ctx.font='bold 23px sans-serif';ctx.fillText('UDTL',0,-202);ctx.fillText('330 ml',0,252);
 const gloss=ctx.createLinearGradient(-138,0,138,0);
 ['#45130066','#ffefd23f','#ffffff04','#641d0500','#350c0055'].forEach((c,i)=>gloss.addColorStop(i/4,c));
 ctx.fillStyle=gloss;ctx.fillRect(-140,-306,280,612);
 ctx.fillStyle='#05e4dc';ctx.fillRect(-133,-130,10,260);
 ctx.fillStyle='#3226ed';ctx.fillRect(123,-130,10,260);
 return canvas.toDataURL('image/png')
}
async function fixture(p,options={}){
 const url=await p.evaluate(drawCan,options);
 return {name:'sun.png',mimeType:'image/png',buffer:Buffer.from(url.split(',')[1],'base64')}
}
module.exports={drawCan,fixture};

// A tall, reflective can held at an angle. The hand touches both sides.
// The two rails near the edges are independent checks for accidental cuts.
function heldCan({mirror=false,grip=true,cover=false}={}){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.width=960;canvas.height=1280;
 if(mirror){ctx.translate(960,0);ctx.scale(-1,1)}
 function shade(x0,x1,colors){
  const g=ctx.createLinearGradient(x0,0,x1,0);
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
  return g
 }
 function round(x,y,w,h,r,fill){
  ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()
 }
 ctx.fillStyle=shade(0,960,['#ccd0c4','#a48b72','#6d503c']);ctx.fillRect(0,0,960,1280);
 ctx.fillStyle='#77522c';ctx.fillRect(0,0,960,145);
 ctx.fillStyle='#ac7235';ctx.beginPath();ctx.moveTo(960,357);ctx.lineTo(710,540);ctx.lineTo(960,1230);ctx.fill();
 ctx.fillStyle='#403c30';ctx.beginPath();ctx.ellipse(70,1160,337,340,-.36,0,Math.PI*2);ctx.fill();
 ctx.translate(503,510);ctx.rotate(-.166);
 if(grip){
  ctx.fillStyle=shade(-405,-68,['#e7b08a','#c08465','#774633']);
  ctx.beginPath();ctx.moveTo(-810,654);ctx.lineTo(-365,216);
  ctx.bezierCurveTo(-360,-15,-308,-181,-204,-259);
  ctx.quadraticCurveTo(-148,-281,-152,-156);
  ctx.lineTo(-220,-40);ctx.lineTo(-75,-64);ctx.lineTo(70,381);
  ctx.lineTo(-207,398);ctx.lineTo(-590,896);ctx.fill();
  for(const [x,y,w,h] of [[125,-136,78,68],[107,-35,115,96],[109,75,95,84],[106,163,87,68]]){
   round(x,y,w,h,h*.46,shade(141,x+w,['#824530','#c17850','#f2af79','#995333']))
  }
  ctx.strokeStyle='#e49b72';ctx.lineWidth=28;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(149,207);ctx.lineTo(184,272);ctx.lineTo(209,279);ctx.stroke()
 }
 const metal=shade(-139,139,['#4a4645','#f8ede0','#8c877f','#e7e1d4','#756451']);
 round(-139,-474,278,949,41,metal);
 ctx.fillStyle=metal;ctx.beginPath();ctx.ellipse(0,-441,139,54,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#262328';ctx.beginPath();ctx.ellipse(0,-437,134,48,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle=metal;ctx.beginPath();ctx.ellipse(0,449,138,40,0,0,Math.PI*2);ctx.fill();
 const ink=shade(-160,160,['#353134','#191620','#423f47','#17151d','#302f37','#161522','#494750','#222129','#292734']);
 round(-160,-436,320,892,54,ink);
 ctx.fillStyle='#c1a669';ctx.textAlign='center';ctx.font='bold 33px sans-serif';ctx.fillText('U D T L',0,-345);
 ctx.fillStyle='#f4f1e7';ctx.font='italic bold 60px sans-serif';ctx.fillText('NIGHT',0,-258);
 ctx.fillStyle='#be9b57';ctx.beginPath();ctx.moveTo(60,-169);ctx.lineTo(-92,67);ctx.lineTo(-19,48);ctx.lineTo(-68,224);ctx.lineTo(97,-42);ctx.lineTo(22,-19);ctx.fill();
 ctx.font='bold 23px sans-serif';ctx.fillText('ENERGY',0,364);
 for(const x of [-154,147]){
  ctx.fillStyle='#e7c366';ctx.fillRect(x,-304,7,631)
 }
 if(cover)round(-221,-214,123,190,45,'#d79673');
 return canvas.toDataURL('image/png')
}
module.exports.heldCan=heldCan;
