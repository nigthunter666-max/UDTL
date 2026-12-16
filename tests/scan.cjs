const path=require('node:path');
const assert=require('node:assert/strict');
const ean=path.join(__dirname,'fixtures/ean13.png');
async function taste(page,values=[4,2,5,3]){
 const groups=page.locator('.taste-fields fieldset');
 assert.equal(await groups.count(),4);
 for(let i=0;i<4;i++)await groups.nth(i).locator('input[value="'+values[i]+'"]').check()
}
async function scan(page,product){
 if(product)await page.evaluate(({cat,name})=>{
  window.barcodeMock=(_,body)=>{
   if(body.code!=='4006381333931')throw Error('wrong GTIN');
   return {data:{drink:{cat,name}}}
  }
 },product);
 await page.setInputFiles('#scan-photo',ean);
 await page.locator('#scanner').waitFor({state:'detached'});
 await page.waitForSelector('.product-card,.drink #edit');
 if(await page.locator('.drink #edit').count())await page.click('#edit');
 await page.waitForSelector('.product-card');
 assert.equal(await page.locator('#name,#cat,#file').count(),0)
}
async function resume(page){
 await page.click('.drafts summary');
 await page.locator('.drafts button').first().click();
 await page.waitForSelector('.product-card')
}
module.exports={scan,resume,taste};
async function edit(page,{tasteRequired=true}={}){
 const product={cat:await page.textContent('.drink-info small'),name:await page.textContent('h1')};
 const first=await page.textContent('#edit')==='Оценить напиток';
 await page.click('#edit');
 if(first)await scan(page,product);
 else{
  assert.equal(await page.locator('#scanner,#rescan,.product-code').count(),0);
  await page.waitForSelector('.product-card');
  assert.equal(await page.textContent('#send'),'Сохранить изменения')
 }
 assert.equal(await page.textContent('.product-card h2'),product.name);
 assert.equal(await page.textContent('.product-cat'),product.cat)
 assert.equal(await page.locator('.taste-panel').count(),tasteRequired?1:0);
 if(tasteRequired&&!await page.locator('.taste-fields input:checked').count())await taste(page)
}
module.exports.edit=edit;
// Feed a catalogue response to the browser on first load and after reloads.
// Only the local transport is mocked. The decoder still reads the PNG.
async function register(page,rows){
 const install=rows=>{
  window.barcodeMock=(_,body)=>{
   const drink=rows[body.code];
   if(!drink)return {data:{error:'not_found'}};
   if(!drink.off)return {data:{drink}};
   if(body.op==='product')sessionStorage.setItem(body.code,'ok');
   if(!sessionStorage.getItem(body.code))return {data:{drink:null}};
   const image=document.createElement('canvas').toDataURL('image/jpeg').split(',')[1];
   return {data:{drink,image:body.op==='product'?image:undefined}}
  };
  window.photoUpload=async form=>{
   const args=JSON.parse(form.get('entry')),ref=rows[args.code];
   if(args.name!==ref.name||args.cat!==ref.cat||!ref.off)throw Error('wrong product');
   args.image=btoa(String.fromCharCode(...new Uint8Array(await form.get('photo').arrayBuffer())));
   return {data:await window.supabase.createClient().rpc(args.xp?'udtl_xp57':'udtl_tiers21',{op:'save',args,catalog_photo:true})}
  }
 };
 await page.addInitScript(install,rows);
 await page.evaluate(install,rows)
}
module.exports.register=register;
