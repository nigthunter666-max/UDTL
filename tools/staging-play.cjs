'use strict';
// In-memory PostgreSQL for two isolated browser roles. No remote URLs or credentials.
const {randomUUID}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
module.exports=function fixture(){
 const sql=['20261218065011_udtl_play_rooms','20261218065012_udtl_play_scores','20261218065013_udtl_play_alerts']
  .map(name=>readFileSync(join(__dirname,'../supabase/migrations',name+'.sql'),'utf8')).join('\n');
 async function start(room){
  const {PGlite}=require('@electric-sql/pglite');
  const db=new PGlite(),a=randomUUID(),b=randomUUID(),c=randomUUID(),pair=randomUUID(),other=randomUUID();
  await db.exec(`create role anon;create role authenticated;create schema auth;create schema udtl_xp;
   create schema udtl_social;create schema udtl_private;create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.jwt.claim.sub')::uuid $$;
   create table public.telegram_accounts(user_id uuid,telegram_user_id bigint);
   create table udtl_social.members(account uuid,nickname text);
   create table udtl_social.connections(ticket uuid primary key,sender uuid,recipient uuid,accepted boolean);
   create table udtl_private.entries21(uid uuid,id uuid,cat text,title text,norm text,grade text,stamp timestamptz,hidden boolean);
   create table udtl_xp.duels97(id uuid,pair uuid,host uuid,guest uuid,ends timestamptz,home_score int,away_score int,phase text);
   insert into auth.users values('${a}'),('${b}'),('${c}');
   insert into public.telegram_accounts values('${a}',7),('${b}',8);
   insert into udtl_social.members values('${a}','Саша'),('${b}','Мира'),('${c}','Соня');
   insert into udtl_social.connections values('${pair}','${a}','${b}',true),('${other}','${a}','${c}',true);
   insert into udtl_xp.duels97 select gen_random_uuid(),'${pair}','${a}','${b}',
    now()-i*interval '1 second',case when i in(4,8) then 80 else 120 end,100,'done' from generate_series(1,8) i;
   insert into udtl_xp.duels97 values(gen_random_uuid(),'${other}','${a}','${c}',now()-interval '10 seconds',5,12,'done');`);
  for(const [i,row] of room.gameEntries.entries()){
   const {cat,name,image,grade}=row;
   if(!row.mine){
    await db.query("insert into udtl_private.entries21 values ($1,$2,$3,$4,$4,$5,now(),false)",[randomUUID(),image,cat,name,grade]);
    continue
   }
   await db.query("insert into udtl_private.entries21 values ($1,$2,$3,$4,$4,$5,now(),false)",[a,image,cat,name,grade]);
   await db.query("insert into udtl_private.entries21 values ($1,$2,$3,$4,$4,$5,now(),false)",[b,randomUUID(),cat,name,'SABCDF'[i%6]]);
  }
  await db.exec(sql);
  return {close:()=>db.close(),query:(role,name,args)=>db.transaction(async tx=>{
   await tx.exec(`set local role authenticated;set local request.jwt.claim.sub='${role==='owner'?a:b}'`);
   const rsp=name==='udtl_play99'?await tx.query('select public.udtl_play99($1,$2) v',[args.op,JSON.stringify(args.payload||{})]):
     await tx.query('select public.udtl_alerts99($1,$2) v',[args.topic??null,args.onoff??null]);
   return {data:rsp.rows[0].v}
  })}
 }
 return async(room,role,name,args)=>{
  const db=await (room.games??=start(room));
  return db.query(role,name,args)
 }
}
