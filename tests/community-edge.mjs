// Exercise the real edge handler with Supabase JS and in-memory HTTP fixtures.
import assert from 'node:assert/strict';
import {stripTypeScriptTypes,createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
const config={SUPABASE_URL:'https://mock.test',SUPABASE_ANON_KEY:'test',SUPABASE_SERVICE_ROLE_KEY:'server'};
const mirrored=[];
const files=new Map(),storage='udtl-community-v1',photo='bbbbbbbb-1111-2222-3333-aaaaaaaaaaaa';
let profileReads=0,handler,ready=false,accepted=false,ambiguous=false;
globalThis.Deno={env:{get:k=>config[k]},serve:callback=>handler=callback};
const reply=(data,status=200)=>Response.json(data,{status});
const missing=()=>reply({message:'Not found',statusCode:'404'},400);
globalThis.fetch=async (url,options)=>{
 const req=new Request(url,options),path=new URL(req.url).pathname,who=req.headers.get('authorization').slice(7);
 if(path==='/rest/v1/rpc/udtl_bot94'||path==='/rest/v1/rpc/udtl_hub94')return reply({status:'ok',owner:false});
 if(path==='/rest/v1/rpc/udtl_owner_alert')return reply({items:[]});
 if(path==='/auth/v1/user')return who==='invalid'?reply({message:'expired'},401):reply({id:who});
 if(path==='/rest/v1/rpc/udtl_tiers21'&&who!=='server')return reply({
  mod:who==='mod',entries20:who==='hidden'?[]:[{author:who==='writer'?'self':'other',image:photo},...(ambiguous?[{author:'twin',image:photo}]:[])]
 });
 if(path==='/rest/v1/rpc/udtl_social35'&&who!=='server'){
  const {op,target}=await req.json();
  const friend={id:'123456789',name:'Тёзка',status:accepted?'friend':'outgoing',ticket:'1'};
  if(op==='view'&&who==='limited')return reply({error:'limit'});
  if(op==='view'&&who==='writer')return reply({error:'self'});
  if(op==='view'&&target===friend.id)return reply(accepted?{...friend,photos:[photo]}:friend);
  return reply({id:who==='writer'?friend.id:'222222222',items:who==='writer'?[]:[friend]})
 }
 assert.equal(who,'server');
 if(path==='/rest/v1/rpc/udtl_profile_author1103'){
  const body=await req.json();
  assert.equal(body.photo,photo);
  if(body.reply!==null&&body.reply!==7)return reply(null);
  return reply('123456789')
 }
 if(path==='/rest/v1/rpc/udtl_profile_inputs1103'){
  profileReads++;
  assert.deepEqual(await req.json(),{actor:'reader',target:'123456789'});
  const at=Date.UTC(2026,11,16,12);
  return reply({id:'123456789',avatar:'v'.repeat(36),secret:'private',snapshot:{
   entries20:[{cat:'Энергетики',name:'Test',grade:'A',image:photo,at,body:'Отзыв',xpMeta:{first:at}}],
   xpNow:at+1,xpHistory:[],xpBonus:1220,otherGrants:[{at:at-1,points:1220}]
  }})
 }
 if(path.endsWith('/udtl-profile-style-v1/profiles/123456789.json'))
  return reply({title:'taster',badges:['star'],pick:{month:'2026-12',image:'removed'},privateKey:'private'});
 if(path==='/rest/v1/rpc/udtl_level_inputs186'){
  const {actor,targets}=await req.json();
  assert.equal(actor,'reader');
  assert.deepEqual(targets,['123456789']);
  const at=Date.UTC(2026,11,16,12);
  return reply(accepted?[{id:targets[0],snapshot:{
   entries20:[{cat:'Энергетики',name:'Test',grade:'A',image:photo,at,body:'Отзыв',xpMeta:{first:at}}],
   xpNow:at+1,xpHistory:[],xpBonus:1220,otherGrants:[{at:at-1,points:1220}]
  }}]:[])
 }
 if(path==='/storage/v1/object/list/udtl-drink-duplicates-v1')return reply([{name:'000000000002.json'}]);
 if(path.endsWith('/udtl-drink-duplicates-v1/decisions/000000000002.json'))return reply({
  version:2,links:{'Чай:тест':{cat:'Чай',name:'Улун',private:'excluded'}},owners:{private:'excluded'}
 });
 if(path==='/rest/v1/rpc/udtl_catalogue_rules1105'){mirrored.push(await req.json());return reply(null)}
 if(path==='/storage/v1/bucket/'+storage)return ready?reply({public:false}):missing();
 if(path==='/storage/v1/bucket'){const b=await req.json();assert.equal(b.public,false);ready=true;return reply({name:storage})}
 if(path==='/storage/v1/object/list/'+storage){
  const {prefix}=await req.json();
  return reply([...files.keys()].filter(k=>k.startsWith(prefix+'/')).sort().reverse().slice(0,1).map(k=>({name:k.split('/').pop()})))
 }
 if(path==='/storage/v1/object/'+storage&&req.method==='DELETE'){
  for(const name of (await req.json()).prefixes)files.delete(name);
  return reply([])
 }
 if(path.startsWith('/storage/v1/object/'+storage+'/')){
  const name=path.split(storage+'/')[1];
  if(req.method==='GET')return files.has(name)?reply(files.get(name)):missing();
  assert.equal(req.headers.get('x-upsert'),'false');
  const data=await req.json();
  if(files.has(name))return reply({error:'Already exists'},409);
  files.set(name,data);return reply({Id:name,Key:name})
 }
 throw Error('unhandled '+path)
};
const moduleUrl=new URL('../supabase/functions/community/index.ts',import.meta.url);
const sdk=pathToFileURL(createRequire(import.meta.url).resolve('@supabase/supabase-js')).href;
const source=readFileSync(moduleUrl,'utf8')
 .replace('../_shared/moderation.mjs',new URL('../_shared/moderation.mjs',moduleUrl).href).replace('npm:@supabase/supabase-js@2.120.0',sdk)
 .replace('./levels.mjs',new URL('./levels.mjs',moduleUrl).href)
 .replace('./community.mjs',new URL('./community.mjs',moduleUrl).href);
await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const send=async(op,body={},who='reader')=>{
 const req=new Request('https://mock.test/functions/v1/community',{method:'POST',headers:{origin:'https://nigthunter666-max.github.io',authorization:'Bearer '+who,'content-type':'application/json'},body:JSON.stringify({op,...body})});
 return (await handler(req)).json()
};
assert.equal((await send('feed',{},'invalid')).error,'auth');
assert.equal((await send('author',{photo})).id,'123456789','new post before contact sync');
assert.equal((await send('author',{photo,reply:7},'writer')).error,'self');
assert.equal((await send('author',{photo,reply:7})).id,'123456789');
assert.equal((await send('author',{photo,reply:8})).error,'unknown');
assert.equal((await send('author',{photo,reply:'7'})).error,'unknown');
const target='123456789';
assert.equal((await send('profile',{target},'invalid')).error,'auth');
assert.equal((await send('profile',{target},'limited')).error,'limit');
assert.equal((await send('profile',{target},'writer')).error,'self');
assert.equal((await send('profile',{target:'self'})).error,'bad_id');
assert.equal((await send('profile',{target:'666666666'})).error,'unknown');
assert.equal(profileReads,0);
assert.equal(mirrored.length,0);
assert.deepEqual(await send('profile',{target,actor:'writer',status:'friend',photos:[]}),{
 id:target,name:'Тёзка',status:'outgoing',ticket:'1',photos:[photo],level:12,
 avatar:'v'.repeat(36),style:{title:'taster',badges:['star']}
});
assert.equal(profileReads,1);
assert.deepEqual(mirrored,[{revision:2,links:{'Чай:тест':{cat:'Чай',name:'Улун'}}}]);
console.log('PASS member access, author before sync, public level only, protected lists and quota');
assert.equal((await send('register',{id:'999999999',photos:[]},'writer')).ok,true);
assert.equal((await send('author',{photo})).id,'123456789');
assert.equal((await send('author',{photo})).photos,undefined);
assert.equal((await send('author',{photo},'writer')).error,'unknown');
assert.equal((await send('author',{photo},'hidden')).error,'unknown');
ambiguous=true;assert.equal((await send('author',{photo})).error,'unknown');ambiguous=false;
assert.deepEqual((await send('feed')).friends,[]);
accepted=true;assert.deepEqual((await send('feed')).friends,[{id:'123456789',name:'Тёзка',photos:[photo]}]);
const targets=['123456789','123456789'];
assert.equal((await send('levels',{targets},'invalid')).error,'auth');
assert.equal((await send('levels',{targets:['reader']})).error,'invalid');
assert.deepEqual(await send('levels',{targets,actor:'writer',links:{},version:99}),{levels:[{id:'123456789',xp:1290,
 promotions:[{at:Date.UTC(2026,11,16,12),image:photo,level:12}]}]});
accepted=false;assert.deepEqual((await send('feed')).friends,[]);
assert.deepEqual(await send('levels',{targets}),{levels:[]});
console.log('PASS auth, contacts, ambiguous/hidden authors and confirmed friends only');
const item={list:'favorites',id:'Чай:улун',saved:true,rev:0};
const sync=(changes=[],stage=1)=>send('sync',{account:'reader',changes,views:[{level:3,stage}]});
const {items:[first]}=await sync([item],3);
assert.ok(first.rev>0);
const remove={...first,saved:false};
const deleted=await sync([remove]);
assert.equal(deleted.items[0].saved,false);assert.equal(deleted.views[3],3);
assert.equal((await sync([item])).items[0].saved,false);
await Promise.all([sync([{...item,rev:deleted.items[0].rev}]),sync([{...item,list:'wishlist'}])]);
assert.equal((await sync()).items.length,2);
assert.ok((await sync([remove])).items.every(x=>x.saved));
assert.equal((await send('sync',{account:'reader'},'writer')).error,'account');
assert.deepEqual(await send('sync',{account:'writer'},'writer'),{items:[],views:{},maxCupLevel:20,categories:[]});
assert.equal((await sync([],4)).error,'invalid');
const views=Array.from({length:20},(_,i)=>({level:i+1,stage:3}));
const gallery=await send('sync',{account:'reader',views});
assert.equal(gallery.maxCupLevel,20);
assert.deepEqual(Object.values(gallery.views),Array(20).fill(3));
assert.equal((await send('sync',{account:'reader',views:[{level:21,stage:1}]})).error,'invalid');
assert.equal((await send('sync',{account:'reader',views:[...views,views[0]]})).error,'invalid');
assert.equal((await sync()).views[20],3);
console.log('PASS account isolation, two concurrent devices, stale retry, deletion and monotonic views');
const suggestion={name:'Комбуча',section:0};
assert.equal((await send('suggest',{...suggestion,name:'СоДжу'})).error,'duplicate');
assert.equal((await send('suggest',{...suggestion,name:'<b>test'})).error,'invalid');
const pending=await send('suggest',suggestion);const {id}=pending.requests[0];
assert.equal(pending.requests[0].status,'pending');
assert.deepEqual((await send('mine',{},'writer')).requests,[]);
assert.equal((await send('suggest',{...suggestion,name:'ком-бу ча'})).error,'duplicate');
assert.equal((await send('approve',{id,mod:true})).error,'forbidden');
assert.equal((await send('queue')).error,'forbidden');
assert.equal((await send('moderation_count')).error,'forbidden');
assert.deepEqual(await send('moderation_count',{},'mod'),{count:1});
assert.deepEqual((await send('categories')).categories,[]);
assert.equal((await send('queue',{},'mod')).requests[0].id,id);
assert.deepEqual((await send('approve',{id},'mod')).categories,[suggestion]);
assert.equal((await send('reject',{id},'mod')).error,'changed');
assert.deepEqual((await sync()).categories,[suggestion]);
assert.equal((await send('mine')).requests[0].status,'approved');
const next=await send('suggest',{...suggestion,name:'Тоники'});
const other=next.requests.find(x=>x.status==='pending');
assert.deepEqual((await send('reject',{id:other.id},'mod')).requests,[]);
assert.equal((await send('mine')).requests.find(x=>x.id===other.id).status,'rejected');
console.log('PASS duplicate names, private proposals, approvals, rejection and shared categories')

assert.equal(mirrored.length,1);
