// Reproduce a scanned, grade-only save through the XP and legacy RPCs.
// The legacy schema is not in Git. Use a small contract fixture and synthetic accounts.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const migration=name=>readFileSync('supabase/migrations/'+name+'.sql','utf8');
const patch=migration('20261219080000_udtl_optional_review');
const legacy=`create or replace function public.udtl_tiers21(op text,args jsonb default '{}')
 returns jsonb language plpgsql security definer set search_path='' as $$
 declare u uuid:=auth.uid(); b text:=trim(args->>'body'); t text:=trim(args->>'name'); g text:=args->>'grade';
 begin
 if not exists(select from public.telegram_accounts where user_id=u) then raise exception 'telegram_required';end if;
 if op='save' then
   if (args->>'cat'='Чай' and length(t)>0 and length(t)<=100 and length(b) between 1 and 1200 and b ~ '[^[:space:]]' and g in ('F','D','C','B','A','S')) is not true then raise exception 'invalid';end if;
   insert into udtl_private.entries21(uid,cat,title,grade,body,jpeg)
   values(u,args->>'cat',t,g,b,args->>'image')
   on conflict(uid,cat,norm) do update set grade=excluded.grade,body=excluded.body;
 end if;
 return jsonb_build_object('entries20',coalesce((select jsonb_agg(jsonb_build_object(
   'author',case when uid=u then 'self' else 'other' end,'cat',cat,'name',title,
   'image',id,'grade',grade,'at',extract(epoch from stamp)*1000,'body',body))
   from udtl_private.entries21 where not hidden),'[]'::jsonb));
 end $$;`;
async function test(db,source=legacy){
 const who=randomUUID(),peer=randomUUID();
 await db.exec(`create role anon;create role authenticated;
 create schema auth;create table auth.users(id uuid primary key);
 create table public.telegram_accounts(user_id uuid primary key references auth.users);
 insert into auth.users values('${who}'),('${peer}');
 insert into public.telegram_accounts select id from auth.users;
 create function auth.uid() returns uuid language sql stable as $$
   select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create function public.udtl_is_mod() returns boolean language sql as $$select false$$;
 create schema udtl_private;
 create table udtl_private.people21(uid uuid primary key,handle uuid default gen_random_uuid(),nick text,avatar text);
 create table udtl_private.entries21(id uuid default gen_random_uuid() primary key,uid uuid not null,cat text not null,
   title text not null,norm text generated always as (regexp_replace(replace(lower(title),'ё','е'),'[^а-яa-z0-9]+','','g')) stored,
   grade text not null,body text not null,jpeg text not null,stamp timestamptz default now(),hidden boolean default false,unique(uid,cat,norm));
 create table public.drinks(id uuid primary key,name text);
 create table public.user_drink_ratings(drink_id uuid,user_id uuid,tier text);
 create table public.reviews(drink_id uuid,user_id uuid,body text,is_hidden boolean);
 ${source}
 revoke all on function public.udtl_tiers21(text,jsonb) from public,anon;
 grant execute on function public.udtl_tiers21(text,jsonb) to authenticated;`);
 for(const name of ['20261214000000_udtl_friends','20261215000000_udtl_experience','20261215010000_udtl_xp_origin',
  '20261215180000_udtl_delete_review','20261215190000_udtl_taste','20261216000000_udtl_reward_history',
  '20261216093500_udtl_review_timestamp','20261217020000_udtl_optional_taste'])await db.exec(migration(name));
 const one=async(s,params=[])=>(await db.query(s,params)).rows[0].x;
 const actor=async id=>{await db.exec('reset role; set role authenticated');await one("select set_config('request.jwt.claim.sub',$1,false) x",[id])};
 const call=async(op,args={})=>one('select public.udtl_xp57($1,$2::jsonb,true) x',[op,JSON.stringify(args)]);
 const image=Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(100),Buffer.from([255,217])]).toString('base64');
 const row={cat:'Чай',name:'Улун',grade:'A',body:'',code:'4006381333931',image};
 const save=async args=>(await call('save',{...row,...args})).entries20.find(r=>r.author==='self'&&r.name==='Улун');
 const attrs=async()=>one("select jsonb_build_array(oid,proowner,proacl,prosecdef,proconfig) x from pg_proc where oid='public.udtl_tiers21(text,jsonb)'::regprocedure");
 const before=await attrs();
 await actor(who);
 assert.equal((await call('get')).tasteOptional,true);
 await assert.rejects(save(),e=>e.code==='P0001'&&e.message==='invalid');
 assert.equal((await call('get')).entries20.length,0);
 await db.exec('reset role');
 console.log('PASS reproduced SAVE-P0001 on a scanned A without taste or text');
 const original=await one("select pg_get_functiondef('public.udtl_tiers21(text,jsonb)'::regprocedure) x");
 await db.exec(patch);await db.exec(patch);
 assert.deepEqual(await attrs(),before);
 await db.exec('set role anon');await assert.rejects(call('get'),/permission denied/);
 await actor(randomUUID());await assert.rejects(save(),/login_required/);
 await actor(who);
 for(const body of [undefined,null,123,false,{},[], '   ','a'.repeat(1201)])await assert.rejects(save({body}),/invalid/);
 await assert.rejects(save({code:'4006381333932'}),/scan_required/);
 await assert.rejects(save({grade:'Z'}),/invalid/);
 await assert.rejects(save({taste:{}}),/invalid_taste/);
 const first=await save();
 assert.equal(first.grade,'A');assert.equal(first.body,'');assert.equal(first.taste,undefined);
 assert(first.xpMeta.first);
 const read=async()=>(await call('get')).entries20.find(r=>r.author==='self');
 assert.deepEqual(await read(),first);
 const edit=await save({grade:'B',code:undefined});
 assert.equal(edit.grade,'B');assert.equal(edit.image,first.image);assert.equal(edit.xpMeta.first,first.xpMeta.first);
 const taste={sweetness:3,acidity:2,intensity:4,finish:5};
 assert.deepEqual((await save({taste})).taste,taste);
 assert.equal((await save({body:'Хороший чай'})).body,'Хороший чай');
 assert.equal((await save({body:'я'.repeat(1200)})).body.length,1200);
 await actor(peer);
 const shared=await save();assert.notEqual(first.image,shared.image);assert.equal(shared.body,'');
 await actor(who);assert.equal((await read()).body.length,1200);
 await db.exec('reset role');
 assert.equal(await one('select count(*)::int x from udtl_xp.receipts'),2);
 assert.equal(await one('select count(*)::int x from udtl_private.entries21'),2);
 await db.exec(original);
 assert.deepEqual(await attrs(),before);
 await actor(peer);await assert.rejects(save(),/invalid/);
 assert.equal((await read()).body,'');
 console.log('PASS grade-only save, reload, edit, shared photo, taste, no duplicate XP, validation, grants and restore')
}
module.exports=test;
if(require.main===module){
 const db=new PGlite();
 test(db).catch(e=>{console.error(e.message,e.stack);process.exitCode=1}).finally(()=>db.close())
}
