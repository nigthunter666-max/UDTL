// Developer contact sheet. No atlas of unreleased art is shipped to the app.
// Usage: node tools/render-cups.cjs /tmp/udtl-badges.png
const {chromium}=require('playwright');
const path=require('node:path');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const page=await browser.newPage();
  for(const name of ['cup-levels.js','workshop/badges.js']){
   await page.addScriptTag({path:path.join(__dirname,'..',name)})
  }
  const data=await page.evaluate(()=>{
   const sheet=document.createElement('canvas'),canvas=document.createElement('canvas');
   const size=256,cols=5;
   sheet.width=cols*size;sheet.height=Math.ceil(cupLevels.max/cols)*size;
   canvas.width=canvas.height=size;
   const ctx=sheet.getContext('2d');
   for(let j=0;j<cupLevels.max;j++){
    cupBadges.draw(canvas,j+1);ctx.drawImage(canvas,j%cols*size,Math.floor(j/cols)*size)
   }
   return sheet.toDataURL()
  });
  fs.writeFileSync(process.argv[2]||'udtl-badges.png',Buffer.from(data.split(',')[1],'base64'))
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
