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
let serve,storage=false,quota=false,xp=false;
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
 if(path==='/rest/v1/rpc/udtl_bot94'||path==='/rest/v1/rpc/udtl_hub94')return reply({status:'ok',owner:false});
 if(path==='/rest/v1/rpc/udtl_owner_alert')return reply({items:[]});
 if(path==='/auth/v1/user')return token==='Bearer invalid'?reply({message:'expired'},401):reply({id:token.slice(7)});
 if(path==='/rest/v1/rpc/udtl_xp57'&&token!=='Bearer server'&&!xp)return reply({code:'PGRST202',message:'Not deployed'},404);
 if(['/rest/v1/rpc/udtl_tiers21','/rest/v1/rpc/udtl_xp57'].includes(path)&&token!=='Bearer server'){
  return reply({entries20:entries20.map(r=>({...r,author:'Bearer '+r.author===token?'self':r.author})),mod:token==='Bearer mod'})
 }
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
 .replace('../_shared/moderation.mjs',new URL('../_shared/moderation.mjs',moduleUrl).href)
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
assert.equal((await send('moderation_count')).error,'forbidden');
assert.deepEqual(await mod('moderation_count'),{count:1});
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

// An owner is derived from the caller's catalogue. Neither supplied role nor
// the most recent (or oldest visible) review can confer post ownership.
const web=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const edge=readFileSync(new URL('../supabase/functions/drink-duplicates/reports.mjs',import.meta.url),'utf8');
const cats=[...web.split('const categoryGroups=[')[1].split('const categories=')[0].matchAll(/^  \[([^\]]+)\]/gm)].map(x=>x[1]);
assert.equal(cats.length,6);
assert.equal(edge.split('const categories=new Set([')[1].split(']);')[0].replace(/\s/g,''),cats.join(',').replace(/\s/g,''));
const first={name:'Молочный',cat:'Кофе',author:'writer',grade:'A',at:10,image:'e'.repeat(36)};
entries20.push(first);
const original=ref(first),edit={source:original,cat:'Цикорий',name:'Цикорий с молоком',posts:true};
const dest=ref(edit);
const owner=(op,params)=>send(op,params,'writer');
const pinned=await owner('pin',{source:original,posts:true});
assert.equal(pinned.status,'pinned');
assert.equal(pinned.posts[original],first.image);
assert.equal((await owner('pin',{source:original})).version,pinned.version);
const secondReview={...first,at:15,author:'mod',image:'f'.repeat(36)};
entries20.push(secondReview);
first.at=35;first.image='9'.repeat(36);
assert.equal((await mod('correct',{...edit,version:pinned.version,author:'self',photo:first.image,account:'writer',mod:true})).error,'forbidden');
assert.equal((await mod('pin',{source:original})).error,'forbidden');
assert.equal((await owner('correct',{...edit,version:pinned.version-1})).error,'stale');
for(const change of [{name:'   '},{name:'a'.repeat(101)},{cat:'Еда'},{name:'Привет\nмир'}])
 assert.equal((await owner('correct',{...edit,version:pinned.version,...change})).error,'invalid');
assert.equal((await owner('correct',{...edit,version:pinned.version,cat:'Энергетики',name:'Adrenalin'})).error,'occupied');
const race2=await Promise.all([edit,{...edit,name:'Цикорий с какао'}].map(body=>owner('correct',{...body,version:pinned.version})));
assert.equal(race2.filter(x=>x.status==='corrected').length,1);
assert.equal(race2.filter(x=>x.error==='stale').length,1);
const saved=race2.find(x=>x.status==='corrected'),target=ref(saved.links[original]);
assert.equal(saved.posts[target],first.image);
assert.equal((await mod('links',{posts:true})).posts[target],first.image);
assert.deepEqual(Object.keys(saved).sort(),['links','posts','status','version']);
assert.equal((await mod('correct',{...edit,source:target,version:saved.version})).error,'forbidden');
const rename=await owner('correct',{...edit,source:target,version:saved.version,name:'ЦИКОРИЙ С МОЛОКОМ'});
assert.equal(rename.status,'corrected');
assert.equal(ref(rename.links[original]),dest);
assert.equal(rename.links[target].name,'ЦИКОРИЙ С МОЛОКОМ');
entries20.splice(entries20.indexOf(first),1);
assert.equal((await mod('links',{posts:true})).posts[dest],null);
assert.equal((await mod('correct',{...edit,source:dest,version:rename.version})).error,'forbidden');
const legacy={...first,name:'Старый пост',image:'g'.repeat(36)};
entries20.push(legacy,{...legacy,author:'reader',image:'h'.repeat(36),at:50});
assert.equal((await owner('correct',{...edit,source:ref(legacy),version:rename.version})).error,'forbidden');
xp=true;legacy.xpMeta={added:true};
assert.equal((await owner('pin',{source:ref(legacy)})).status,'pinned');
console.log('PASS post ownership, stale/invalid input, spoofed moderator, photo replacement, hidden author, XP creator, collisions and race')

