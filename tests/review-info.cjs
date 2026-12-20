// Standalone PostgreSQL, never a remote URL or an actual account.
const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const sql=name=>fs.readFileSync(path.resolve(__dirname,'../supabase/migrations/'+name+'.sql'),'utf8');
const ids=Array.from({length:6},(_,i)=>'12345678-1000-4000-8000-00000000000'+i);
const actor='cccccccc-1000-4000-8000-000000000000';
const db=new PGlite();
(async()=>{
 const origin=sql('20261220161500_udtl_fair_progress').match(/create or replace function udtl_xp\.origin1105[\s\S]+?end \$\$;/)[0];
 await db.exec(`
 create role anon; create role authenticated;
 create schema udtl_private; create schema udtl_xp; create schema auth;
 create table public.telegram_accounts(user_id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$
   select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table udtl_private.entries21(id uuid primary key,uid uuid,cat text,title text,stamp timestamptz,body text,hidden boolean);
 create table udtl_xp.ratings(account uuid,category text,drink text,photo_id text,first_ms bigint,original_at text,own_photo boolean);
 create function udtl_xp.drink_id(text,text) returns text language sql immutable as $$ select lower($2) $$;
 ${origin}
 insert into udtl_private.entries21
 select id,gen_random_uuid(),'Чай','Мята','2026-12-20 21:15Z',case when n=3 then '  ' else 'Вкусно' end,n=4
 from unnest(array['${ids.join("','")}']::uuid[]) with ordinality as x(id,n);
 insert into udtl_xp.ratings
 select uid,cat,lower(title),id::text,
 case id when '${ids[0]}' then extract(epoch from stamp-interval '2 days')*1000
         when '${ids[4]}' then null else extract(epoch from stamp)*1000+25 end,
 case when id='${ids[4]}' then '2026-12-17T02:05:00Z' end,id<>'${ids[1]}'
 from udtl_private.entries21 where id<>'${ids[5]}';`);
 await db.exec(sql('20261220205000_udtl_review_info1109'));
 const query=async (values=ids)=>(await db.query('select public.udtl_review_info1109($1::uuid[]) as result',[values])).rows[0].result;
 await db.exec('set role anon');
 await assert.rejects(query(),/permission denied/);
 await db.exec('reset role; set role authenticated');
 await assert.rejects(query(),/telegram_required/);
 await db.exec("set request.jwt.claim.sub='"+actor+"'");
 await assert.rejects(query(),/telegram_required/);
 await db.exec("reset role; insert into public.telegram_accounts values ('"+actor+"'); set role authenticated");
 await assert.rejects(query(Array(101).fill(ids[0])),/invalid_batch/);
 await assert.rejects(db.exec('select * from udtl_private.entries21'),/permission denied/);
 assert.deepEqual(await query([]),{});
 assert.deepEqual(await query(),{
  [ids[0]]:{photo:true,edited:true,day:'2026-12-19'},
  [ids[1]]:{photo:false,edited:false,day:'2026-12-21'},
  [ids[4]]:{photo:true,edited:true,day:'2026-12-17'},
  [ids[5]]:{photo:false,edited:false,day:'2026-12-21'}
 });
 console.log('PASS review metadata, Moscow dates, no activity flags, avatar or account data, hidden and empty reviews excluded, role restrictions')
})().catch(err=>{console.error(err.message);process.exitCode=1}).finally(()=>db.close())
