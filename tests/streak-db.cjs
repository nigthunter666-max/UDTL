const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
module.exports=async({db,sql,as,one})=>{
 const migration=sql('20261217195542_udtl_streak_activity');
 await db.exec(migration);await db.exec(migration);
 const id=randomUUID(),other=randomUUID(),toggle=enabled=>one('select public.udtl_streak96($1) x',[enabled]);
 const claim=moment=>one('select udtl_xp.claim_streak96($1::timestamptz) x',[moment+'+00']);
 const today='2027-01-21';
 const risk=()=>one('select udtl_xp.at_risk96($1,$2::date) x',[id,today]);
 const add=async d=>db.query("insert into udtl_xp.ratings(account,category,drink,photo_id,first_ms,own_photo,added,shared) values ($1,'Чай',$2,$2,$3,false,false,false)",[id,d,Date.parse(d)]);
 await db.exec(`insert into auth.users values('${id}'),('${other}');
 insert into public.telegram_accounts(user_id,telegram_user_id) values('${id}',39100),('${other}',39101);
 update udtl_xp.calendar96 set first_day='2027-01-01'; set role anon`);
 await assert.rejects(toggle(true),/permission denied/);
 await as(id);
 assert.deepEqual(await toggle(null),{enabled:false});
 assert.deepEqual(await toggle(true),{enabled:true});
 await assert.rejects(one('select udtl_xp.claim_streak96(now()) x'),/permission denied/);
 await assert.rejects(one('select * from udtl_xp.reminders96'),/permission denied/);
 await as(other);
 assert.deepEqual(await toggle(null),{enabled:false});
 await db.exec('reset role');
 const run=(offsets,t)=>one("select streak x from udtl_xp.runs96(array(select date '2027-01-29'+i from unnest($1::int[]) i),date '2027-01-29'+$2::int) where stamp=date '2027-01-29'+$2::int",[offsets,t]);
 assert.equal(await run([0,1,6],6),3);
 assert.equal(await run([0,1,7],7),1);
 assert.equal(await run([3,5,7,9],9),4);
 assert.equal(await run([3,5,7,9,11],11),1);
 assert.equal(await run([3,4,5,9],9),4);
 assert.equal(await run([3,4,5],9),3);
 assert.equal(await run([3,4,5],10),0);
 assert.equal(await risk(),false);
 await add('2027-01-19T13:00Z');
 assert.equal(await risk(),true); // yesterday was protected
 await add('2027-01-16T13:00Z');
 assert.equal(await risk(),true); // two earlier gaps leave one for yesterday
 await add('2027-01-14T13:00Z');
 assert.equal(await risk(),false); // all three already used
 await add('2027-01-20T20:59Z');
 assert.equal(await risk(),true);
 assert.equal((await claim(today+' 10:59:59')).items.length,0);
 assert.equal((await claim(today+' 11:05')).items.length,0);
 assert.equal((await claim(today+' 17:00')).items.length,0);
 await as(id);await toggle(false);await db.exec('reset role');
 assert.equal((await claim(today+' 11:00')).items.length,0);
 await as(id);await toggle(true);await db.exec('reset role');
 const moment=today+' 11:00';
 const batch=await claim(moment);
 assert.deepEqual(batch.items,[{chat:'39100'}]);
 const messages=[];
 const {remindStreaks}=await import('../supabase/functions/udtl-streaks/worker.mjs');
 assert.equal(await remindStreaks(async()=>batch,async(method,body)=>messages.push({method,body})),0);
 assert.equal(messages.length,1);assert.equal(messages[0].body.chat_id,'39100');
 assert.equal(messages[0].method,'sendMessage');assert.match(messages[0].body.text,/серию/);
 assert.match(messages[0].body.reply_markup.inline_keyboard[0][0].url,/#scans$/);
 assert.equal(await remindStreaks(async()=>batch,async()=>{throw Error('offline')}),1);
 await as(id);await toggle(false);await toggle(true);await db.exec('reset role');
 assert.equal((await claim(today+' 11:01')).items.length,0);
 await add('2027-01-20T21:00Z');assert.equal(await risk(),false); // new Moscow day
 await db.exec(`insert into udtl_xp.receipts(account,category,drink,credit)
  values('${id}','Чай','2027-01-20T21:00Z','{}')`);
 assert.equal(await risk(),true); // repeated review
 await db.query("update udtl_xp.receipts set credit=$1 where account=$2",[JSON.stringify({xpMeta:{first:Date.parse('2027-01-20T21:01Z')}}),id]);
 assert.equal(await risk(),false); // deleted review retained
 assert.equal((await claim('2027-01-22 11:00')).items.length,1);
 await require('./competitions-db.cjs')({db,sql,as,one});
 console.log('PASS Moscow 14:00 reminders, account isolation, opt-out, frozen day, expired window, repeats, retained history and mock transport')
}
