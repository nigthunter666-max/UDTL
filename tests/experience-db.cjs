// npm install --no-save @electric-sql/pglite  (disposable in-memory PostgreSQL only)
const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const sql=name=>fs.readFileSync(path.join(__dirname,'../supabase/migrations/',name+'.sql'),'utf8');
const {randomUUID}=require('node:crypto');
async function run(db){
 const a=randomUUID(),b=randomUUID(),c=randomUUID();
 await db.exec(`
 create role anon;create role authenticated;
 create schema auth;create table auth.users(id uuid primary key);
 create table public.telegram_accounts(user_id uuid primary key references auth.users);
 insert into auth.users values('${a}'),('${b}'),('${c}');
 insert into public.telegram_accounts select id from auth.users;
 create function auth.uid() returns uuid language sql stable as $$
   select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table public.mock(account uuid,cat text,name text,grade text,body text,photo text,at text,
   image uuid default gen_random_uuid(),primary key(account,cat,name));
 create function public.udtl_tiers21(op text,args jsonb default '{}') returns jsonb
 language plpgsql as $$
 begin
   if op='photo' then return (select to_jsonb(photo) from public.mock where image::text=args->>'id'); end if;
   if op='save' then
     insert into public.mock as m(account,cat,name,grade,body,photo)
     values(auth.uid(),args->>'cat',args->>'name',args->>'grade',args->>'body',args->>'image')
     on conflict(account,cat,name) do update set grade=excluded.grade,body=excluded.body,
       at=clock_timestamp()::text,photo=coalesce(excluded.photo,m.photo),image=case when excluded.photo is null then m.image else gen_random_uuid() end;
   end if;
   return jsonb_build_object('entries20',coalesce((select jsonb_agg(jsonb_build_object('author',
     case when account=auth.uid() then 'self' else 'other' end,'cat',cat,'name',name,'grade',grade,
      'body',body,'image',image,'at',at)) from public.mock),'[]'::jsonb));
 end $$;
 insert into public.mock(account,cat,name,grade,body,photo) values('${a}','Чай','Улун','B','','/9j/base');
 `);
 await db.exec(sql('20261214000000_udtl_friends'));
 const update=sql('20261215000000_udtl_experience');
 await db.exec(update);await db.exec(update);
 const one=async(s,params=[])=>(await db.query(s,params)).rows[0].x;
 const as=async id=>{await db.exec('reset role; set role authenticated;');await one("select set_config('request.jwt.claim.sub',$1,false) x",[id])};
 const call=(op,args={},copy=false)=>one('select public.udtl_xp57($1,$2::jsonb,$3) x',[op,JSON.stringify(args),copy]);
 const taste={sweetness:1,acidity:2,intensity:5,finish:3},code='4006381333931';
 const save=async(name,image=null,copy=false)=>{
  const data=await call('save',{cat:'Чай',name,body:'Прекрасный чай',grade:'A',image,taste,code,xpMeta:{added:true,first:999,own:true,originalAt:'2099-01-01'}},copy);
  const own=data.entries20.find(r=>r.author==='self'&&r.name===name);
  assert(own.xpMeta&&(!own.xpMeta.first||own.xpMeta.first<=data.xpNow));return own.xpMeta
 };
 const sync=()=>one("select public.udtl_social35('sync') x");
 await db.exec('set role anon');
 await assert.rejects(call('get'),/permission denied/);
 await as(randomUUID());await assert.rejects(call('get'),/login_required/);
 await as(a);await assert.rejects(call('anything'),/invalid_operation/);
 await assert.rejects(db.exec('select * from udtl_xp.ratings'),/permission denied/);
 assert.equal((await call('get')).entries20[0].xpMeta,undefined);
 const legacy=await save('Улун');
 assert.deepEqual(legacy,{first:null,own:false,added:false,shared:false});
 // Upgrade with a real null-first row already present. A subsequent edit
 // must not backfill the timestamp from that earlier edit.
 await db.exec('reset role');
 const origin=sql('20261215010000_udtl_xp_origin');
 await db.exec(origin);await db.exec(origin);
 const migration=sql('20261215190000_udtl_taste');
 await db.exec(migration);await db.exec(migration);
 await as(a);
 const initial=await call('get');
 assert.equal(initial.tasteVersion,1);
 assert.equal(initial.canDeleteReview,false);
 assert.equal(initial.entries20[0].taste,undefined);
 const updateTea={cat:'Чай',name:'Улун',grade:'A',body:'Вкусный чай',taste};
 for(const bad of [undefined,null,[],{},4,{...taste,other:1},{...taste,sweetness:0},{...taste,acidity:'3'},
  {...taste,finish:2.5},{...taste,intensity:6},{...taste,finish:null}]){
  await assert.rejects(call('save',{...updateTea,taste:bad}),/invalid_taste/)
 }
 assert.deepEqual((await call('get')).entries20,initial.entries20);
 const edited=await call('save',updateTea);
 assert.deepEqual(edited.entries20[0].taste,taste);
 const different={...taste,finish:4};
 const second=await call('save',{...updateTea,taste:different});
 assert.deepEqual(second.entries20[0].taste,different);
 assert.deepEqual(second.entries20[0].xpMeta,edited.entries20[0].xpMeta);
 await as(b);
 const visible=(await call('get')).entries20[0];
 assert.deepEqual(visible.taste,different);assert.equal(visible.xpMeta,undefined);
 assert.equal(visible.code,undefined);
 for(const invalid of [undefined,'','00000000','4006381333930',4006381333931])
  await assert.rejects(call('save',{...updateTea,code:invalid,image:'/9j/share'},true),/scan_required/);
 assert.equal((await call('get')).entries20.length,1);
 await as(a);
 console.log('PASS taste validation, no defaults on legacy rows, edit without rescan, visible scores, private XP and required GTIN for another voter');
 await assert.rejects(db.exec('select original_at from udtl_xp.ratings'),/permission denied/);
 assert.deepEqual(await save('Улун'),legacy);
 await db.exec(`reset role;
  insert into public.mock(account,cat,name,grade,photo,at) values
    ('${a}','Чай','Ройбуш','B','/9j/red','2026-12-14T09:00:00Z'),
    ('${a}','Чай','Матча','A','/9j/green','2026-12-15T00:12:00Z')`);
 await as(a);
 for(const [name,at] of [['Ройбуш','2026-12-14T09:00:00Z'],['Матча','2026-12-15T00:12:00Z']]){
  const firstEdit=await save(name);
  assert.equal(firstEdit.first,null);
  assert.equal(firstEdit.originalAt,at);
  assert.equal((await save(name,'/9j/replace')).originalAt,at);
  const row=(await call('get')).entries20.find(r=>r.name===name);
  assert.notEqual(row.at,at);
  assert.equal(row.xpMeta.originalAt,at);
 }
 const created=await save('Мята','/9j/green');
 assert(created.added&&created.own&&created.first>1000000000000&&!created.shared);
 assert.deepEqual(await save('Мята'),created);
 assert.deepEqual(await save('Мята','/9j/green2'),created);
 await sync();
 await as(b);await sync();
 assert((await call('get')).entries20.every(r=>!r.xpMeta));
 const other=await save('Улун','/9j/base');
 assert(!other.added&&!other.own&&!other.shared&&other.first);
 await db.exec(`reset role;insert into udtl_social.connections(sender,recipient,accepted) values('${a}','${b}',true)`);
 await as(b);
 const copied=await save('Мята','/9j/green2',true);
 assert(!copied.added&&!copied.own&&copied.shared&&copied.first);
 const newPhoto=await save('Мята','/9j/private');
 assert.deepEqual(newPhoto,{...copied,own:true});
 const shared=(await call('get')).entries20.filter(r=>r.name==='Мята');
 assert.equal(shared.length,2);
 assert.deepEqual(shared.find(r=>r.author==='other').xpMeta,created);
 assert.equal((await call('get')).entries20.find(r=>r.name==='Ройбуш').xpMeta.originalAt,'2026-12-14T09:00:00Z');
 await as(c);
 assert((await call('get')).entries20.every(r=>!r.xpMeta));
 assert.equal((await save('Мята','/9j/green2')).own,false);
 console.log('PASS SQL migration twice, access rules, legacy edits, first save, new and copied photos, friend bonus and privacy')
 await require('./delete-review-db.cjs')({db,sql,as,one,call,sync,a,b,c});
 await require('./classic-receipts.cjs')({db,as,one,call});
}
const db=new PGlite();run(db).catch(e=>{console.error(e.message,e.where);process.exitCode=1}).finally(()=>db.close());
