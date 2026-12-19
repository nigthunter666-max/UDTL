const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const migration=readFileSync(require.resolve('../supabase/migrations/20261219084249_udtl_health141.sql'),'utf8');
async function run(){
 const db=new PGlite();
 const a='00000000-0000-4000-8000-000000000001',b=a.slice(0,-1)+'2';
 const query=async(sql,params=[])=>(await db.query(sql,params)).rows[0].v;
 const act=async id=>query("select set_config('request.jwt.claim.sub',$1,false) v",[id]);
 const health=(op,area=null,reason=null)=>query('select public.udtl_health141($1,$2,$3) v',[op,area,reason]);
 try{
  await db.exec(`create role authenticated;create role anon;create schema auth;create schema udtl_xp;
   create table public.telegram_accounts(user_id uuid);
   insert into public.telegram_accounts values ('${a}'),('${b}');
   create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
   create function udtl_xp.is_cover_owner(actor uuid) returns boolean language sql as $$select actor='${a}'::uuid$$;`);
  const backup=await db.dumpDataDir();
  await db.exec(migration);await db.exec(migration);
  await db.exec('set role anon');
  await assert.rejects(health('report','save','server'),/permission denied/);
  await db.exec('reset role;set role authenticated');
  await assert.rejects(health('report','save','server'),/login_required/);
  await act(b);
  await assert.rejects(query('select count(*) v from udtl_xp.faults141'),/permission denied/);
  await assert.rejects(health('read'),/forbidden/);
  await assert.rejects(health('report','save','raw text'),/invalid_signal/);
  await assert.rejects(health('report',null,'timeout'),/invalid_signal/);
  assert.deepEqual(await health('report','save','server'),{});
  await db.exec("reset role;update udtl_xp.faults141 set reported=reported-interval '2 minutes';set role authenticated");
  await act(a);
  const rows=await health('read');assert.equal(rows.length,1);
  assert.deepEqual(Object.keys(rows[0]).sort(),['area','at','reason']);
  await health('report','save','server');assert.deepEqual(await health('read'),rows);
  await db.exec("reset role;update udtl_xp.faults141 set reported=reported-interval '25 hours';set role authenticated");
  assert.deepEqual(await health('read'),[]);
  await health('report','save','server');assert.equal((await health('read')).length,1);
  const restored=new PGlite({loadDataDir:backup});
  try{
   assert.deepEqual((await restored.query("select to_regclass('udtl_xp.faults141') x,count(*)::int n from public.telegram_accounts")).rows,[{x:null,n:2}])
  }finally{await restored.close()}
  console.log('PASS isolated health migration, rollback, access, minimal fields, deduplication and expiry')
 }finally{await db.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
