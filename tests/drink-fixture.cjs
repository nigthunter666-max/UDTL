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
