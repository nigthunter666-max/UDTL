// Upgrade an existing 1.x fixture in a disposable database. Read every prior
// progress and history row, not just totals that could hide a replacement.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
module.exports=async({db,sql,as,one})=>{
 await db.exec('reset role');
 await db.exec(sql('20261218152000_udtl_collector'));
 await db.exec(sql('20261219160000_udtl_club160'));
 const [a,b,pair,duel]=Array.from({length:4},()=>randomUUID());
 await db.exec(`insert into auth.users(id) values ('${a}'),('${b}');
  insert into udtl_social.members(account,code,nickname) values ('${a}','585559111','А'),('${b}','585559112','Б');
  insert into public.telegram_accounts(user_id,telegram_user_id) values ('${b}',919001);
  insert into udtl_social.connections(ticket,sender,recipient,accepted) values('${pair}','${a}','${b}',true);
  insert into udtl_xp.duels97(id,pair,host,guest,days) values('${duel}','${pair}','${a}','${b}',1);
  insert into udtl_xp.prefs97(account,flags) values('${b}','{"invite":true,"summary":true}');
  insert into udtl_xp.news97(account,kind,event,pair) values('${b}','invite','${duel}','${pair}'),('${b}','summary','last',null);
  insert into udtl_club.awards(actor,month,worn) values('${a}','2026-10-01',true);
  insert into udtl_club.posts(actor,body,pinned) values('${a}','Старое сообщение',true);
  select public.udtl_issue110('${a}',array['brand:Burn']);`);
 const snapshot=async()=>{
  const rows=await db.query(`select schemaname,tablename from pg_tables
   where schemaname in ('udtl_xp','udtl_social','udtl_club','udtl_private') or (schemaname='public' and tablename='mock')`);
  const out={};
  for(const {schemaname,tablename} of rows.rows){
   const key=schemaname+'.'+tablename;
   assert(/^\w+\.\w+$/.test(key));
   out[key]=await one('select jsonb_agg(t order by to_jsonb(t)) x from '+key+' t')
  }
  return out
 };
 const before=await snapshot();
 assert(before['udtl_xp.ratings'].length&&before['udtl_xp.taste99'].length);
 const update=sql('20261219193000_udtl_simplicity');
 await db.exec(update);await db.exec(update);
 assert.deepEqual(await snapshot(),before);
 const club=(op,p={})=>one('select public.udtl_club160($1,$2) x',[op,JSON.stringify(p)]);
 await db.exec('set role anon');await assert.rejects(club('archive'),/permission denied/);
 await as(a);
 assert.deepEqual(await club('archive'),{medals:['2026-10-01'],frame:'2026-10-01'});
 assert.equal((await club('badge')).pin,undefined);
 assert.equal((await club('publish',{body:'new'})).error,'closed');
 assert.equal((await one("select public.udtl_duels97('challenge') x")).error,'closed');
 assert.deepEqual((await one('select public.udtl_collector110() x')).owned,['brand:Burn']);
 await as(b);
 assert.equal((await club('wear',{month:'2026-10-01'})).error,'locked');
 assert.deepEqual((await club('archive')).medals,[]);
 assert.deepEqual((await one('select public.udtl_preferences97() x')).flags,{summary:true});
 assert.equal((await one("select public.udtl_preferences97('invite',true) x")).error,'invalid');
 await db.exec('reset role');
 assert.deepEqual(await snapshot(),before);
 const messages=await one('select udtl_xp.claim97() x');
 assert.deepEqual(messages.filter(m=>m.chat==='919001').map(m=>m.kind),['summary']);
 assert(!messages.some(m=>m.kind==='invite'));
 assert.deepEqual(await one('select udtl_xp.claim99() x'),[]);
 console.log('PASS 1.8.0 Simplicity upgrade preserves every historical row, owner-only frames and XP alerts')
}
