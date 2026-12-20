const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
module.exports=async({db,sql,as,one})=>{
 const {levelSummaries,publicProfile}=await import('../supabase/functions/community/levels.mjs');
 const migration=sql('20261220120000_udtl_level_inputs');
 await db.exec(migration);await db.exec(migration);
 await db.exec('create table udtl_private.comments26(id bigint primary key,entry_id uuid,author uuid,hidden boolean)');
 const profiles=sql('20261220150000_udtl_public_profiles');
 await db.exec(profiles);await db.exec(profiles);
 const a=randomUUID(),b=randomUUID(),c=randomUUID(),peer='816947302',pending='916947302';
 const ids=['self',peer,pending],now=Date.parse('2026-12-16T08:00:00Z');
 const read=(actor,targets)=>one('select public.udtl_level_inputs186($1,$2) x',[actor,targets]);
 const profile=(actor,id)=>one('select public.udtl_profile_inputs1103($1,$2) x',[actor,id]);
 const author=(actor,photo,reply=null)=>one('select public.udtl_profile_author1103($1,$2,$3) x',[actor,photo,reply]);
 await db.exec(`insert into auth.users values('${a}'),('${b}'),('${c}');
 insert into public.telegram_accounts(user_id) values('${a}'),('${b}'),('${c}');
 insert into udtl_social.members(account,code,nickname) values
 ('${a}','716947302','А'),('${b}','${peer}','Б'),('${c}','${pending}','В');
 insert into udtl_social.connections(sender,recipient,accepted)
 values('${b}','${a}',true),('${a}','${c}',false);
 with drinks as (
  insert into public.mock(account,cat,name,grade,body)
  select '${b}','Энергетики','Test '||i,'A','Отзыв' from generate_series(1,29) i returning *
 ) insert into udtl_xp.ratings(account,category,drink,photo_id,first_ms,own_photo,added,shared)
 select account,cat,udtl_xp.drink_id(cat,name),image::text,${now}+split_part(name,' ',2)::int,false,false,false from drinks;
 insert into udtl_xp.bonuses(account,award_id,points,awarded_at)
 values('${b}',gen_random_uuid(),125,'2026-12-15 17:00Z');
 with photo as (
  insert into udtl_xp.catalogue_photos(code,jpeg,account,created_at)
  values('11223344556677','/9j/'||repeat('W',156),'${b}','2026-12-15 18:00Z') returning account,award_id
 ) insert into udtl_xp.bonuses(account,award_id,points) select account,award_id,50 from photo;
 set role anon`);
 for(const role of ['anon','authenticated']){
  if(role==='authenticated')await as(a);
  await assert.rejects(read(a,ids),/permission denied/);
  await assert.rejects(profile(a,peer),/permission denied/);
  await assert.rejects(author(a,randomUUID()),/permission denied/)
 }
 await db.exec('reset role;set role service_role');
 const view=async(actor,targets)=>levelSummaries(targets,async t=>{
  const data=await read(actor,t);
  for(const item of data){
   assert(Number.isSafeInteger(item.snapshot.xpNow));
   item.snapshot.xpNow=now+1000
  }
  return data
 },async()=>({}));
 const {levels}=await view(a,ids);
 assert.deepEqual(levels.map(v=>v.id).sort(),[peer,'self']);
 const summary=levels.find(v=>v.id===peer);
 assert.deepEqual(Object.keys(summary).sort(),['id','promotions','xp']);
 assert.equal(summary.xp,1290); // 1090 visible, 125 grant, 50 photo, 25 medal.
 assert.equal(summary.promotions.at(-1).level,12);
 assert.equal(summary.promotions.at(-1).at,now+29);
 assert.deepEqual((await view(b,['self'])).levels[0],{...summary,id:'self'});
 assert.deepEqual(await read(a,Array(65).fill(peer)),[]);
 assert.deepEqual(await view(a,[b]),{error:'invalid'});
 const removed=summary.promotions.at(-1).image;
 await db.exec(`reset role;
 insert into udtl_private.comments26 values(1,'${removed}','${c}',false),(2,'${removed}','${c}',true);
 set role service_role`);
 assert.equal(await author(b,removed,1),pending);
 assert.equal(await author(c,removed,1),null);
 assert.equal(await author(a,removed,2),null);
 assert.equal(await author(a,randomUUID(),1),null);
 assert.equal(await author(c,removed),peer);
 assert.equal(await author(b,removed),null);
 assert.equal(await author(randomUUID(),removed),null);
 assert.equal(await profile(randomUUID(),peer),null);
 assert.equal(await profile(a,'716947302'),null);
 assert.equal(await profile(a,'123'),null);
 assert.equal((await profile(a,pending)).snapshot.entries20.length,0);
 await db.exec(`reset role;
 insert into udtl_xp.receipts(account,category,drink,credit)
 values('${b}','Энергетики','test29','{"cat":"Энергетики","name":"Test 29","reviewed":true,"xpMeta":{"first":${now+29}}}');
 delete from public.mock where image='${removed}';
 set role service_role`);
 const retained=(await view(a,[peer])).levels[0];
 assert.equal(retained.xp,1290);
 assert(!JSON.stringify(retained).includes(removed));
 assert(!JSON.stringify(retained).includes('Test'));
 await db.exec(`reset role;delete from udtl_social.connections where sender='${b}';set role service_role`);
 assert.deepEqual(await view(a,[peer]),{levels:[]});
 const row=await profile(a,peer);
 row.snapshot.xpNow=now+1000;
 const card=publicProfile({id:peer,name:'Б',status:'none'},row,{},null);
 assert.equal(card.level,12);assert.equal(card.photos.length,28);
 assert(!JSON.stringify(card).includes(removed));
 assert.equal(await author(a,removed),null);
 assert.equal(await author(a,card.photos[0]),peer);
 await db.exec('reset role');
 console.log('PASS 1090 → 1290, shared level 12, receipt, no private event, ACL and revocation')
}
