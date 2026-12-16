// Test the exact SQL Editor paste on a disposable recreation of the three
// observed relations. The old RPC is a fixture, not the live implementation.
const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const sql=read('tools/review-install.sql');
assert.equal(sql,require('../tools/review-install.cjs').compile(),'Regenerate tools/review-install.sql');
assert.equal(sql.match(/^ROLLBACK;$/gm)?.length,1);
assert(!/^commit;/im.test(sql));
const activate=sql.replace(/^ROLLBACK;$/m,'COMMIT;');
const {randomUUID,createHash}=require('node:crypto');
const a=randomUUID(),b=randomUUID(),id=randomUUID(),second=randomUUID(),item=randomUUID();
const mandarin='Черноголовка Газированный напиток &quot;Мандарин&quot;';
const setup=`
 create role anon;create role authenticated;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table public.profiles(id uuid primary key references auth.users);
 create table public.telegram_accounts(user_id uuid primary key references public.profiles on delete cascade);
 create table public.drinks(id uuid primary key,barcode text unique);
 create table public.reviews(id uuid primary key,drink_id uuid references public.drinks on delete cascade);
 create schema udtl_private;
 create table udtl_private.people21(uid uuid primary key references public.profiles on delete cascade);
 create table udtl_private.entries21(
   id uuid primary key default gen_random_uuid(), uid uuid references udtl_private.people21 on delete cascade,
   cat text, title text,norm text,body text,grade text,jpeg text,hidden boolean default false,
   stamp timestamptz default clock_timestamp(),unique(uid,cat,norm));
 create table udtl_private.comments26(
   id bigint primary key,entry_id uuid references udtl_private.entries21(id) on delete cascade,
   author uuid references auth.users on delete cascade, body text,hidden boolean,created timestamptz);
 create table udtl_private.reactions25(
   entry_id uuid references udtl_private.entries21(id) on delete cascade,
   actor uuid references auth.users on delete cascade,kind text,primary key(entry_id,actor));
 insert into auth.users values('${a}'),('${b}');
 insert into public.profiles select id from auth.users;
 insert into public.telegram_accounts select id from auth.users;
 insert into udtl_private.people21 select id from auth.users;
 insert into public.drinks values('${item}','4602441021116');
 insert into public.reviews values(gen_random_uuid(),'${item}');
 insert into udtl_private.entries21(id,uid,cat,title,norm,body,grade,jpeg) values
 ('${id}','${a}','Лимонады','${mandarin}',lower('${mandarin}'),'Приятный вкус','C','/9j/a'),
 ('${second}','${b}','Лимонады','${mandarin}',lower('${mandarin}'),'Другой отзыв','B','/9j/b');
 insert into udtl_private.comments26(id,entry_id,author,body) values
 (1,'${id}','${b}','Первый'),(2,'${second}','${a}','Второй');
 insert into udtl_private.reactions25 values ('${id}','${b}','heart'),('${second}','${a}','heart');
 create function public.udtl_discuss26() returns bigint language sql as $$
 select count(*) from udtl_private.entries21 e join udtl_private.comments26 c on c.entry_id=e.id
 join udtl_private.reactions25 r on r.entry_id=e.id $$;
 create function public.udtl_tiers21(op text,args jsonb default '{}') returns jsonb
 language plpgsql as $$
 begin
   if op='save' then
     if args->>'body'='' then raise exception 'legacy_save_refused'; end if;
     insert into udtl_private.entries21 as e(uid,cat,title,norm,body,grade,jpeg)
     values(auth.uid(),args->>'cat',args->>'name',lower(args->>'name'),args->>'body',args->>'grade',args->>'image')
     on conflict(uid,cat,norm) do update set grade=excluded.grade,body=excluded.body,stamp=clock_timestamp();
   end if;
   return jsonb_build_object('entries20',coalesce((select jsonb_agg(jsonb_build_object(
     'author',case when e.uid=auth.uid() then 'self' else 'other' end,'cat',e.cat,'name',e.title,
     'image',e.id::text,'grade',e.grade,'at',e.stamp,'body',e.body))
     from udtl_private.entries21 e where not e.hidden),'[]'::jsonb));
 end $$;`;
