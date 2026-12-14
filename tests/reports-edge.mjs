// Node 24, @supabase/supabase-js 2.120.0. Only an in-memory Storage and catalogue.
import {stripTypeScriptTypes,createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {ref} from '../supabase/functions/drink-duplicates/reports.mjs';
// Compare the complete list so adding an alias to only one side fails CI.
const aliases=src=>src.match(/for\(const \[cat,\.\.\.names\] of \[[\s\S]*?\]\)\{/)[0];
assert.equal(aliases(readFileSync(new URL('../index.html',import.meta.url),'utf8')),
 aliases(readFileSync(new URL('../supabase/functions/drink-duplicates/reports.mjs',import.meta.url),'utf8')));
const credentials={SUPABASE_URL:'https://mock.test',SUPABASE_ANON_KEY:'test-anon',SUPABASE_SERVICE_ROLE_KEY:'server'};
let serve,storage=false,quota=false;
globalThis.Deno={env:{get:k=>credentials[k]},serve:callback=>{serve=callback}};
const media=new Map(),entries20=['Адреналин','Адреналин Раш','Раш','Rush','Раш Zero'].map((name,i)=>({
 name,cat:i===2?'Лимонады':'Энергетики',grade:'A',author:String(i),image:String(i).repeat(36)
}));
const [a,alias,b,c,d]=entries20.map(ref);
assert.equal(a,alias);
const bucket='udtl-drink-duplicates-v1';
const reply=(data,status=200)=>Response.json(data,{status});
const missing=()=>reply({message:'Not found',statusCode:'404'},400);
globalThis.fetch=async (url,options)=>{
 const req=new Request(url,options),path=new URL(req.url).pathname;
 const token=req.headers.get('authorization');
 if(path==='/auth/v1/user')return token==='Bearer invalid'?reply({message:'expired'},401):reply({id:token.slice(7)});
 if(path==='/rest/v1/rpc/udtl_tiers21'&&token!=='Bearer server')return reply({entries20,mod:token==='Bearer mod'});
 if(token!=='Bearer server')throw Error('wrong session');
 if(path==='/storage/v1/bucket/'+bucket)return storage?reply({public:false}):missing();
 if(path==='/storage/v1/bucket'&&req.method==='POST'){
  const {public:pub,id}=await req.json();assert.equal(pub,false);assert.equal(id,bucket);storage=true;return reply({name:bucket})
 }
 if(path==='/storage/v1/object/list/'+bucket){
  if(!storage)return missing();
  const {prefix,offset=0,limit,sortBy}=await req.json();
  if(quota&&prefix.startsWith('daily/'))return reply(Array(12).fill({name:'slot'}));
  const names=[...media.keys()].filter(k=>k.startsWith(prefix+'/')).map(k=>({name:k.split('/').at(-1)}));
  if(sortBy?.order==='desc')names.reverse();
  return reply(names.slice(offset,offset+limit))
 }
 if(path.startsWith('/storage/v1/object/'+bucket+'/')){
  const id=path.split(bucket+'/')[1];
  if(req.method==='GET')return media.has(id)?reply(media.get(id)):missing();
  assert.equal(req.headers.get('x-upsert'),'false');
  if(media.has(id))return reply({error:'Already exists'},409);
  const body=await req.json();
  if(media.has(id))return reply({error:'Already exists'},409);
  media.set(id,body);return reply({Id:id,Key:id})
 }
 throw Error('unhandled '+path)
};
const moduleUrl=new URL('../supabase/functions/drink-duplicates/index.ts',import.meta.url);
const sdk=pathToFileURL(createRequire(import.meta.url).resolve('@supabase/supabase-js')).href;
const source=readFileSync(moduleUrl,'utf8')
 .replace('npm:@supabase/supabase-js@2.120.0',sdk)
 .replace('./reports.mjs',new URL('./reports.mjs',moduleUrl).href);
await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const send=async(op,body={},actor='reader')=>{
 const req=new Request('https://mock.test/functions/v1/drink-duplicates',{method:'POST',headers:{origin:'https://nigthunter666-max.github.io',authorization:'Bearer '+actor,'content-type':'application/json'},body:JSON.stringify({op,...body})});
 const result=await serve(req);return await result.json()
};
const mod=(op,body)=>send(op,body,'mod');
assert.equal((await send('report',{a,b},'invalid')).error,'auth');
assert.equal((await send('queue',{mod:true})).error,'forbidden');
assert.equal((await send('report',{a,b:alias})).error,'invalid');
assert.equal((await send('report',{a,b:'bad'})).error,'stale');
assert.equal((await send('report',{a,b,note:'X'.repeat(181)})).error,'invalid');
assert.deepEqual(await send('links'),{version:0,links:{}});
assert.equal((await send('report',{a,b,note:'Отличается только написание'})).status,'sent');
assert.equal((await send('report',{a:b,b:a},'other')).status,'pending');
assert.deepEqual(await send('links'),{version:0,links:{}});
let queue=await mod('queue');
assert.equal(queue.items.length,1);const id=queue.items[0].id;
assert.equal((await send('merge',{id,keep:a,mod:true})).error,'forbidden');
assert.equal((await mod('merge',{id,keep:c,version:0})).error,'invalid');
const race=await Promise.all([mod('merge',{id,keep:a,version:0}),mod('merge',{id,keep:a,version:0})]);
assert.equal(race.filter(x=>x.status==='merged').length,1);
assert.equal((await mod('reject',{id})).error,'reviewed');
assert.equal((await mod('queue')).items.length,0);
assert.equal((await send('report',{a,b})).error,'stale');
quota=true;
assert.equal((await send('report',{a,b:c})).error,'limit');
quota=false;
await send('report',{a,b:c});
const second=(await mod('queue')).items[0];
assert.equal((await mod('merge',{id:second.id,keep:c,version:1})).status,'merged');
const result=await send('links');
assert.deepEqual(Object.keys(result).sort(),['links','version']);
for(const original of [a,b,c])assert.equal(ref(result.links[original]),c);
assert.equal((await send('report',{a:c,b:d})).status,'sent');
const last=(await mod('queue')).items[0];
assert.equal((await mod('reject',{id:last.id,version:2})).status,'rejected');
assert.equal((await send('report',{a:d,b:c})).status,'reviewed');
assert.deepEqual((await send('links')).links,result.links);
assert.equal(media.size>0,true);
console.log('PASS auth, role, valid pair, reversed duplicates, rate limit, concurrent moderators, transitive links, rejection and public response')
