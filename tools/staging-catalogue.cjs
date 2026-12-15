// Session-local queue and catalogue. Never call external services from staging.
const fs=require('node:fs');
const path=require('node:path');
module.exports=async function stageCatalogue(){
 const {gtin}=await import('../supabase/functions/drink-barcode/product.mjs');
 const {seededProduct,catalogueStats,archiveJPEG}=await import('../supabase/functions/drink-barcode/seed.mjs');
 const {resolveCode}=await import('../supabase/functions/drink-barcode/registry.mjs');
 const {encodePhoto}=await import('../supabase/functions/drink-barcode/photos.mjs');
 const samples=new Map();
 for(const [code] of require('./catalogue/reviewed.json')){
  const bytes=fs.readFileSync(path.join(__dirname,'../tests/fixtures/catalogue',code+'.jpg'));
  samples.set(gtin(code),await encodePhoto(archiveJPEG(code,bytes)))
 }
 function session(client){
  const mem=new Map();
  const files={
   read:async p=>mem.get(p)||null,
   async insert(p,v){if(!mem.has(p))mem.set(p,v);return mem.get(p)},
   remove:async p=>mem.delete(p),
   pending:async()=>[...mem.keys()].filter(k=>k.startsWith('pending/')).map(k=>k.slice(8))
  };
  const store={...files,files};
  const context={offline:true,actor:'staging-user',isModerator:async()=>true};
  return async(name,args)=>{
   if(name==='publish-rating'&&args.entry){
    const {entry,image}=args;
    const product=await store.read('codes/'+gtin(entry.code)+'.json');
    if(!product)return client.functions.invoke(name,{body:args});
    if(product.name!==entry.name||product.cat!==entry.cat||
       (product.sha&&(await files.read('photos/'+product.sha+'.json'))?.image!==image))return {error:'mismatch'};
    return {data:await client.rpc('udtl_xp57',{op:'save',args:{...entry,image},catalog_photo:true})}
   }
   if(name!=='drink-barcode')return client.functions.invoke(name,{body:args});
   if(['status','suggest','queue','approve','reject'].includes(args.op))return {data:await resolveCode(args,store,context)};
   const code=gtin(args.code);
   if(!code)return {data:{error:'invalid_code'}};
   const existing=await client.functions.invoke(name,{body:args});
   if(existing.data.drink)return existing;
   const key='codes/'+code+'.json';
   let entry=await store.read(key);
   if(!entry&&args.op==='product'){
    entry=await seededProduct(code);
    if(!entry)return {data:{error:await files.read('pending/'+code+'.json')?'pending':'not_found'}};
    if(entry.art)return {data:await resolveCode(args,store,context)};
    const photo=samples.get(entry.label?gtin(entry.label):code);
    if(photo){
     await files.insert('photos/'+photo.sha+'.json',photo);
     entry.sha=photo.sha
    }
    await store.insert(key,entry)
   }
   if(entry&&!entry.sha){
    const {name,cat,off}=entry;
    return {data:{drink:{name,cat,off},sample:args.op==='product'}}
   }
   // A registered product has a local image. No remote fallback is permitted.
   if(args.op==='product'&&(!entry?.sha||!await files.read('photos/'+entry.sha+'.json')))return {data:{error:'demo_only'}};
   return {data:await resolveCode(args,store,context)}
  }
 }
 return {session,catalogueStats}
}
