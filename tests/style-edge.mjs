// Node 24, @supabase/supabase-js 2.120.0. All RPCs, Auth and Storage stay in memory.
import {stripTypeScriptTypes,createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {canWear,validStyle} from '../supabase/functions/profile-style/styles.mjs';
import {series} from '../supabase/functions/profile-style/energy121.mjs';
let records={};
const proof={earned:{finished:1,hits:9,perfect:0},league:{table:[{me:true,wins:3},{me:false,wins:10}],awards:[{wins:6}]}};
let serve,storage=false,accepted=true,unavailable=false,legacy=false,links={};
const origin='https://nigthunter666-max.github.io';
const credentials={SUPABASE_URL:'https://mock.test',SUPABASE_ANON_KEY:'test-anon',SUPABASE_SERVICE_ROLE_KEY:'server'};
globalThis.Deno={env:{get:k=>credentials[k]},serve:callback=>{serve=callback}};
const issued=new Map(),media=new Map(),bucket='udtl-profile-style-v1';
const reply=(data,status=200)=>Response.json(data,{status});
const missing=()=>reply({message:'Not found',statusCode:'404'},400);
const base={cat:'Чай',name:'Чай',grade:'A',image:'x'.repeat(36),author:'self',body:'Вкусно',at:10};
let entries20=[base,{...base,name:'Кофе',cat:'Кофе',body:''},{...base,author:'other',name:'Другой'}];
const ids={alice:'123456789',bob:'987654321'};
globalThis.fetch=async (url,options)=>{
 const req=new Request(url,options),path=new URL(req.url).pathname,who=req.headers.get('authorization')?.slice(7);
 if(path==='/auth/v1/user')return ids[who]?reply({id:who}):reply({message:'expired'},401);
 if(path==='/rest/v1/rpc/udtl_social35'&&ids[who]){
  if(legacy)return reply({code:'PGRST202',message:'undefined'},404);
  const peer=who==='alice'?'bob':'alice';
  return reply({id:ids[who],items:[{id:ids[peer],status:accepted?'friend':'incoming'}]})
 }
 if(path==='/rest/v1/rpc/udtl_compass100'&&ids[who])return reply({serial:who==='alice'?12:19});
 if(path==='/rest/v1/rpc/udtl_play99'&&ids[who])return reply(proof);
 if(path==='/rest/v1/rpc/udtl_records98'&&ids[who])return reply(records);
 if(path==='/rest/v1/rpc/udtl_hub94'&&who==='server'){
  const {actor,action}=await req.json();
  assert.equal(action,'role');return reply({owner:actor==='alice'})
 }
 if(path==='/rest/v1/rpc/udtl_tiers21'&&ids[who])return reply({entries20});
 if(path==='/rest/v1/rpc/udtl_collector110'&&ids[who])return reply({owned:issued.get(who)||[]});
 if(path==='/rest/v1/rpc/udtl_issue110'&&who==='server'){
  const {actor,badges}=await req.json();issued.set(actor,badges);return reply(badges)
 }
 if(who!=='server')throw Error('wrong session');
 if(path==='/storage/v1/bucket/'+bucket)return storage?reply({public:false}):missing();
 if(path==='/storage/v1/bucket'&&req.method==='POST'){
  const {public:pub,id}=await req.json();assert.equal(pub,false);assert.equal(id,bucket);storage=true;return reply({name:bucket})
 }
 if(path==='/storage/v1/object/list/udtl-drink-duplicates-v1')return reply([{name:'1.json'}]);
 if(path==='/storage/v1/object/udtl-drink-duplicates-v1/decisions/1.json')return reply({links});
 if(path.startsWith('/storage/v1/object/'+bucket+'/')){
  const id=path.split(bucket+'/')[1];
  if(req.method==='GET')return media.has(id)?reply(media.get(id)):missing();
  if(unavailable)return reply({message:'fail'},500);
  assert.equal(req.headers.get('x-upsert'),'true');
  media.set(id,await req.json());return reply({Id:id,Key:id})
 }
 throw Error('unhandled '+path)
};
const moduleUrl=new URL('../supabase/functions/profile-style/index.ts',import.meta.url);
const sdk=pathToFileURL(createRequire(import.meta.url).resolve('@supabase/supabase-js')).href;
const source=readFileSync(moduleUrl,'utf8').replace('npm:@supabase/supabase-js@2.120.0',sdk)
 .replace('./styles.mjs',new URL('./styles.mjs',moduleUrl).href);
await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const send=async(body,actor='alice',site=origin)=>{
 const req=new Request('https://mock.test/functions/v1/profile-style',{method:'POST',headers:{origin:site,authorization:'Bearer '+actor,'content-type':'application/json'},body:JSON.stringify(body)});
 const result=await serve(req);return await result.json()
};
const style={background:'level',frame:'level',title:'none',badges:['compass','cup','chat']};
const save={op:'save',style},read={op:'get'},alice={...read,target:ids.alice};
assert.deepEqual(await send(read),{style:null});
assert.equal((await send(save,'missing')).error,'auth');
assert.equal((await send(save,'alice','https://invalid.test')).error,'origin');
assert.equal((await send({...save,target:ids.bob})).error,'invalid');
for(const patch of [{badges:['cup','cup']},{badges:['cup','book','compass','chat']},{badges:['bad']},{background:'__proto__'},{frame:null},{xp:12345}]){
 assert.equal((await send({op:'save',style:{...style,...patch}})).error,'invalid')
}
assert.equal((await send({op:'save',style:{...style,badges:['trophy']}})).error,'locked');
assert.equal(media.size,0);
const special={...style,badges:['fire7','winner','photo25']};
assert.equal((await send({op:'save',style:special})).error,'locked');
records={bestRun:7,won:1,photos:25};
assert.deepEqual((await send({op:'save',style:special})).style,special);
assert.deepEqual((await send(alice,'bob')).style,special);
for(const badge of ['monthly','weekly','fire30','photo50'])
 assert.equal((await send({op:'save',style:{...style,badges:[badge]}})).error,'locked');
const pick={month:new Date(Date.now()+10800000).toISOString().slice(0,7),image:'a'.repeat(36)};
const chosen={...special,pick};
assert.equal((await send({op:'save',style:chosen})).error,'locked');
entries20.push({...base,at:Date.now(),image:pick.image,author:'other'});
assert.equal((await send({op:'save',style:chosen})).error,'locked');
entries20.at(-1).author='self';
assert.deepEqual((await send({op:'save',style:chosen})).style,chosen);
assert.equal((await send({op:'save',style:{...chosen,pick:{...pick,month:'2000-01'}}})).error,'locked');
assert.equal((await send({op:'save',style:{...chosen,pick:{...pick,image:'<b>'}}})).error,'invalid');
entries20.pop();media.clear();
const reset={frame:'level',background:'level',title:'none',badges:[]};
const custom={background:'space',frame:'crown',title:'none',badges:[]};
const ratings=entries20;
entries20=[];
const key='profiles/'+ids.alice+'.json';
media.set(key,{...chosen,background:'grove',frame:'amber'});
assert.deepEqual(await send(read),{style:chosen});
assert.deepEqual(await send(alice,'bob'),{style:chosen});
assert.deepEqual(await send({op:'save',style:custom}),{style:reset});
assert.deepEqual(media.get(key),reset);
assert.deepEqual(await send(read),{style:reset});
assert.equal((await send(save)).error,'locked');
entries20=ratings;
assert.deepEqual(await send(save),{style});
assert.deepEqual(await send(read),{style});
assert.deepEqual(await send(read,'bob'),{style:null});
assert.deepEqual(await send(alice,'bob'),{style});
accepted=false;assert.equal((await send(alice,'bob')).error,'forbidden');
links={'Кофе:кофе':{cat:'Чай',name:'Чай'}};
assert.equal((await send(save)).error,'locked');
links={};
unavailable=true;assert.equal((await send({op:'save',style:reset})).error,'unavailable');
assert.deepEqual(await send(read),{style});unavailable=false;
assert.deepEqual(await send({op:'save',style:reset}),{style:reset});
assert.deepEqual(await send(read),{style:reset});
legacy=true;
media.set('private/bob.json',{...special,background:'deep',frame:'mint'});
assert.deepEqual(await send(read,'bob'),{style:special});
assert.deepEqual(await send(save,'bob'),{style});
assert.deepEqual(await send(read,'bob'),{style});
assert.deepEqual(await send(read,'alice'),{style:null});
assert.equal((await send(alice,'bob')).error,'forbidden');
assert.ok(validStyle(reset)&&canWear(reset,[],{}));
assert.equal(canWear(style,['Адреналин','Adrenaline Rush'].map(name=>({...base,name,cat:'Энергетики'})),{}),false);
console.log('PASS classic profile styles, earned medals, duplicate merges, own writes, confirmed friends, isolation and offline failure');
assert.equal(canWear({badges:['compass']},[
 {...base,cat:'Саке',name:'Классический'},{...base,cat:'Саке',name:'[UDTL1:S] Соджа'}
],{}),true);
console.log('PASS distinct categories in profile badges on a legacy catalogue')

// The person viewing Alice's shelf must see her serial, never their own.
accepted=true;legacy=false;
const pin=(...badges)=>send({op:'save',style:{...style,badges}});
assert.equal((await pin('founder-19')).error,'locked');
assert.equal((await pin('founder-12','founder-19')).error,'invalid');
assert.equal((await pin('founder-012')).error,'invalid');
assert.equal((await pin('brand:<img>')).error,'invalid');
assert.equal((await pin('brand:Burn')).error,'locked');
assert.equal((await pin('season10')).error,'locked');
assert.equal((await pin('target99')).error,'locked');
assert.equal((await pin('ace99')).error,'locked');
assert.deepEqual((await pin('lens99','season3','season6')).style.badges,['lens99','season3','season6']);
assert.deepEqual((await pin('founder-12')).style.badges,['founder-12']);
const line=['Burn Original','Бёрн Манго','Burn Apple'].map((name,i)=>({...base,cat:'Энергетики',name,author:i===2?'other':'self'}));
entries20=line;
assert.equal((await pin('brand:Burn')).error,'locked');
entries20.push({...line[2],author:'self'});
assert.equal((await pin('brand:Burn')).error,'locked','All the visible drinks are still not the full line');
const completeBurn=series[1].map(([name],i)=>({...base,cat:'Энергетики',name,image:String(i).padStart(36,'0')}));
entries20=completeBurn.slice();
const shown=['founder-12','brand:Burn','season6'];
assert.deepEqual((await pin(...shown)).style.badges,shown);
assert.deepEqual((await send(alice,'bob')).style,{...style,badges:shown});
assert.equal((await send({op:'save',style:{...style,badges:shown}},'bob')).error,'locked');
accepted=false;assert.equal((await send(alice,'bob')).error,'forbidden');
entries20=[line[0],line[0]];assert.equal((await pin('brand:Burn')).error,'locked');
assert.deepEqual((await send(read)).style.badges,shown);
proof.earned.hits=10;proof.earned.perfect=1;proof.league.table[0].wins=10;
assert.deepEqual((await pin('target99','ace99','season10')).style.badges,['target99','ace99','season10']);
console.log('PASS 1.0.2 verified serial, complete brand, private game milestones, prior seasons, forged and duplicate pins');

entries20=completeBurn.slice();accepted=true;
const collected=await send({op:'collect',badges:['brand:Monster Energy']});
assert(collected.owned.includes('brand:Burn')&&!collected.owned.includes('brand:Monster Energy'));
entries20=[line[0],{...line[2],name:'Burn Blue'}];
assert.deepEqual((await pin('brand:Burn')).style.badges,['brand:Burn']);
assert.equal((await pin('brand:Monster Energy')).error,'locked');
console.log('PASS collector verification, untrusted claims ignored, permanent award after catalogue growth');

// Both accounts have a numbered founding medal. Only one owns the app.
const fit=(patch,who='alice')=>send({op:'save',style:{...reset,...patch}},who);
const shelf=()=>send({op:'wardrobe'});
assert.equal((await send({op:'wardrobe',target:ids.bob})).error,'invalid');
for(const patch of [{title:'founder'},{frame:'royal'}]){
 assert.equal((await fit(patch,'bob')).error,'locked');
 assert.deepEqual((await fit(patch)).style,{...reset,title:patch.title||'none'})
}
assert.equal((await send({op:'save',style:{...reset,title:'founder'},owner:true,serial:1},'bob')).error,'locked');
records={weeks:0,photos:9,bestRun:29};
entries20=Array.from({length:500},(_,i)=>({...base,image:'photo'+i,name:'Сорт '+i,author:i===499?'other':'self',body:i<24?'Обзор':'  '}));
entries20.push({...entries20[0],image:'dupe'});
const below=(await shelf()).items;
assert.equal(below.title.legend.current,499);assert.equal(below.title.critic.current,24);
for(const title of ['legend','champion','resolute','critic','photographer','monster'])assert.equal((await fit({title})).error,'locked');
for(const patch of [{frame:'venom'},{frame:'laurel'},{background:'marble'}])assert.equal((await fit(patch)).error,'locked');
entries20[499].author='self';entries20[100].body='Отзыв';records={weeks:1,photos:10,bestRun:30};
for(const title of ['taster','explorer','legend','champion','resolute','critic','photographer']){
 assert.equal((await fit({title})).style.title,title)
}
entries20=series[2].map(([name],i)=>({...base,cat:'Энергетики',name,image:'item'+i}));
assert((await shelf()).items.title.monster.earned);
assert.equal((await fit({title:'monster',frame:'venom'})).style.title,'monster');
await send({op:'collect'});entries20=[];records={};
assert.equal((await fit({title:'monster'})).style.title,'monster');
for(const patch of [{title:'taster'},{title:'explorer'},{frame:'blaze'},{frame:'facets'},{frame:'arc'},{frame:'chrome'},{background:'ice'},{background:'neon'},{background:'deep'}])
 assert.equal((await fit(patch)).error,'locked');
console.log('PASS appearance rules, account owner, title milestones and archived Monster receipt');
// The server accepts an automatic preference only. No level or custom palette
// is taken from the client, even if a friend will read the resulting outfit.
const matched={...reset,background:'level',frame:'level'};
assert.deepEqual((await fit(matched)).style,matched);
assert.deepEqual((await send(alice,'bob')).style,matched);
for(const patch of [{frame:'level-20'},{background:'level-17'},{title:'level'},{level:20}])
 assert.equal((await fit(patch)).error,'invalid');
assert.equal((await fit({...matched,title:'champion'})).error,'locked');
console.log('PASS cup-linked background and frame without a client-selected level');
