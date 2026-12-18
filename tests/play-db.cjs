const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
module.exports=async({db,sql,as,one})=>{
 const migrations=['20261218065011_udtl_play_rooms','20261218065012_udtl_play_scores','20261218065013_udtl_play_alerts'];
 await db.exec('reset role');
 for(let i=0;i<2;i++)for(const f of migrations)await db.exec(sql(f));
 const [a,b,c,pair,other,drink]=Array.from({length:6},()=>randomUUID());
 const call=(op='list',p={})=>one('select public.udtl_play99($1,$2::jsonb) x',[op,JSON.stringify(p)]);
 const pref=(k=null,on=null)=>one('select public.udtl_alerts99($1,$2) x',[k,on]);
 const claim=()=>one('select udtl_xp.claim99() x');
 await db.exec(`insert into auth.users values('${a}'),('${b}'),('${c}');
 insert into public.telegram_accounts(user_id,telegram_user_id) values('${a}',917),('${b}',918);
 insert into udtl_social.members(account,code,nickname) values('${a}','546783219','Я'),('${b}','746783219','Мира'),('${c}','946783219','Лев');
 insert into udtl_social.connections(ticket,sender,recipient,accepted) values('${pair}','${a}','${b}',true),('${other}','${a}','${c}',false);
 set role anon`);
 await assert.rejects(call(),/permission denied/);await assert.rejects(pref(),/permission denied/);
 await as(a);await assert.rejects(claim(),/permission denied/);
 await assert.rejects(db.exec('select * from udtl_xp.taste99'),/permission denied/);
 assert.equal((await call('quiz',{pair:other})).error,'friend');
 assert.equal((await call('quiz',{pair})).error,'few');
 await db.exec('reset role');
 for(const actor of [a,b])for(let i=0;i<5;i++)await db.query("insert into public.mock(account,cat,name,image,grade) values ($1,'Чай',$2,$3,$4)",[actor,'Мята '+i,actor===a&&!i?drink:randomUUID(),actor===a?'A':'S']);
 await as(a);
 let data=await call('quiz',{pair}),id=data.focus;
 assert.equal(data.quizzes[0].items.length,1);assert(!('grade' in data.quizzes[0].items[0]));
 assert.equal((await call('quiz',{pair})).focus,id);
 await as(b);assert.equal((await call('guess',{id,slot:0,grade:'S'})).error,'closed');
 assert.equal((await call()).quizzes.length,0);
 await as(a);
 for(let i=0;i<5;i++){
  const q=(await call('guess',{id,slot:i,grade:'SAFSS'[i]})).quizzes[0];
  assert.equal(q.slot,i+1);assert.equal(q.items[i].grade,'S');
  if(i<4)assert(!('grade' in q.items[i+1]));
  assert.equal((await call('guess',{id,slot:i,grade:'S'})).error,i<4?'turn':'closed')
 }
 const result=await call();
 assert.deepEqual(result.earned,{finished:1,hits:3,perfect:0});
 assert.equal(result.quizzes[0].near,1);
 assert.notEqual((await call('quiz',{pair})).focus,id);
 assert.equal((await call('invite',{pair,drink:randomUUID()})).error,'drink');
 await as(b);assert.deepEqual((await pref()).flags,{});await pref('tasting',true);
 await as(a);const r=await call('invite',{pair,drink});const room=r.focus;
 assert.equal((await call('invite',{pair,drink})).error,'duplicate');
 await db.exec('reset role');assert.deepEqual(await claim(),[{chat:'918',kind:'tasting',event:room}]);assert.deepEqual(await claim(),[]);
 const answer={id:room,grade:'F',sweetness:2,acidity:5,intensity:4,finish:1};
 await as(c);assert.equal((await call()).rooms.length,0);assert.equal((await call('taste',answer)).error,'closed');
 await as(a);assert.equal((await call('taste',{...answer,finish:6})).error,'vote');
 const masked=(await call('taste',answer)).rooms[0];assert(masked.voted);assert(!masked.my&&!masked.their);
 assert.equal((await call('taste',answer)).error,'voted');
 await as(b);const hidden=(await call()).rooms[0];assert(!hidden.voted);assert(!JSON.stringify(hidden).includes('sweetness'));
 const both=(await call('taste',{...answer,grade:'A'})).rooms[0];
 assert.equal(both.my.grade,'A');assert.equal(both.their.grade,'F');assert.equal(both.their.acidity,5);
 await as(a);assert.equal((await call()).rooms[0].their.grade,'A');assert.equal((await call('leave',{id:room})).error,'closed');
 await pref('finish',true);await db.exec('reset role');
 // Separate timestamps within a test quarter; use a fixed clock for boundary checks.
 const replay=async ts=>db.exec(sql(migrations[1]).replaceAll('now()',"(timestamptz '"+ts+"+03')"));
 await replay('2027-06-30 23:59');
 for(const [i,w] of [1,1,0,1,1,1].entries())
  await db.query("insert into udtl_xp.duels97(pair,host,guest,days,phase,ends,home_score,away_score) values ($1,$2,$3,1,'done','2027-05-01'::timestamptz+$4::int*interval '1 day',$5,5)",[pair,a,b,i,w*10]);
 await as(a);const league=(await call()).league;
 assert.equal(league.streak,3);assert.equal(league.best,3);assert.equal(league.table[0].wins,5);
 assert.equal(league.table[1].wins,1);assert.equal(league.awards[0].wins,5);
 await db.exec('reset role');await replay('2027-07-01 00:00');await as(a);
 const next=(await call()).league;assert.equal(next.table[0].wins,0);assert.equal(next.awards.length,1);
 await db.exec('reset role');await db.exec(sql(migrations[1]));
 await db.query('delete from udtl_xp.duels97 where pair=$1',[pair]);
 await db.query("insert into udtl_xp.duels97(pair,host,guest,days,phase,ends,home_score,away_score) values ($1,$2,$3,1,'done',now(),10,5)",[pair,a,b]);
 const batch=await claim();assert.equal(batch.length,1);assert.equal(batch[0].chat,'917');assert.equal(batch[0].kind,'finish');
 assert.deepEqual(await claim(),[]);
 await as(a);const expired=(await call('invite',{pair,drink})).focus;
 await db.exec("reset role;update udtl_xp.taste99 set opened=now()-interval '49 hours' where done is null");
 await as(b);assert.equal((await call('taste',{...answer,id:expired})).error,'closed');
 await db.exec(`reset role;delete from udtl_social.connections where ticket='${pair}'`);
 await as(a);const empty=await call();assert.equal(empty.rooms.length+empty.quizzes.length,0);await db.exec('reset role');
 console.log('PASS five rounds, isolated answers, invitations, revocation, quarterly rollovers, consecutive wins and deduplicated alerts')
}
