const {PGlite}=require('@electric-sql/pglite');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const {rarity}=await import('../workshop/collector.mjs');
 for(const [pct,tier] of [[.7,4],[1,3],[5,2],[20,1],[50,0],[100,0]])
  assert.equal(rarity('cup',{total:1000,counts:{cup:pct*10}}).tier,tier);
 assert.equal(rarity('founder',{}).tier,5);
 const db=new PGlite(),a=randomUUID(),b=randomUUID(),other=randomUUID(),link=randomUUID();
 const script=fs.readFileSync('supabase/migrations/20261218152000_udtl_collector.sql','utf8');
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;
   create schema auth;create schema udtl_xp;create schema udtl_social;create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.jwt.claim.sub')::uuid $$;
   create table udtl_social.members(account uuid,code text,nickname text);
   create table udtl_social.connections(ticket uuid primary key,sender uuid,recipient uuid,accepted boolean);
   insert into auth.users select gen_random_uuid() from generate_series(1,20);
   insert into auth.users values('${a}'),('${b}'),('${other}');
   insert into udtl_social.members values('${a}','123456789','A'),('${b}','987654321','B'),('${other}','111111111','C');
   insert into udtl_social.connections values('${link}','${a}','${b}',true);`);
  await db.exec(script);await db.exec(script);
  const history=fs.readFileSync('supabase/migrations/20261219054000_udtl_medal_dates140.sql','utf8');
  await db.exec(history);await db.exec(history);
  await db.exec('set role anon');
  await assert.rejects(db.query('select public.udtl_medal_dates140()'),/permission denied/);
  await db.exec('reset role');
  await db.exec('insert into udtl_xp.collectors110(account) select id from auth.users');
  const one=async(s,params=[])=>(await db.query(s,params)).rows[0].x;
  const as=async id=>db.exec(`reset role;set role authenticated;set request.jwt.claim.sub='${id}'`);
  const issue=async(id,badges)=>one('select public.udtl_issue110($1,$2) x',[id,badges]);
  const call=async(op='read',payload={})=>one('select public.udtl_collector110($1,$2) x',[op,JSON.stringify(payload)]);
  await as(a);
  await assert.rejects(issue(a,['founder']),/permission denied/);
  await assert.rejects(db.query('select * from udtl_xp.medals110'),/permission denied/);
  assert.equal((await call('aura',{value:'ice'})).error,'invalid');
  await db.exec('reset role;set role service_role');
  const key='brand:Burn';
  assert.deepEqual((await issue(a,[key,key,'cup'])).sort(),[key,'cup']);
  assert.deepEqual(await issue(a,[]),[]);
  await as(a);const s=await call();
  const dates=()=>one('select public.udtl_medal_dates140() x');
  const log=await dates();
  assert.deepEqual(log.map(r=>r.medal),[key]);assert(Number.isFinite(Date.parse(log[0].earned)));
  await as(b);assert.deepEqual(await dates(),[]);await as(a);assert.deepEqual(await dates(),log);
  assert.deepEqual(s.owned,[key]);assert.equal(s.counts[key],1);
  assert.equal((await call('aura',{value:'sun'})).aura,'sun');
  assert.equal((await call('favorite',{value:'Burn'})).favorite,'Burn');
  assert.equal((await call('reaction',{value:'clap',medal:key})).error,'invalid');
  await as(b);assert.equal((await call()).news.length,1);
  assert.equal((await call('seen')).news[0].unread,false);
  assert.equal((await call('alerts',{value:false})).news.length,0);
  const arg={code:'123456789',medal:key,value:'fire'};
  for(let i=0;i<2;i++)assert.deepEqual((await call('reaction',arg)).counts,{fire:1});
  assert.deepEqual((await call('reaction',{...arg,value:'heart'})).counts,{heart:1});
  assert.deepEqual((await call('reaction',{...arg,value:''})).counts,{});
  assert.equal((await call('reaction',{...arg,medal:'monthly'})).error,'invalid');
  await call('reaction',arg);
  assert.equal((await call('board')).rows.length,2);
  assert.equal((await call('peer',arg)).aura,'sun');
  await as(other);assert.equal((await call('reaction',arg)).error,'friend');
  assert.equal((await call('board')).rows.length,1);
  await db.exec('reset role;delete from udtl_social.connections');
  await as(b);assert.equal((await call('detail',arg)).error,'friend');
  await as(a);assert.deepEqual((await call('detail',{medal:key})).counts,{});
  console.log('PASS rarity boundaries, private ledger, retained awards, idempotent reactions, notification opt-out, friends-only scores and revocation')
 }finally{await db.close()}
})().catch(err=>{console.error(err.message,err.where);process.exitCode=1})
