const assert=require('node:assert/strict');
module.exports=async({db,sql,as,one,service,a,b,c,submit,review,read})=>{
 const migration=sql('20261217165241_udtl_activity_hub');
 await db.exec(migration);await db.exec(migration);
 const hub=(actor,op,args={})=>one('select public.udtl_hub94($1,$2,$3) x',[actor,op,args]);
 const bot=(action,args={})=>one('select public.udtl_bot94($1,$2) x',[action,args]);
 const code='04612312312320';
 await as(a);await assert.rejects(hub(c,'history'),/permission denied/);
 await assert.rejects(bot('personal'),/permission denied/);
 await db.exec(`reset role;
  update public.telegram_accounts set telegram_user_id=88 where user_id='${b}';
  insert into public.test_comments select rating_id,'${a}' from public.mock where account='${b}' limit 1;
  insert into public.test_reactions select rating_id from public.mock where account='${b}' limit 1;
  insert into udtl_social.connections(sender,recipient,accepted) values('${a}','${c}',false);`);
 await service();
 const social=(await hub(b,'feed')).items.map(e=>e.kind);
 assert(social.includes('comment')&&social.includes('reaction'));
 assert.equal((await hub(c,'feed')).items[0].kind,'friend');
 assert.equal((await hub(a,'history')).error,'forbidden');
 assert.equal((await hub(a,'report',{source:'Чай:тест',name:'Тест',problem:'photo'})).status,'sent');
 const issue=(await hub(c,'issues')).items[0];
 assert.equal((await hub(a,'audit',{kind:'issue',ticket:issue.ticket})).error,'forbidden');
 assert.equal((await hub(c,'audit',{kind:'issue',ticket:issue.ticket,outcome:'fixed'})).status,'ok');
 assert.equal((await hub(a,'feed')).items[0].kind,'issue');
 assert.deepEqual((await bot('personal')).items,[]);
 await hub(b,'settings',{topics:['photo','friend']});
 const jpeg=require('node:fs').readFileSync(require.resolve('./fixtures/catalogue/4600494223013.jpg'));
 await one('select public.udtl_submit_cover($1,$2,$3) x',[b,code,jpeg.toString('base64')]);
 const queue=async()=>(await review(c,'queue')).items.find(r=>r.code===code).id;
 const ticket=await queue(),args={ticket,chat:'777',decision:'approve'};
 const prev=(await hub(b,'feed')).xpBonus;
 await db.exec(`reset role;
  insert into udtl_xp.cover_requests(code,account,jpeg,created_at)
  select '0461231231233'||i,'${a}','/9j/'||repeat('R',396)||'abc'||i,now()-interval '2 days' from generate_series(1,5) i`);
 await service();
 assert(!(await review(c,'queue')).items.some(r=>r.id===ticket));
 assert.equal((await hub(c,'requested_photo',{ticket})).items[0].id,ticket);
 await db.exec("reset role; delete from udtl_xp.cover_requests where code like '0461231231233_'");
 await service();
 assert.equal((await hub(b,'requested_photo',{ticket})).error,'forbidden');
 const ownerJobs=await bot('owner');
 const photo=ownerJobs.items.find(item=>item.ticket===ticket);
 assert(photo.image&&photo.code===code&&ownerJobs.chat==='777');
 assert(!(await bot('owner')).items.length);
 await db.exec(`reset role;update udtl_xp.owner_alerts set next_try=now() where id='${photo.id}'`);
 await service();
 // Exercise the real worker and RPCs together. No network or bot token.
 const {api,callback,dispatch}=await import('../supabase/functions/udtl-notifications/worker.mjs');
 const calls=[];
 const sink=api('fixture',async(url,{body})=>{
  calls.push([url.split('/').pop(),body instanceof FormData?Object.fromEntries(body):JSON.parse(body)]);
  return {ok:true,json:async()=>({ok:true})}
 });
 const deliver=()=>dispatch(bot,sink,async()=>({name:'Тест',cat:'Вода',art:'bottle'}));
 assert.equal((await deliver()).failed,0);
 const [method,data]=calls.find(([method])=>method==='sendPhoto');
 assert.equal(method,'sendPhoto');assert.equal(data.chat_id,'777');
 assert.equal(data.protect_content,'true');
 assert.deepEqual(Buffer.from(await data.photo.arrayBuffer()),jpeg);
 const action=JSON.parse(data.reply_markup).inline_keyboard[0][0].callback_data;
 assert.equal(action,'approve:'+ticket);
 const press=()=>callback({id:'cb',from:{id:777},message:{chat:{type:'private',id:777},message_id:4},data:action},bot,sink);
 await deliver();assert.equal(calls.filter(([method])=>method==='sendPhoto').length,1);
 assert((await bot('check',{ticket,chat:'777'})).pending);
 assert.equal((await bot('review',{...args,chat:'1'})).error,'forbidden');
 await press();await press();
 assert.equal(calls.filter(([method,r])=>method==='answerCallbackQuery'&&r.text==='Фото одобрено').length,1);
 assert.equal((await bot('review',args)).error,'changed');
 assert.equal((await hub(b,'feed')).xpBonus,prev+50);
 await deliver();await deliver();
 const delivered=calls.filter(([m,r])=>m==='sendMessage'&&r.chat_id==='88');
 assert.equal(delivered.length,1);
 assert.match(delivered[0][1].text,/одобрено · \+50 XP/);
 assert.equal((await bot('personal')).items.length,0);
 const event=(await hub(c,'history')).items[0];assert(event.undo);
 assert.equal((await hub(c,'undo',{id:event.id})).status,'reopened');
 assert.equal((await hub(c,'undo',{id:event.id})).error,'changed');
 assert.equal((await hub(b,'feed')).xpBonus,prev);
 assert.equal((await bot('review',{...args,ticket:await queue(),decision:'reject',reason:'privacy'})).status,'rejected');
 assert.equal((await hub(c,'history')).items[0].undo,false);
 await hub(b,'settings',{topics:[]});
 assert.equal((await bot('personal')).items.length,0);
 await db.exec('reset role');
 console.log('PASS 0.94 private activity, reports, opt-in, bot identity, replay, undo, XP and deletion of private photos')
 await require('./medals-db.cjs')({db,sql,as,one,a,b});
 await require('./product-review-db.cjs')({db,sql,as,one,service,a,b,c,hub})
}