async function checkBackup(db){
 const snapshot=read('tools/review-backup.sql');
 const restored=async sql=>{
  await assert.rejects(db.exec(sql),/backup_checksum_mismatch|backup_restore_mismatch|backup_space_check_required/);
  await db.exec('rollback');
  assert.equal((await db.query("select to_regnamespace('udtl_review_backup_0751') v")).rows[0].v,null)
 };
 await db.exec('create role service_role bypassrls');
 await db.query("update udtl_social.members set nickname='Private',photos=array[$1::text] where account=$2",[id,a]);
 await restored(snapshot.replace('>450000000','>0'));
 await restored(snapshot.replace('-- Начало проверки архива',"update udtl_review_backup_0751.archive set sha='broken' where part=1;"));
 await restored(snapshot.replace('-- Сверка в обе стороны',"update pg_temp.restored_entries set jpeg='damaged'; -- Сверка в обе стороны"));
 const status=(await db.exec(snapshot)).at(-1).rows[0];
 assert.equal(status.udtl_review_backup,'BACKUP_OK');
 assert.deepEqual(['total_rows','reviews','comments','reactions','photo_lists'].map(k=>Number(status[k])),[7,2,2,2,1]);
 assert(!JSON.stringify(status).includes(a));
 const exported=(await db.query(read('tools/review-backup-export.sql'))).rows;
 assert.equal(exported.length,7);
 for(const [index,row] of exported.entries()){
  assert.equal(Number(row.part),index+1);
  assert.equal(Number(row.total_rows),exported.length);
  assert.match(row.payload,/^[A-Za-z0-9+/]+=*$/);
  const bytes=[row.part,row.kind,row.payload].join(':');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha);
  const data=JSON.parse(Buffer.from(row.payload,'base64'));
  if(row.kind==='photos')assert.deepEqual(data,{account:a,photos:[id]});
  if(row.kind==='entry'&&data.id===id)assert.equal(data.jpeg,'/9j/a');
 }
 const digest=async()=> (await db.query("select sha from udtl_review_backup_0751.archive order by part")).rows;
 const expected=await digest();
 assert.equal((await db.query("select to_regclass('pg_temp.restored_entries') temp")).rows[0].temp,null);
 for(const role of ['anon','authenticated','service_role']){
  await db.exec('set role '+role);
  await assert.rejects(db.query('select * from udtl_review_backup_0751.archive'),/permission denied/);
  await db.exec('reset role')
 }
 await assert.rejects(db.exec(snapshot),/backup_already_exists/);
 await db.exec('rollback');
 assert.deepEqual(await digest(),expected);
 console.log('PASS private backup, storage guard, corrupt archive rollback, exact temporary restore, access controls and no overwrite');
}
const optional=read('supabase/migrations/20261217020000_udtl_optional_taste.sql');
async function checkTimestampUpgrade(db,catalogue,rows){
 // Reproduce the original five migrations on the disposable pre-installation backup.
 const version='20261216093500_udtl_review_timestamp';
 const patch=read('supabase/migrations/'+version+'.sql');
 const baseline=activate.slice(0,activate.indexOf('-- '+version))+
   activate.slice(activate.indexOf('-- entries20.image and the discussion key'));
 await db.exec(baseline);
 await db.exec(catalogue.replace("'at',e.stamp","'at',extract(epoch from e.stamp)*1000"));
 await db.exec("update udtl_private.entries21 set stamp='2026-12-15 07:55:41.123456+00'");
 const before=await rows(db);
 const one=async(s,params=[])=>(await db.query(s,params)).rows[0].v;
 const author=async()=>{
  await db.exec('set role authenticated');
  await one("select set_config('request.jwt.claim.sub',$1,false) v",[a])
 };
 const remove=entry=>one('select public.udtl_delete_review($1::jsonb) v',[JSON.stringify(entry)]);
 const history=async()=>one("select public.udtl_xp57('get')->'xpHistory' v");
 const acl=()=>one("select proacl::text v from pg_proc where oid='udtl_xp.udtl_delete_review(jsonb)'::regprocedure");
 const grants=await acl();
 const ratingACL=()=>one("select proacl::text v from pg_proc where oid='udtl_xp.udtl_xp57(text,jsonb,boolean)'::regprocedure");
 const previousACL=await ratingACL();
 await db.exec(optional);await db.exec(optional);
 assert.equal(await ratingACL(),previousACL);
 assert.deepEqual(await rows(db),before);
 await author();
 const entry=(await one("select public.udtl_xp57('get')->'entries20' v")).find(r=>r.author==='self');
 assert.equal(entry.at,1797321341123.456);
 await assert.rejects(remove(entry),/changed_review/,'a JSON number loses trailing zeroes in the browser');
 assert.deepEqual(await history(),[]);
 await db.exec('reset role');
 for(let i=0;i<2;i++)assert.equal((await db.exec(patch)).at(-1).rows[0].udtl_review_update,'REVIEW_TIME_OK');
 assert.equal(await acl(),grants);
 assert.deepEqual(await rows(db),before);
 await author();
 for(const at of [entry.at+0.001,Math.trunc(entry.at),String(entry.at),null]){
  await assert.rejects(remove({...entry,at}),/changed_review/);
 }
 assert.deepEqual(await history(),[]);
 const saved=await remove(entry);
 assert.equal(saved.deleted,id);
 assert.equal(saved.xpHistory.length,1);
 assert.equal(saved.entries20.length,1);
 assert.equal(saved.entries20[0].image,second);
 // The installer must leave a custom implementation untouched.
 await db.exec("reset role; create or replace function udtl_xp.udtl_delete_review(args jsonb) returns jsonb language sql security definer as $$select '{}'::jsonb$$");
 await assert.rejects(db.exec(patch),/unexpected_review_implementation/);
 await db.exec('rollback');
 assert.deepEqual(await one("select udtl_xp.udtl_delete_review('{}') v"),{});
 console.log('PASS upgrade from old RPC, exact numeric timestamp, real microsecond conflict, private grants and custom body guard');
}
async function test(db){
 const one=async(s,params=[])=>(await db.query(s,params)).rows[0].v;
 const state=async()=>one("select public.udtl_xp57('get') v");
 const role=async account=>{
  await db.exec('reset role;set role authenticated');
  await one("select set_config('request.jwt.claim.sub',$1,false) v",[account])
 };
 const remove=async entry=>one('select public.udtl_delete_review($1::jsonb) v',[JSON.stringify(entry)]);
 const save=async args=>one("select public.udtl_xp57('save',$1::jsonb) v",[JSON.stringify(args)]);
 const tables=['udtl_private.entries21','udtl_private.comments26','udtl_private.reactions25','public.drinks','public.reviews'];
 const rows=async conn=>Promise.all(tables.map(async name=>(await conn.query('select * from '+name+' order by 1')).rows));
 const failed=async (statement,pattern)=>{
   await assert.rejects(db.exec(statement),pattern);
   await db.exec('rollback');
   assert.equal(await one("select to_regnamespace('udtl_xp') v"),null)
 };
 await db.exec(setup);
 const original=await rows(db);
 await failed(activate,/missing_auth_or_social_tables/);
 await db.exec(read('supabase/migrations/20261214000000_udtl_friends.sql'));
 await db.exec('create table public.dependent(entry_id uuid references udtl_private.entries21 on delete cascade)');
 await failed(activate,/check_incoming_review_references/);
 await db.exec('drop table public.dependent');
 await db.exec("alter table udtl_private.reactions25 drop constraint reactions25_entry_id_fkey");
 await failed(activate,/check_incoming_review_references/);
 await db.exec("alter table udtl_private.reactions25 add foreign key(entry_id) references udtl_private.entries21 on delete cascade");
 const catalogue=setup.slice(setup.indexOf('create function public.udtl_tiers21'))
   .replace('create function','create or replace function');
 await db.exec(catalogue.replace("'image',e.id::text","'image',e.jpeg"));
 await failed(activate,/check_entries20_image_mapping/);
 await db.exec(catalogue);
 await db.exec('alter table udtl_social.members rename column photos to unknown_photos');
 await failed(activate,/check_account_and_social_columns/);
 await db.exec('alter table udtl_social.members rename column unknown_photos to photos');
 const paste=async query=>(await db.exec(query)).at(-1).rows[0].udtl_review_update;
 assert.equal(await paste(sql),'CHECK_OK');
 assert.equal(await one("select to_regnamespace('udtl_xp') v"),null);
 assert.equal(await one("select to_regnamespace('udtl_removal') v"),null);
 assert.deepEqual(await rows(db),original);
 console.log('PASS dependency, cascade, FK, photo mapping and social column checks, rehearsal rolls back all DDL');
 await checkBackup(db);
 assert.deepEqual(await rows(db),original);
 const backup=await db.dumpDataDir('gzip');
 assert.equal(await paste(activate),'INSTALLED');
 assert.deepEqual(await rows(db),original);
 await assert.rejects(db.exec(activate),/existing_installation_requires_review/);await db.exec('rollback');
 const flags=(await db.query(read('tools/review-readiness.sql'))).rows[0].udtl_review_status;
 assert(flags.delete_rpc&&flags.xp&&flags.history&&flags.authenticated_execute&&flags.reports_capability);
 assert.deepEqual(flags.bindings,{comments:true,reactions:true,ratings:true});
 await db.exec('set role anon');await assert.rejects(remove({image:id}),/permission denied/);
 await role(a);
 const entry=(await state()).entries20.find(r=>r.author==='self');
 assert.equal(entry.image,id);
 assert.equal((await state()).canDeleteReview,true);
 assert.equal((await state()).tasteVersion,1);
 assert.equal((await state()).tasteOptional,true);
 await assert.rejects(remove({...entry,grade:'S'}),/changed_review/);
 await assert.rejects(remove({...entry,at:entry.at+'0'}),/changed_review/);
 await role(b);await assert.rejects(remove(entry),/changed_review/);
 await role(a);const result=await remove(entry);
 assert.equal(result.deleted,id);
 assert.equal(result.xpHistory.length,1);
 assert.equal(result.xpHistory[0].reviewed,true);
 assert.equal(result.entries20.length,1);assert.equal(result.entries20[0].image,second);
 await assert.rejects(remove(entry),/changed_review/);
 await db.exec('reset role');
 const [reviews,comments,reactions,products,archive]=await rows(db);
 assert.equal(Number(await one("select count(*) v from udtl_review_backup_0751.archive")),7);
 assert.deepEqual(await one("select photos v from udtl_social.members where account=$1",[a]),[]);
 assert.deepEqual(reviews,original[0].filter(r=>r.id===second));
 assert.deepEqual(comments,original[1].filter(r=>r.entry_id===second));
 assert.deepEqual(reactions,original[2].filter(r=>r.entry_id===second));
 assert.deepEqual(products,original[3]);assert.deepEqual(archive,original[4]);
 await assert.rejects(db.exec("insert into udtl_private.comments26(id,entry_id) values(3,'"+id+"')"),/foreign key/);
 await role(a);
 const {cat,name}=result.xpHistory[0];
 assert.equal(cat,'Лимонады');assert.equal(name,mandarin);
 const post={name,cat,grade:'C',body:'Повтор',image:'/9j/new',
   code:'04602441021116',taste:{sweetness:3,acidity:2,intensity:3,finish:3}};
 const repeat=(await save(post)).entries20.find(r=>r.author==='self');
 assert.equal(repeat.xpMeta.repeat,true);assert.notEqual(repeat.image,id);
 assert.deepEqual(repeat.taste,post.taste);assert.equal(repeat.body,post.body);
 const {taste,...plain}=post;
 const edit=(await save({...plain,grade:'A'})).entries20.find(r=>r.author==='self');
 assert.deepEqual(edit.taste,taste);
 assert.equal((await remove(edit)).xpHistory.length,1);
 const again=(await save(plain)).entries20.find(r=>r.author==='self');
 assert.equal(again.taste,undefined);assert.equal(again.xpMeta.repeat,true);
 await remove(again);
 const milk={...plain,cat:'Молоко',name:'Молоко 2,5%',code:'4640001732652'};
 for(const code of [undefined,'4640001732651'])await assert.rejects(save({...milk,code}),/scan_required/);
 for(const bad of [null,{},[],{...taste,acidity:0},{...taste,finish:6},{...taste,extra:4}]){
  await assert.rejects(save({...milk,taste:bad}),/invalid_taste/)
 }
 const added=(await save(milk)).entries20.find(r=>r.author==='self');
 assert.equal(added.taste,undefined);assert.equal(added.code,undefined);
 assert(added.xpMeta.first&&!added.xpMeta.repeat);
 assert.equal((await state()).entries20.find(r=>r.author==='self').taste,undefined);
 console.log('PASS optional taste, GTIN, grade edits preserve old answers, no invented values or XP after deletion');
 await role(b);assert.deepEqual((await state()).xpHistory,[]);
 const fresh={...post,code:'4006381333931',name:'Персик'};
 for(const owner of [a,b]){
   await role(owner);
   const r=(await save(fresh)).entries20.find(x=>x.author==='self'&&x.name===fresh.name);
   assert(r.xpMeta.first&&!r.xpMeta.repeat);
   await remove(r);
   const changed=await save({...fresh,code:'04006381333931',name:'Персик новый'});
   assert.equal(changed.entries20.find(x=>x.author==='self'&&x.name==='Персик новый').xpMeta.repeat,true);
 }
 console.log('PASS entry UUID as image, legacy C review, owner-only removal, no collateral deletions, GTIN credit per user');
 const recovered=await PGlite.create({loadDataDir:backup});
 try{
   assert.deepEqual(await rows(recovered),original);
   assert.equal((await recovered.query("select to_regnamespace('udtl_xp') v")).rows[0].v,null);
   await checkTimestampUpgrade(recovered,catalogue,rows)
 }finally{await recovered.close()}
 console.log('PASS recovery from pre-installation backup in disposable database');
}
const db=new PGlite();
test(db).catch(e=>{console.error(e.message,e.where,e.stack?.slice(0,600));process.exitCode=1}).finally(()=>db.close());
