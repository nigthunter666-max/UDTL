// Use only a disposable local PostgreSQL cluster. No UDTL or Supabase keys.
// Requires node-postgres ("pg"), a Unix socket and local CREATEDB/CREATEROLE.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {Client}=require('pg');
const sql=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261214000000_udtl_friends.sql'),'utf8');
const authorSql=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261214010000_udtl_author_contacts.sql'),'utf8');
async function fixture(test){
 assert(process.env.PGHOST?.startsWith('/'),'Use a local PostgreSQL socket');
 const root=new Client({database:'postgres'});
 await root.connect();
 const name='udtl_test_'+randomUUID().replaceAll('-','');
 const clients=[];
 async function connect(){
  const c=new Client({database:name});
  await c.connect();clients.push(c);return c
 }
 await root.query('create database '+name);
 try{
  const owner=await connect();
  for(const role of ['anon','authenticated']){
   if(!(await owner.query("select from pg_roles where rolname=$1",[role])).rowCount)
    await owner.query('create role '+role+' nologin')
  }
  await owner.query(`
   create schema auth;
   create table auth.users(id uuid primary key default gen_random_uuid());
   create table public.telegram_accounts(user_id uuid primary key references auth.users);
   create table public.mock(account uuid primary key, snapshot jsonb not null);
   create function auth.uid() returns uuid language sql stable as $$
     select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   create function public.udtl_tiers21(op text,args jsonb default '{}') returns jsonb language sql as $$
     select snapshot from public.mock where account=auth.uid() and op='get' $$;`);
  async function account(snapshot,linked=true){
   const id=randomUUID();
   await owner.query('insert into auth.users values($1)',[id]);
   if(linked)await owner.query('insert into public.telegram_accounts values($1)',[id]);
   const set=async data=>owner.query('insert into public.mock values($1,$2) on conflict(account) do update set snapshot=excluded.snapshot',[id,data]);
   await set(snapshot);
   const c=await connect();
   await c.query('set role authenticated');
   await c.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
   async function rpc(op,target=null,token=null){
    return (await c.query('select public.udtl_social35($1,$2,$3) as data',[op,target,token])).rows[0].data
   }
   return {id,c,rpc,set}
  }
  const empty={entries20:[],identity:{nick:'Ира'}};
  const a=await account(empty);
  await owner.query(sql);await owner.query(sql);
  await owner.query(authorSql);await owner.query(authorSql);
  const b=await account(empty),third=await account(empty);
  await test({a,b,third,account,owner,empty})
 }finally{
  await Promise.all(clients.map(c=>c.end()));
  await root.query('drop database '+name);
  await root.end()
 }
}
async function check({a,b,third,account,owner,empty}){
 const outsider=await account(empty,false);
 await assert.rejects(outsider.rpc('sync'),/login_required/);
 await assert.rejects(a.c.query('select * from udtl_social.members'),/permission denied/);
 await owner.query('set role anon');
 await assert.rejects(owner.query("select public.udtl_social35('list')"),/permission denied/);
 await owner.query('reset role');
 const A=(await a.rpc('sync')).id,B=(await b.rpc('sync')).id;
 await third.rpc('sync');
 assert.match(A,/^[1-9][0-9]{8}$/);assert.notEqual(A,B);
 assert.equal((await a.rpc('view',A)).error,'self');
 assert.equal((await a.rpc('view','Ира')).error,'bad_id');
 const photo=randomUUID();
 await a.set({entries20:[{author:'self',image:photo},{author:'another',image:randomUUID()}],
   avatar:'/9j/mock',identity:{nick:'Имя'},archive:[{name:'Личное'}]});
 assert.equal((await a.rpc('sync')).id,A);
 assert.deepEqual(await b.rpc('view',A),{id:A,name:'Имя',status:'none',ticket:null});
 const visible={...empty,entries20:[{author:'opaque-a',image:photo}]};
 await b.set(visible);
 assert.deepEqual(await b.rpc('author',photo),{id:A,name:'Имя',status:'none',ticket:null});
 assert.equal((await a.rpc('author',photo)).error,'unknown');
 assert.equal((await third.rpc('author',photo)).error,'unknown');
 await b.set({...empty,entries20:[...visible.entries20,{author:'opaque-other',image:photo}]});
 assert.equal((await b.rpc('author',photo)).error,'unknown');
 await b.set(visible);
 await third.set({...empty,entries20:[{author:'self',image:photo}]});
 await third.rpc('sync');
 assert.equal((await b.rpc('author',photo)).error,'unknown');
 await third.set(empty);await third.rpc('sync');
 let x=await a.rpc('request',B);
 assert.equal(x.status,'outgoing');assert.equal((await b.rpc('request',A)).status,'incoming');
 assert.equal((await b.rpc('list')).items.length,1);
 assert.equal((await third.rpc('list')).items.length,0);
 for(const [client,op,id] of [[a,'accept',B],[a,'decline',B],[b,'cancel',A],[a,'remove',B],[third,'accept',A]])
   assert.equal((await client.rpc(op,id,x.ticket)).error,'changed');
 assert.equal((await b.rpc('decline',A,x.ticket)).status,'none');
 const y=await a.rpc('request',B);
 assert.equal((await b.rpc('accept',A,x.ticket)).error,'changed');
 assert.equal((await a.rpc('cancel',B,y.ticket)).status,'none');
 const both=await Promise.all([a.rpc('request',B),b.rpc('request',A)]);
 assert.equal(both[0].ticket,both[1].ticket);
 const sender=both[0].status==='incoming'?b:a,receiver=sender===a?b:a;
 assert.equal((await receiver.rpc('accept',sender===a?A:B,both[0].ticket)).status,'friend');
 assert.deepEqual((await b.rpc('view',A)),{id:A,name:'Имя',status:'friend',ticket:both[0].ticket,avatar:'/9j/mock',photos:[photo]});
 assert.deepEqual(await b.rpc('author',photo),await b.rpc('view',A));
 assert.deepEqual((await a.rpc('view',B)).photos,[]);
 assert.equal((await third.rpc('view',A)).photos,undefined);
 assert.equal((await a.rpc('list')).items[0].status,'friend');
 await b.rpc('remove',A,both[0].ticket);
 assert.equal((await a.rpc('list')).items.length,0);
 assert.equal((await b.rpc('view',A)).avatar,undefined);
 await owner.query('update udtl_social.members set lookups=200 where account=$1',[a.id]);
 assert.equal((await a.rpc('view',B)).error,'limit');
 console.log('PASS PostgreSQL: migration twice, Telegram access, permanent IDs, privacy, crossed and stale requests, accept, cancel, decline, remove and quota')
}
if(require.main===module)fixture(check).catch(e=>{console.error(e);process.exitCode=1});
module.exports={fixture};
