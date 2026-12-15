// Node 24, @supabase/supabase-js 2.120.0. All requests terminate at the in-memory service below.
import {stripTypeScriptTypes,createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const keys={SUPABASE_URL:'https://mock.test',SUPABASE_ANON_KEY:'test-anon',SUPABASE_SERVICE_ROLE_KEY:'test-service'};
let serve,storage=false;
globalThis.Deno={env:{get:k=>keys[k]},serve:callback=>{serve=callback}};
const media=new Map(),entry={author:'self',name:'Тест',cat:'Вода',image:'a'.repeat(36)};
const bucket='udtl-drink-codes-v1';
const reply=(data,status=200)=>Response.json(data,{status});
globalThis.fetch=async (url,options)=>{
 const req=new Request(url,options),path=new URL(req.url).pathname;
 const token=req.headers.get('authorization');
 if(path==='/auth/v1/user'&&token==='Bearer client')return reply({id:'person'});
 if(new URL(req.url).hostname==='world.openfoodfacts.org'){
  assert.equal(token,null);
  const code=path.split('/').pop().split('.')[0];
  return reply({status:1,product:{code,product_name:'Тест',categories_tags:['en:waters'],
   image_front_url:'https://images.openfoodfacts.org/images/products/'+code+'/front_ru.24.400.jpg'}})
 }
 if(new URL(req.url).hostname==='images.openfoodfacts.org'){
  assert.equal(token,null);
  const jpeg=Buffer.alloc(64);jpeg.set([255,216,255]);
  return new Response(jpeg,{headers:{'content-type':'image/jpeg'}})
 }
 if(token!=='Bearer test-service')throw Error('wrong session');
 if(path==='/storage/v1/bucket/'+bucket)return storage?reply({public:false}):reply({message:'Bucket not found',statusCode:'404'},400);
 if(path==='/storage/v1/bucket'&&req.method==='POST'){
  const {public:pub,id}=await req.json();assert.equal(pub,false);assert.equal(id,bucket);storage=true;return reply({name:bucket})
 }
 if(path.startsWith('/storage/v1/object/')){
  const id=path.split(bucket+'/')[1];
  if(req.method==='GET'){
   if(!storage)return reply({message:'Bucket not found',statusCode:'404',code:'NoSuchBucket'},400);
   if(!media.has(id))return reply({message:'Object not found',statusCode:'404',code:'NoSuchKey'},400);
   return reply(media.get(id));
  }
  assert.equal(req.headers.get('x-upsert'),'false');
  if(media.has(id))return reply({error:'Already exists'},409);
  media.set(id,await req.json());return reply({Id:id,Key:id})
 }
 throw Error('unhandled '+path)
};
const moduleUrl=new URL('../supabase/functions/drink-barcode/index.ts',import.meta.url);
const sdk=pathToFileURL(createRequire(import.meta.url).resolve('@supabase/supabase-js')).href;
const source=readFileSync(moduleUrl,'utf8')
 .replace('npm:@supabase/supabase-js@2.120.0',sdk)
 .replace('./registry.mjs',new URL('./registry.mjs',moduleUrl).href);
await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const send=async(op,code)=>{
 const req=new Request('https://mock.test/functions/v1/drink-barcode',{method:'POST',headers:{origin:'https://nigthunter666-max.github.io',authorization:'Bearer client','content-type':'application/json'},body:JSON.stringify({op,code,photo:entry.image})});
 const result=await serve(req);return await result.json()
};
assert.deepEqual(await send('lookup','96385074'),{drink:null});
for(const code of ['96385074','4006381333931']){
 assert.deepEqual(await send('link',code),{error:'scan_required'});
 const result=await send('product',code);
 const drink={cat:'Вода',name:'Тест',flavour:'',off:code};
 assert.deepEqual(result.drink,drink);assert(result.image.startsWith('/9j/'));
 assert.deepEqual(await send('lookup',code),{drink});
}
assert.equal(media.size,2);
assert.equal((await send('product','96385073')).error,'invalid_code');
console.log('PASS real Supabase client, isolated simulated transport, first-use private bucket, catalogue registration and lookup')
