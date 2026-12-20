const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
module.exports=async({db,sql,as,one})=>{
 const w='2027-01-18',a=randomUUID(),b=randomUUID(),c=randomUUID();
 const file=sql('20261217200328_udtl_competitions');
 await db.exec(`create view udtl_private.entries21 as select account uid,image id,body,false hidden,cat,name as title,lower(name) norm,grade,now() as stamp from public.mock;
 insert into auth.users values('${a}'),('${b}'),('${c}');
 insert into udtl_social.members(account,code,nickname) values('${a}','298765432','Я'),('${b}','398765432','Юля'),('${c}','498765432','Аня');
 insert into udtl_social.connections(sender,recipient,accepted) values('${a}','${b}',true),('${a}','${c}',false)`);
 await db.exec(file);await db.exec(file);
 const race=()=>one("select udtl_xp.race96($1,'2027-01-21') x",[a]);
 const rows=[0,1,3].map(i=>Date.parse(w)+i*86400000);
 for(const id of [a,b,c])for(const [i,t] of rows.entries()){
  const image=randomUUID();
  await db.query("insert into public.mock(account,cat,name,grade,body,image) values ($1,'Тест',$2,'S',$3,$4)",[id,'m'+i,i===2?'Текст':'',image]);
  await db.query("insert into udtl_xp.ratings(account,category,drink,photo_id,first_ms,own_photo,added,shared) values ($1,'Тест',$2,$3,$4,$5,false,false)",[id,'m'+i,image,t,i===2]);
 }
 const data=await race();
 assert.equal(data.people.length,2);
 assert.equal(data.people[0].day,145); // (20+10)*1.5 + 60*1.5 + own photo
 assert.deepEqual(data.summary.bars,[60,20,0,145,0,0,0]);
 assert.equal(data.summary.days,3);assert.equal(data.summary.reviews,1);
 assert.equal(data.people[1].weekRank,1);
 assert(!JSON.stringify(data).includes(b));
 const close=()=>db.exec("select udtl_xp.finish96('2027-01-18')");
 await close();
 await db.query("insert into udtl_xp.bonuses(account,award_id,points,awarded_at) values ($1,gen_random_uuid(),50,'2027-01-21 08:00Z')",[b]);
 const now=await race();assert.equal(now.summary.rank,2);assert.equal(now.people[0].day,220);
 await close();
 assert.deepEqual(await one("select result x from udtl_xp.week96 where account=$1",[a]),data.summary);
 await db.query('delete from udtl_social.connections where sender=$1',[a]);
 assert.equal((await race()).people.length,1);
 await db.exec('set role anon');
 await assert.rejects(one('select public.udtl_competitions96() x'),/permission denied/);
 await as(a);await assert.rejects(race(),/permission denied/);
 const my=await one("select public.udtl_competitions96() x");
 assert.deepEqual(my.wins,[w]);assert.equal(my.people.length,1);
 await as(c);assert.deepEqual((await one("select public.udtl_competitions96() x")).wins,[]);
 await db.exec('reset role');
 await require('./rivals-db.cjs')({db,sql,as,one});
 await require("./play-db.cjs")({db,sql,as,one});
 await require("./passport-db.cjs")({db,sql,as,one});
 await require("./archive-db.cjs")({db,sql,as,one});
 await require('./simplicity-db.cjs')({db,sql,as,one});
 await require('./level-sync-db.cjs')({db,sql,as,one});
 console.log('PASS daily, weekly, freeze, tie, real ratings, awards, archives, revoke friendship and no solitary wins')
}
