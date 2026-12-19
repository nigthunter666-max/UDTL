'use strict';
// In-memory PostgreSQL for two isolated browser roles. No remote URLs or credentials.
const {randomUUID}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
module.exports=function fixture(){
 const sql=['20261218065011_udtl_play_rooms','20261218065012_udtl_play_scores','20261218065013_udtl_play_alerts','20261218073052_udtl_passport','20261218125554_udtl_tasting_archive']
  .map(name=>readFileSync(join(__dirname,'../supabase/migrations',name+'.sql'),'utf8')).join('\n');
 async function start(room){
  const {PGlite}=require('@electric-sql/pglite');
  const db=new PGlite(),a=randomUUID(),b=randomUUID(),c=randomUUID(),pair=randomUUID(),other=randomUUID();
  await db.exec(`create role anon;create role service_role;create role authenticated;create schema auth;create schema udtl_xp;
   create schema udtl_social;create schema udtl_private;create table auth.users(id uuid primary key,created_at timestamptz default now());
   create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.jwt.claim.sub')::uuid $$;
   create table public.telegram_accounts(user_id uuid,telegram_user_id bigint);
   create table udtl_social.members(account uuid,nickname text);
   create table udtl_social.connections(ticket uuid primary key,sender uuid,recipient uuid,accepted boolean);
   create table udtl_private.entries21(uid uuid,id uuid,cat text,title text,norm text,grade text,stamp timestamptz,hidden boolean);
   create table udtl_xp.duels97(id uuid,pair uuid,host uuid,guest uuid,ends timestamptz,home_score int,away_score int,phase text);
   insert into auth.users(id) values('${a}'),('${b}'),('${c}');
   insert into public.telegram_accounts values('${a}',7),('${b}',8);
   insert into udtl_social.members values('${a}','Саша'),('${b}','Мира'),('${c}','Соня');
   insert into udtl_social.connections values('${pair}','${a}','${b}',true),('${other}','${a}','${c}',true);
   insert into udtl_xp.duels97 select gen_random_uuid(),'${pair}','${a}','${b}',
    now()-i*interval '1 second',case when i in(4,8) then 80 else 120 end,100,'done' from generate_series(1,8) i;
   insert into udtl_xp.duels97 values(gen_random_uuid(),'${other}','${a}','${c}',now()-interval '10 seconds',5,12,'done');`);
  for(const [i,row] of room.gameEntries.entries()){
   const {cat,name,image,grade}=row;
   if(room.passport){
    const who=({self:a,other:b,'demo-1':c})[row.author]||randomUUID();
    await db.query("insert into udtl_private.entries21 values ($1,$2,$3,$4,$4,$5,now(),false)",[who,image,cat,name,grade]);
    continue
   }
   if(!row.mine){
    await db.query("insert into udtl_private.entries21 values ($1,$2,$3,$4,$4,$5,now(),false)",[randomUUID(),image,cat,name,grade]);
    continue
   }
   await db.query("insert into udtl_private.entries21 values ($1,$2,$3,$4,$4,$5,now(),false)",[a,image,cat,name,grade]);
   await db.query("insert into udtl_private.entries21 values ($1,$2,$3,$4,$4,$5,now(),false)",[b,randomUUID(),cat,name,'SABCDF'[i%6]]);
  }
  if(room.passport)await db.exec(`update udtl_social.members set nickname='Алиса' where account='${c}';
   update auth.users set created_at=now()-interval '10 days' where id='${a}';
   insert into udtl_xp.duels97 values(gen_random_uuid(),'${pair}','${a}','${b}',now()+interval '22 hours',0,0,'pending'),
    (gen_random_uuid(),'${other}','${a}','${c}',now()+interval '16 hours',225,165,'active');`);
  await db.exec(sql);
  await db.exec(`alter table udtl_social.members add column code text;
   update udtl_social.members set code=case account when '${a}' then '426981735' when '${b}' then '531208644' else '781509342' end;`);
  await db.exec(readFileSync(join(__dirname,'../supabase/migrations/20261218152000_udtl_collector.sql'),'utf8'));
  await db.exec(readFileSync(join(__dirname,'../supabase/migrations/20261219054000_udtl_medal_dates140.sql'),'utf8'));
  await db.exec(`create function udtl_xp.is_cover_owner(actor uuid) returns boolean language sql as $$select actor='${a}'::uuid$$`);
  await db.exec(readFileSync(join(__dirname,'../supabase/migrations/20261219084249_udtl_health141.sql'),'utf8'));
  // Test cohort only. No fixed percentages, all aggregates go through the real SQL.
  if(room.passport)await db.exec(`with sample as (
   insert into auth.users(id) select gen_random_uuid() from generate_series(1,37) returning id)
   insert into udtl_xp.collectors110(account) select id from sample;
   insert into udtl_xp.medals110(account,medal) select account,'cup' from udtl_xp.collectors110;
   insert into udtl_xp.medals110(account,medal) select account,'brand:Red Bull' from udtl_xp.collectors110 limit 6;
   -- Owner already earned Burn before the Russian checklist was introduced.
   select public.udtl_issue110('${a}',array['brand:Burn']);
   select public.udtl_issue110('${b}',array['star','chat','map','cup']);
   select public.udtl_issue110('${c}',array['cup','brand:Red Bull']);
   select public.udtl_issue110('${c}',array['cup','brand:Red Bull','brand:Monster Energy']);`);

  if(!room.passport){
   const {cat,name}=room.gameEntries.find(d=>d.name.includes('Манго и маракуйя'))||room.gameEntries[0];
   const host={grade:'S',sweetness:4,acidity:3,intensity:5,finish:2};
   const guest={grade:'B',sweetness:3,acidity:5,intensity:4,finish:4};
   await db.query(`insert into udtl_xp.taste99(id,pair,host,guest,title,category,a,b,done) values
    ('dddd0000-0000-0000-0000-000000000001',$1,$2,$3,$4,$5,$6,$7,now()-interval '1 day'),
    ('dddd0000-0000-0000-0000-000000000002',$1,$2,$3,'Незаконченная',$5,$6,null,null)`,
    [pair,a,b,name,cat,JSON.stringify(host),JSON.stringify(guest)])
  }
  await db.exec(readFileSync(join(__dirname,'../supabase/migrations/20261219160000_udtl_club160.sql'),'utf8'));
  if(room.passport){
   // Seed only the isolated demonstration. Keep every author, vote and photo inside this room.
   await db.exec(`with dated as (select id,row_number() over(order by id) n from udtl_private.entries21 where uid='${a}')
    update udtl_private.entries21 e set stamp=now()-(n%3)*interval '1 day' from dated where e.id=dated.id;
    insert into udtl_club.posts(actor,body,drink,created) values
     ('${b}','Вкус спелого манго, а в конце немного кислинки. Мне больше нравится со льдом.','Манго и маракуйя',now()-interval '3 hours'),
     ('${c}','Собираю подборку для зимних прогулок. Какие вкусы посоветуете?',null,now()-interval '1 hour');
    insert into udtl_club.hearts select id,'${c}' from udtl_club.posts where actor='${b}';
    insert into udtl_club.comments(post,actor,body) select id,'${b}','Попробуй имбирный чай с лимоном!' from udtl_club.posts where actor='${c}';
    with sample as (select jsonb_agg(id) ids from (select distinct on (cat,norm) id from udtl_private.entries21 order by cat,norm,id limit 4) t)
    insert into udtl_club.posts(actor,body,board,created) select '${b}','Мой выбор на выходные',
     jsonb_build_object('theme','dawn','rows',jsonb_build_array(
       jsonb_build_object('name','Беру всегда','color','#ff9177','ids',jsonb_build_array(ids->0,ids->1)),
       jsonb_build_object('name','Под настроение','color','#83d5ff','ids',jsonb_build_array(ids->2,ids->3)))),now()-interval '30 min' from sample;`);
  }
  // Mirror the current fixture's rating changes into its isolated club. This
  // also covers a scan completed after the first visit to League or Replay.
  const seeds=new Map(room.gameEntries.map(r=>[r.image,r])),snapshots={};
  async function mirror(tx,role){
   const rows=room[role]?.rows?.();
   if(!room.passport||!rows)return;
   const actor=role==='owner'?a:b;
   const mine=rows.filter(r=>r.author==='self');
   const seeded=snapshots[role]||seeds;
   const changed=mine.filter(r=>{
    const seed=seeded.get(r.image);
    return !seed||(seed.at&&r.at!==seed.at)||r.grade!==seed.grade||r.name!==seed.name||r.cat!==seed.cat
   });
   await tx.query('delete from udtl_private.entries21 where uid=$1 and not (id=any($2::uuid[]))',[actor,mine.map(r=>r.image)]);
   for(const r of changed){
    await tx.query('delete from udtl_private.entries21 where uid=$1 and id=$2',[actor,r.image]);
    await tx.query('insert into udtl_private.entries21 values ($1,$2,$3,$4,$4,$5,to_timestamp($6/1000.0),false)',
     [actor,r.image,r.cat,r.name,r.grade,r.at])
   }
   snapshots[role]=new Map(mine.map(({image,name,grade,cat,at})=>[image,{name,grade,cat,at}]));
  }
  const initialized=new Set();
  return {close:()=>db.close(),query:(role,name,args)=>db.transaction(async tx=>{
   if(name==='issue110'){
    const actor=role==='owner'?a:b;
    const issued=await tx.query('select public.udtl_issue110($1,$2) v',[actor,args.badges]);
    if(room.passport&&!initialized.has(actor)){
     await tx.query("update udtl_xp.collectors110 set seen=now()-interval '1 day' where account=$1",[actor]);
     initialized.add(actor)
    }
    return {data:issued.rows[0].v}
   }
   if(name==='udtl_club160'&&['league','season','replay','publish','nominate','wear'].includes(args.op))await mirror(tx,role);
   await tx.exec(`set local role authenticated;set local request.jwt.claim.sub='${role==='owner'?a:b}'`);
   const rsp=name==='udtl_club160'?await tx.query('select public.udtl_club160($1,$2) v',[args.op,JSON.stringify(args.payload||{})]):
     name==='udtl_health141'?await tx.query('select public.udtl_health141($1,$2,$3) v',[args.op,args.section??null,args.kind??null]):
     name==='udtl_medal_dates140'?await tx.query('select public.udtl_medal_dates140() v'):
     name==='udtl_collector110'?await tx.query('select public.udtl_collector110($1,$2) v',[args.op,JSON.stringify(args.payload||{})]):
     name==='udtl_compass100'?await tx.query('select public.udtl_compass100($1,$2) v',[args.op,JSON.stringify(args.payload||{})]):
     name==='udtl_play99'?await tx.query('select public.udtl_play99($1,$2) v',[args.op,JSON.stringify(args.payload||{})]):
     await tx.query('select public.udtl_alerts99($1,$2) v',[args.topic??null,args.onoff??null]);
   return {data:rsp.rows[0].v}
  })}
 }
 return async(room,role,name,args)=>{
  const db=await (room.games??=start(room));
  return db.query(role,name,args)
 }
}
