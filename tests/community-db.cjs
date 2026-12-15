// Disposable PostgreSQL. No credentials or external data.
const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const migration=name=>fs.readFileSync(path.join(__dirname,'../supabase/migrations',name+'.sql'),'utf8');
async function run(db){
 const a=randomUUID(),b=randomUUID(),c=randomUUID(),photo=randomUUID();
 await db.exec(`
 create role anon;create role authenticated;
 create schema auth;create table auth.users(id uuid primary key);
 create table public.telegram_accounts(user_id uuid primary key references auth.users);
 insert into auth.users values('${a}'),('${b}'),('${c}');
 insert into public.telegram_accounts select id from auth.users;
 create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table public.mock(account uuid primary key, snapshot jsonb);
 create function public.udtl_tiers21(op text,args jsonb default '{}') returns jsonb
 language sql as $$select snapshot from public.mock where account=auth.uid()$$;`);
 const seed=(id,rows)=>db.query('insert into public.mock values($1,$2) on conflict(account) do update set snapshot=excluded.snapshot',
  [id,JSON.stringify({entries20:rows,identity:{nick:'Тёзка'},mod:id===c})]);
 await seed(a,[{author:'self',image:photo}]);await seed(b,[{author:'other',image:photo}]);await seed(c,[]);
 await db.exec(migration('20261214000000_udtl_friends'));
 const sql=migration('20261215010000_udtl_community');
 await db.exec(sql);await db.exec(sql);
 const one=async(s,p=[])=> (await db.query('select '+s+' as x',p)).rows[0].x;
 const as=async id=>{await db.exec('reset role;set role authenticated');await one("set_config('request.jwt.claim.sub',$1,false)",[id])};
 const call=(op,args={})=>one('public.udtl_community58($1,$2::jsonb)',[op,JSON.stringify(args)]);
 const social=(op,code=null,ticket=null)=>one('public.udtl_social35($1,$2,$3)',[op,code,ticket]);
 await db.exec('set role anon');await assert.rejects(call('feed'),/permission denied/);
 await as(randomUUID());await assert.rejects(call('feed'),/login_required/);
 await as(a);await assert.rejects(db.exec('select * from udtl_social.saved_items'),/permission denied/);
 const A=await social('sync');assert.equal((await call('author',{photo})).error,'unknown');
 await as(c);await social('sync');assert.equal((await call('author',{photo})).error,'unknown');
 await as(b);const B=await social('sync');
 const contact=await call('author',{photo});
 assert.equal(contact.id,A.id);assert.equal(contact.photos,undefined);
 const req=await social('request',contact.id);
 assert.deepEqual((await call('feed')).friends,[]);
 await as(a);await social('accept',B.id,req.ticket);
 await as(b);assert.deepEqual((await call('feed')).friends,[{id:A.id,name:'Тёзка',photos:[photo]}]);
 await social('remove',A.id,req.ticket);assert.deepEqual((await call('feed')).friends,[]);
 await db.exec('reset role');await seed(b,[{author:'other',image:photo},{author:'another',image:photo}]);
 await as(b);assert.equal((await call('author',{photo})).error,'unknown');
 console.log('PASS confirmed contacts only, unique author, identical names, revoked friendship');
 const item={list:'favorites',id:'Чай:улун',saved:true,rev:0};
 const sync=(changes=[],stage=1)=>call('sync',{account:b,changes,views:[{level:3,stage}]});
 const {items:[first]}=await sync([item],3);
 assert.ok(first.rev>0);
 const removal={...first,saved:false};
 const deleted=await sync([removal]);assert.equal(deleted.items[0].saved,false);assert.equal(deleted.views[3],3);
 assert.equal((await sync([item])).items[0].saved,false);
 const added=await sync([{...item,rev:deleted.items[0].rev},{...item,list:'wishlist'}]);
 assert.equal(added.items.length,2);
 assert.deepEqual((await sync([removal])).items,added.items);
 await as(a);await assert.rejects(sync([item]),/wrong_account/);
 assert.deepEqual(await call('sync',{account:a}),{items:[],views:{},categories:[]});
 console.log('PASS account isolation, two lists, stale retries, deletion on another device and monotonic views');
 const proposal={name:'Комбуча',section:0};
 assert.equal((await call('suggest',{...proposal,name:'СоДжу'})).error,'duplicate');
 assert.equal((await call('suggest',{...proposal,name:'<b>test'})).error,'invalid');
 const pending=await call('suggest',proposal);const {id}=pending.requests[0];
 assert.equal(pending.requests[0].status,'pending');
 await as(b);assert.deepEqual((await call('mine')).requests,[]);
 assert.equal((await call('suggest',{...proposal,name:'ком-бу ча'})).error,'duplicate');
 assert.equal((await call('approve',{id,mod:true})).error,'forbidden');
 assert.equal((await call('queue')).error,'forbidden');
 assert.deepEqual((await call('categories')).categories,[]);
 await as(c);assert.equal((await call('queue')).requests[0].id,id);
 assert.deepEqual((await call('approve',{id})).categories,[proposal]);
 assert.equal((await call('reject',{id})).error,'changed');
 await as(a);assert.deepEqual((await call('sync',{account:a})).categories,[proposal]);
 assert.equal((await call('mine')).requests[0].status,'approved');
 const next=await call('suggest',{...proposal,name:'Тоники'});
 const other=next.requests.find(x=>x.status==='pending');
 await as(c);assert.deepEqual((await call('reject',{id:other.id})).requests,[]);
 await as(a);assert.equal((await call('mine')).requests.find(x=>x.id===other.id).status,'rejected');
 console.log('PASS private proposals, normalization, moderator-only approval, rejection, shared categories')
}
const db=new PGlite();
run(db).catch(e=>{console.error(e.message,e.where,e.stack?.slice(0,600));process.exitCode=1}).finally(()=>db.close());
