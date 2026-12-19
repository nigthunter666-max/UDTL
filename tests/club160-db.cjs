'use strict';
const {PGlite}=require('@electric-sql/pglite');
const {randomUUID}=require('node:crypto');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');

(async()=>{
 const db=new PGlite(),a=randomUUID(),b=randomUUID(),c=randomUUID();
 const rpc=(actor,op,p={})=>db.transaction(async tx=>{
  await tx.exec(`set local role authenticated;set local request.jwt.claim.sub='${actor}'`);
  return (await tx.query('select public.udtl_club160($1,$2) v',[op,JSON.stringify(p)])).rows[0].v
 });
 const feed=async(actor,scope,code)=>(await rpc(actor,'feed',{scope,code})).posts;
 const nextWeek=async(week,n)=>(await db.query("select udtl_club.league($1,'league','{}',$2::date+$3::int) v",[a,week,n])).rows[0].v;
 try{
  await db.exec(`create role anon;create role authenticated;create schema auth;create schema udtl_social;
   create schema udtl_private;create schema udtl_xp;
   create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.jwt.claim.sub')::uuid $$;
   create function udtl_xp.is_cover_owner(u uuid) returns boolean language sql as $$select u='${a}'::uuid$$;
   create table udtl_xp.medals110(account uuid,medal text,earned timestamptz,rare boolean);
   create table udtl_social.members(account uuid,nickname text,code text);
   create table udtl_social.connections(sender uuid,recipient uuid,accepted boolean);
   create table udtl_private.entries21(uid uuid,id uuid primary key default gen_random_uuid(),cat text,title text,norm text,grade text,stamp timestamptz,hidden boolean default false);
   insert into auth.users values ('${a}'),('${b}'),('${c}');
   insert into udtl_social.members values ('${a}','Анна','111111111'),('${b}','Иван','222222222'),('${c}','Мила','333333333');
   insert into udtl_social.connections values ('${a}','${b}',true),('${c}','${a}',false);
   insert into udtl_private.entries21(uid,cat,title,norm,grade,stamp)
   select '${a}','cat'||i%2,'Drink '||i,'d'||i,'S',now() from generate_series(1,20)i;
   insert into udtl_private.entries21(uid,cat,title,norm,grade,stamp) select id,'cat1','Drink 1','d1','F',now() from auth.users where id<>'${a}';
   insert into udtl_xp.medals110 values ('${a}','brand:Test',now(),true),('${b}','cup',now(),true);`);
  await db.exec(readFileSync('supabase/migrations/20261219160000_udtl_club160.sql','utf8'));
  const denied=sql=>assert.rejects(db.transaction(tx=>tx.exec(sql)),/permission denied/);
  await denied("set local role anon;select public.udtl_club160('league')");
  await denied('set local role authenticated;select * from udtl_club.posts');
  const league=await rpc(a,'league'),match=league.matches.find(x=>x.stage===league.stage);
  assert.equal(league.matches.filter(x=>x.stage===1).length,8);
  const {week,stage}=league,vote={week,stage,slot:match.slot,pick:2};
  await rpc(a,'vote',vote);
  const again=await rpc(a,'vote',{...vote,pick:1});
  const voted=again.matches.find(x=>x.stage===stage&&x.slot===match.slot);
  assert.deepEqual([voted.away,voted.home,voted.mine],[1,0,2]);
  assert.equal((await rpc(b,'vote',{...vote,stage:0})).error,'closed');
  const drink=match.b.id;
  assert.equal((await rpc(b,'nominate',{id:drink})).nominee,match.b.name);
  const monday=await nextWeek(week,7);
  assert.equal(monday.hall.length,1);assert.equal(monday.matches[0].a.name,match.b.name);
  for(const [delta,n] of [[9,12],[11,14],[13,15]])assert.equal((await nextWeek(week,delta)).matches.length,n);
  assert.equal((await nextWeek(week,14)).hall[0].champion.name,match.b.name);

  const stats=await rpc(a,'replay');
  assert.equal(stats.count,20);assert.equal(stats.common,1);assert.equal(stats.surprise.avg,0);
  assert.deepEqual(stats.rare,['brand:Test']);
  assert.equal((await rpc(a,'replay',{period:'year',previous:true})).count,0);
  // Deterministic dates near midnight in Moscow, independent of the host's clock.
  await db.exec(`update udtl_club.launch set month='2025-01-01';
   update udtl_private.entries21 set stamp=timestamptz '2025-02-01 00:01+03'+(substring(norm,2)::int%3)*interval '1 day';
   insert into udtl_private.entries21(uid,cat,title,norm,grade,stamp) values('${a}','Tea','Mint','mint','A','2025-01-31 20:59Z')`);
  const feb=(await db.query("select udtl_club.stats($1,'replay','{}','2025-02-22') v",[a])).rows[0].v;
  assert.equal(feb.count,20);assert.equal(feb.days,3);
  const month='2025-02-01';
  assert.equal((await rpc(b,'wear',{month})).error,'locked');
  assert.equal((await rpc(a,'wear',{month})).frame,month);
  assert.equal((await rpc(c,'badge',{code:'111111111'})).frame,month);
  assert.equal((await rpc(a,'wear',{month:null})).frame,null);

  const photo='/9j/2Q==',body='Обзор @333333333',pending=await rpc(b,'publish',{photo,body,drink}),id=pending.id;
  assert.equal(pending.status,'waiting');
  assert.equal((await feed(c,'mentions')).length,0);
  assert.equal((await feed(c,'author','222222222')).length,0);
  assert.equal((await rpc(c,'photo',{id})).error,'missing');
  assert.equal((await rpc(b,'moderate',{id,decision:'live'})).error,'missing');
  assert.equal((await feed(a,'waiting')).length,1);assert.equal((await feed(b,'mine')).length,1);
  assert.equal((await feed(c,'waiting')).length,0);
  await rpc(a,'moderate',{id,decision:'live'});
  assert.equal((await rpc(c,'photo',{id})).image,photo);
  assert.equal((await feed(c,'mentions'))[0].id,id);
  assert.equal((await rpc(c,'pin',{id,on:true})).error,'forbidden');
  await rpc(b,'pin',{id,on:true});assert.equal((await rpc(c,'badge',{code:'222222222'})).pin,body);
  await rpc(c,'follow',{code:'222222222',on:true});
  for(let i=0;i<2;i++)await rpc(c,'like',{id,on:true});
  assert.equal((await feed(c,'following'))[0].likes,1);assert.equal((await feed(c,'popular'))[0].id,id);
  await rpc(c,'comment',{id,body:'Вкусно?'});
  const parent=(await rpc(b,'thread',{id})).comments[0].id;
  await rpc(b,'comment',{id,body:'Да! @111111111',parent});
  assert.equal((await rpc(c,'thread',{id})).comments[1].quote,'Вкусно?');
  assert.equal((await feed(a,'mentions'))[0].id,id);
  const owner=await rpc(a,'publish',{photo,body:'Фото'});
  assert.equal(owner.status,'live');assert.equal((await rpc(b,'comment',{id:owner.id,parent,body:'?' })).error,'invalid');
  assert.equal((await rpc(c,'delete',{id})).error,'forbidden');
  await rpc(b,'delete',{id});assert.equal((await rpc(a,'thread',{id})).error,'missing');
  const board={theme:'dawn',rows:[{name:'Да',color:'#aabbcc',ids:[drink]},{name:'Нет',color:'#ccffff',ids:[]}]};
  const first=await rpc(b,'publish',{body,board});assert.equal(first.status,'live');
  await rpc(c,'publish',{body,board,source:first.id});assert.equal((await feed(c,'boards'))[0].source,'Иван');
  for(const change of [{color:'red'},{ids:[drink,drink]},{name:{}},{html:'<script>'}]){
   const bad=structuredClone(board);Object.assign(bad.rows[0],change);
   assert.equal((await rpc(b,'publish',{body,board:bad})).error,'board')
  }
  console.log('Club DB OK — league rollover, replay, seasons, private photos, moderation, feed, replies, pin, boards and remixes')
 }finally{await db.close()}
})().catch(err=>{console.error(err.message,err.where||err.stack);process.exitCode=1});