// A second participant may preserve the original photo before reviewing.
// They cannot claim ownership, even if they write the next review first.
const unclaimed={name:'Колокольчик',cat:'Газированные напитки',author:'writer',grade:'A',at:10,image:'i'.repeat(36)};
entries20.push(unclaimed);
const key2=ref(unclaimed);
const anchor=await send('pin',{source:key2,author:'self',photo:secondReview.image,posts:true});
assert.equal(anchor.posts[key2],unclaimed.image);
entries20.push({...unclaimed,author:'reader',image:'j'.repeat(36),at:25});
const proposal={source:key2,cat:unclaimed.cat,name:'Колокольчик Лимон',version:anchor.version};
assert.equal((await send('correct',proposal)).error,'forbidden');
assert.equal((await owner('correct',proposal)).status,'corrected');
console.log('PASS the first guest review never takes ownership, including in Газированные напитки')

const soju={...first,cat:'Водка',name:'Соджу Персик',image:'k'.repeat(36)};
entries20.push(soju);
const correction={source:ref(soju),cat:'Соджу',name:soju.name,version:(await owner('links')).version};
const moved=await owner('correct',correction);
assert.equal(moved.status,'corrected');
assert.equal(moved.links[ref(soju)].cat,'Соджу');
console.log('PASS author can move an existing post to Соджу')

// Browser and Edge must classify an older catalogue's keys identically.
const partitions=src=>src.match(/const legacyCategories=new Map\([\s\S]*?\n\}/)[0].replace('export function','function');
assert.equal(partitions(web),partitions(edge));
for(const [cat,base,prefix,name,image] of [
 ['Газированные напитки','Лимонады','[UDTL1:G] ','Милкис','l'],
 ['Соджу','Саке','[UDTL1:S] ','Соджа','m'],
 ['Цикорий','Кофе','[UDTL1:C] ','Классика','n']
]){
 const row={...first,cat:base,name:prefix+name,image:image.repeat(36)};
 entries20.push(row);
 const source=ref({cat,name});
 const pinned=await owner('pin',{source,posts:true});
 assert.equal(pinned.status,'pinned');
 assert.equal(pinned.posts[source],row.image);
 assert.equal(pinned.posts[ref(row)],undefined)
}
console.log('PASS pins on extended categories use the public category and name')

{
 const normalization=src=>src.slice(src.indexOf('const sodaCategory='),src.indexOf('\n}',src.indexOf('function catalogueEntry(row)'))+2).replaceAll('export function','function');
 assert.equal(normalization(web),normalization(edge));
 const {reports,catalogueEntry,catalogueRefs}=await import('../supabase/functions/drink-duplicates/reports.mjs');
 const feijoa={cat:'Энергетики',name:'Lit Energy Фейхоа'};
 const soda={...feijoa,cat:'Газированные напитки'};
 assert.deepEqual(catalogueEntry(feijoa),soda);
 assert.equal(feijoa.cat,'Энергетики');
 assert.equal(ref(feijoa),ref(soda));
 assert.equal(catalogueRefs([])('Энергетики:litenergyфейхоа'),ref(soda));
 assert.equal(catalogueEntry({...feijoa,name:'Lit Energy Blueberry'}).cat,'Энергетики');
 assert.equal(catalogueEntry({...feijoa,name:'Фейхоа'}).cat,'Энергетики');
 const oldFanta={...first,cat:'Лимонады',name:'Фанта',author:'self'};
 const equivalent={...oldFanta,name:'[UDTL1:G] Fanta',author:'friend',image:'n'.repeat(36)};
 assert.equal(ref(catalogueEntry(oldFanta)),ref(catalogueEntry(equivalent)));
 const saved={version:3,links:{'Лимонады:фантаапельсин':{cat:'Лимонады',name:'Фанта'}},
  owners:{'Лимонады:fanta':{photo:oldFanta.image,account:null}},resolved:{}};
 const previous=await reports({op:'links',posts:true},{latest:async()=>structuredClone(saved)},'owner',
  async()=>({entries20:[oldFanta,equivalent]}));
 assert.equal(previous.posts['Газированные напитки:fanta'],oldFanta.image);
 assert.equal(previous.links['Газированные напитки:фантаапельсин'].cat,'Газированные напитки');
 console.log('PASS old category aliases, moderator links, creator pins and identical catalogue normalization')
}
