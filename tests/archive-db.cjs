const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
module.exports=async({db,sql,as,one})=>{
 const [a,b,c,pair,open,duel]=Array.from({length:6},()=>randomUUID());
 const call=(op='list',p={})=>one('select public.udtl_play99($1,$2::jsonb) x',[op,JSON.stringify(p)]);
 const pref=(k=null,on=null)=>one('select public.udtl_alerts99($1,$2) x',[k,on]);
 const snapshot=()=>one('select jsonb_agg(t order by t.id) x from udtl_xp.taste99 t');
 const pending=()=>one('select jsonb_agg(topic order by topic) x from udtl_xp.pending99()');
 const answer={grade:'S',sweetness:4,acidity:2,intensity:5,finish:1};
 await db.exec(`reset role;
 insert into auth.users(id) values('${a}'),('${b}'),('${c}');
 insert into public.telegram_accounts(user_id,telegram_user_id) values('${b}',7128);
 insert into udtl_social.members(account,code,nickname) values('${a}','512683273','Я'),('${b}','712683273','Мира');
 insert into udtl_social.connections(ticket,sender,recipient,accepted) values('${pair}','${a}','${b}',true);
 insert into udtl_xp.flags99(account,kind,enabled,since) values
 ('${b}','tasting',true,now()-interval '1 hour'),('${b}','finish',true,now()-interval '1 hour');
 insert into udtl_xp.duels97(id,pair,host,guest,days,phase,ends,home_score,away_score)
 values('${duel}','${pair}','${a}','${b}',1,'done',now(),10,5);
 insert into udtl_xp.taste99(pair,host,guest,title,category,a,b,done)
 select '${pair}','${a}','${b}','Чай '||i,'Чай','${JSON.stringify(answer)}','${JSON.stringify({...answer,grade:'B'})}',
 now()-i*interval '1 hour' from generate_series(1,31) i;
 insert into udtl_xp.taste99(id,pair,host,guest,title,category,a)
 values('${open}','${pair}','${a}','${b}','Мята','Чай','${JSON.stringify(answer)}')`);
 const before=await snapshot();
 assert.deepEqual(await pending(),['finish','tasting']);
 const migration=sql('20261218125554_udtl_tasting_archive');
 await db.exec(migration);await db.exec(migration);
 assert.deepEqual(await pending(),['finish']);
 assert.deepEqual(await one('select udtl_xp.claim99() x'),[{chat:'7128',kind:'finish',event:duel}]);
 assert.deepEqual(await one('select udtl_xp.claim99() x'),[]);
 await db.exec('set role anon');await assert.rejects(call(),/permission denied/);
 await as(c);assert.deepEqual((await call()).rooms,[]);
 await as(a);const list=(await call()).rooms;
 assert.equal(list.length,31);assert.equal(list[30].name,'Чай 31');
 assert.ok(list.every(r=>r.done&&r.my.grade==='S'&&r.their.grade==='B'&&r.id!==open));
 await as(b);assert.deepEqual((await call()).rooms[0].their,answer);
 assert.deepEqual((await pref()).flags,{finish:true});
 assert.equal((await pref('tasting',true)).error,'invalid');
 assert.deepEqual((await pref('finish',false)).flags,{finish:false});
 assert.ok(!('tasting' in await one("select public.udtl_compass100('brief') x")));
 for(const op of ['invite','taste','leave'])assert.equal((await call(op,{pair,id:open,...answer})).error,'closed');
 await assert.rejects(db.exec('select * from udtl_xp.taste99'),/permission denied/);
 await db.exec('reset role');assert.deepEqual(await snapshot(),before);
 await db.query('update udtl_social.connections set accepted=false where ticket=$1',[pair]);
 await as(a);assert.deepEqual((await call()).rooms,[]);await db.exec('reset role');
 console.log('PASS 1.0.1 unchanged history, both roles, privacy, retired actions, queued invite suppressed and duel delivered once')
}
