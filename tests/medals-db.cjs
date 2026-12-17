const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
module.exports=async({db,sql,as,one,a,b})=>{
 const migration=sql('20261217174427_udtl_photo_medals');
 await db.exec(migration);await db.exec(migration);
 const dates=sql('20261217191329_udtl_award_dates');
 await db.exec(dates);await db.exec(dates);
 const id=randomUUID();
 const rpc=(op,args={})=>one('select public.udtl_photo_medals($1,$2) x',[op,args]);
 await db.exec(`insert into auth.users values('${id}');insert into public.telegram_accounts(user_id) values('${id}');
 insert into udtl_social.members(account,code,nickname) values('${id}','198765432','Мария');
 insert into udtl_social.connections(sender,recipient,accepted) values('${a}','${id}',true),('${b}','${id}',false);
 set role anon`);
 await assert.rejects(rpc('get'),/permission denied/);
 await as(id);
 await assert.rejects(db.exec('select * from udtl_xp.photo_showcase'),/permission denied/);
 assert.equal((await rpc('pin',{goal:1})).error,'locked');
 assert.equal((await rpc('prism',{enabled:true})).error,'locked');
 assert.equal((await rpc('pin',{goal:2})).error,'invalid');
 let n=0;
 for(const [goal,bonus] of [[1,25],[4,25],[5,75],[10,175],[25,425],[49,425],[50,925]]){
  await db.exec(`reset role;
   with winners as (
     insert into udtl_xp.catalogue_photos(code,jpeg,account)
     select '1000000000'||lpad(i::text,4,'0'),'/9j/'||repeat('W',156)||lpad(i::text,4,'0'),'${id}' from generate_series(${n+1},${goal}) i
     returning account,award_id)
   insert into udtl_xp.bonuses(account,award_id,points) select account,award_id,50 from winners`);
  await as(id);
  const stats=await rpc('get');
  assert.deepEqual(stats.otherGrants,[]);
  assert.deepEqual(Object.keys(stats.photoDates).map(Number),[1,5,10,25,50].filter(n=>n<=goal));
  assert.ok(Object.values(stats.photoDates).every(t=>Number.isSafeInteger(t)&&t>0));
  assert.equal(stats.medalXP,bonus);assert.equal(stats.xpBonus,goal*50+bonus);
  assert.deepEqual(await rpc('get'),stats);
  n=goal
 }
 assert.equal((await rpc('pin',{goal:50})).photoPin,50);
 assert.equal((await rpc('prism',{enabled:true})).photoPrism,true);
 await as(b);assert.equal((await rpc('friend',{target:'198765432'})).error,'forbidden');
 await as(a);assert.deepEqual(await rpc('friend',{target:'198765432'}),{photoPin:50,photoPrism:true,photoCount:50});
 await db.exec(`reset role;
  delete from udtl_social.connections where recipient='${id}';
  with removed as (delete from udtl_xp.catalogue_photos where account='${id}' and code='10000000000050' returning award_id)
  delete from udtl_xp.bonuses where account='${id}' and award_id in(select award_id from removed)`);
 await as(a);assert.equal((await rpc('friend',{target:'198765432'})).error,'forbidden');
 await as(id);
 const after=await rpc('get');assert.equal(after.photoPin,0);assert.equal(after.photoPrism,false);
 assert.equal(after.photoDates[50],undefined);
 assert.equal(after.xpBonus,49*50+425);
 await db.exec(`reset role;insert into udtl_xp.bonuses(account,award_id,points) values('${id}',gen_random_uuid(),50)`);
 await as(id);
 const mixed=await rpc('get');
 assert.equal(mixed.otherGrants.length,1);
 assert.equal(mixed.otherGrants[0].points,50);assert.ok(mixed.otherGrants[0].at>0);
 assert.equal(mixed.xpBonus,after.xpBonus+50);
 await db.exec('reset role');
 await require('./streak-db.cjs')({db,sql,as,one});
 console.log('PASS photo medals, role restrictions, cumulative XP, reversals, profile visibility and friendship revocation')
}
