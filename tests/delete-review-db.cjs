// Runs in the disposable PostgreSQL instance populated by experience-db.cjs.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
module.exports=async({db,sql,as,one,call,sync,a,b,c})=>{
 const migration=sql('20261215180000_udtl_delete_review');
 const check=fs.readFileSync(path.join(__dirname,'../tools/review-readiness.sql'),'utf8');
 const status=async()=>(await db.query(check)).rows[0].udtl_review_status;
 await db.exec('reset role');
 const start=await status();
 assert.equal(start.delete_rpc,false);assert.equal(start.authenticated_execute,false);
 assert.equal(start.catalogue,true);assert.equal(start.history,false);
 assert.equal(start.candidates['public.mock'].columns.image,'uuid');
 assert(!JSON.stringify(start).includes('Улун'));
 const remove=args=>one('select public.udtl_delete_review($1::jsonb) x',[JSON.stringify(args)]);
 const mint=s=>s.entries20.filter(r=>r.name==='Мята');
 const mine=async()=>{
  const {image,cat,name,grade,body,at}=mint(await call('get')).find(r=>r.author==='self');
  return {image,cat,name,grade,body,at}
 };
 await as(a);await sync();const target=await mine();
 await db.exec('reset role');await db.exec(migration);
 const pending=await status();
 assert.equal(pending.delete_rpc,true);assert.equal(pending.bindings.ratings,false);
 await as(a);await assert.rejects(remove(target),/review_storage_unavailable/);
 assert.equal((await call('get')).canDeleteReview,false);
 await db.exec(`reset role;
  alter table public.mock add column rating_id bigint generated always as identity unique;
  create table public.test_comments(rid bigint references public.mock(rating_id),author uuid);
  create table public.test_reactions(rid bigint references public.mock(rating_id));
  insert into public.test_comments select rating_id,id from public.mock cross join auth.users where name='Мята';
  insert into public.test_reactions select rating_id from public.mock where name='Мята';
  create table public.block_delete(rid bigint references public.mock(rating_id));
  insert into public.block_delete select rating_id from public.mock where image='${target.image}';`);
 const bind="select udtl_removal.bind_storage('public.mock','account','image','rating_id','public.test_comments','rid','public.test_reactions','rid')";
 const columns=await db.query(fs.readFileSync(path.join(__dirname,'../tools/review-storage.sql'),'utf8'));
 assert(columns.rows.some(r=>r.table_name==='test_comments'&&r.validated&&r.foreign_key.includes('rating_id')));
 await db.exec('create table public.test_product(id bigint references public.mock(rating_id) on delete cascade)');
 await assert.rejects(db.exec(bind),/unexpected_review_cascade/);
 await db.exec('drop table public.test_product');
 await assert.rejects(db.exec(bind.replace("'rid'","'author'")),/missing_review_foreign_key/);
 await db.exec(bind);await db.exec(migration);
 await db.exec("set role anon");
 await assert.rejects(remove(target),/permission denied/);
 await as('');await assert.rejects(remove(target),/login_required/);
 await as(b);await assert.rejects(db.exec(bind),/permission denied/);
 await assert.rejects(remove({...target,author:'self',account:a}),/changed_review/);
 await as(a);
 for(const changed of [{at:'old'},{body:''},{grade:'C'},{name:'Улун'},{cat:'Сок'}]){
  await assert.rejects(remove({...target,...changed}),/changed_review/);
 }
 const counts=async()=>one(`select jsonb_build_array(
  (select count(*) from public.mock where name='Мята'),
  (select count(*) from public.test_comments),(select count(*) from public.test_reactions),
  (select count(*) from udtl_xp.ratings where drink=udtl_xp.drink_id('Чай','Мята')),
  (select count(*) from udtl_social.members where $1=any(photos))) x`,[target.image]);
 await assert.rejects(remove(target),/block_delete/);
 await db.exec('reset role');
 assert.deepEqual(await counts(),[3,9,3,3,1],'rollback must restore both child tables');
 await db.exec('delete from public.block_delete');
 await as(a);
 const others=(await call('get')).entries20.filter(r=>r.image!==target.image);
 const out=await remove(target);
 assert.equal(out.canDeleteReview,true);
 assert.equal(out.deleted,target.image);assert.equal(mint(out).length,2);
 assert.deepEqual(out.entries20,others);
 await assert.rejects(remove(target),/changed_review/);
 await db.exec('reset role');assert.deepEqual(await counts(),[2,6,2,2,0]);
 assert.equal(await one('select count(*)::int x from public.test_comments t join public.mock m on m.rating_id=t.rid where m.account=$1',[a]),0);
 await as(b);assert.equal(mint(await remove(await mine())).length,1);
 await as(c);assert.equal(mint(await remove(await mine())).length,0);
 await db.exec('reset role');assert.deepEqual(await counts(),[0,0,0,0,0]);
 await as(a);
 const fresh=mint(await call('save',{cat:target.cat,name:target.name,grade:'B',body:'',image:'/9j/new',
  code:'96385074',taste:{sweetness:2,acidity:2,intensity:1,finish:4}}))[0];
 assert.notEqual(fresh.image,target.image);
 await assert.rejects(remove(target),/changed_review/);
 assert.equal(mint(await remove(await mine())).length,0);
 // Roll out the new ledger over a database containing legacy rows.
 const rewards=sql('20261216000000_udtl_reward_history');
 await db.exec('reset role');await db.exec(rewards);await db.exec(rewards);
 await db.exec(sql('20261216150000_udtl_xp_bonuses'));
 const grantBonus="insert into udtl_xp.bonuses(account,award_id,points) values('"+a+"',gen_random_uuid(),100)";
 await db.exec(grantBonus);
 await db.exec('insert into udtl_xp.bonuses select * from udtl_xp.bonuses on conflict do nothing');
 await as(a);
 assert.equal((await call('get')).xpBonus,100);
 await assert.rejects(db.exec(grantBonus),/permission denied/);
 await as(b);
 assert.equal((await call('get')).xpBonus,0);
 await db.exec('reset role');
 const ready=await status();
 assert.equal(ready.authenticated_execute,true);assert.equal(ready.history,true);
 assert.equal(ready.reports_capability,true);
 assert.deepEqual(ready.bindings,{ratings:true,comments:true,reactions:true});
 await as(a);
 await assert.rejects(db.exec('select * from udtl_xp.receipts'),/permission denied/);
 await assert.rejects(db.exec("select udtl_xp.udtl_xp57('get')"),/permission denied/);
 const taste={sweetness:3,acidity:2,intensity:4,finish:1};
 const vote=(name,code,body='Отличный чай',cat='Чай')=>call('save',{cat,name,body,grade:'A',taste,image:'/9j/new',code});
 const self=(s,name)=>s.entries20.find(r=>r.author==='self'&&r.name===name);
 const del=r=>remove({image:r.image,cat:r.cat,name:r.name,grade:r.grade,body:r.body,at:r.at});
 const first=await vote('Персик','4006381333931');
 const initial=self(first,'Персик');
 assert(initial.xpMeta.first&&!initial.xpMeta.repeat);
 assert.deepEqual(first.xpHistory,[]);
 await assert.rejects(del({...initial,grade:'D'}),/changed_review/);
 assert.deepEqual((await call('get')).xpHistory,[]);
 const gone=await del(initial);
 assert.equal(gone.xpHistory.length,1);
 assert.equal(gone.xpHistory[0].reviewed,true);
 assert.deepEqual(gone.xpHistory[0].xpMeta,initial.xpMeta);
 assert(!JSON.stringify(gone.xpHistory).includes('Отличный чай'));
 assert(!JSON.stringify(gone.xpHistory).includes(initial.image));
 assert(!JSON.stringify(gone).includes('4006381333931'));
 await as(b);assert.deepEqual((await call('get')).xpHistory,[]);
 const other=self(await vote('Персик','04006381333931'),'Персик');
 assert(other.xpMeta.first&&!other.xpMeta.repeat,'another user earns the same barcode once');
 await as(a);
 const changedName=self(await vote('Новая этикетка','04006381333931','Новая категория','Соки'),'Новая этикетка');
 assert.equal(changedName.xpMeta.repeat,true);
 assert.deepEqual((await del(changedName)).xpHistory,gone.xpHistory);
 const again=self(await vote('Персик','4006381333931'),'Персик');
 assert.equal(again.xpMeta.repeat,true);
 assert.equal(again.xpMeta.first,null);
 assert.deepEqual((await del(again)).xpHistory,gone.xpHistory);
 const different=self(await vote('Вишня','96385074','По сравнению с «Персик» здесь свежее вкус и гораздо меньше сахара.'),'Вишня');
 assert(different.xpMeta.first&&!different.xpMeta.repeat);
 const edit=await call('save',{cat:'Чай',name:'Вишня',body:'',grade:'A',taste});
 assert.equal(edit.xpHistory.length,2);
 assert.equal(edit.xpHistory.find(f=>f.name==='Вишня').comparisonId,'персик');
 assert(!JSON.stringify(edit.xpHistory).includes('сахара'));
 // A rating made before this migration has a catalogue key but no stored scan yet.
 const legacy=self(await call('get'),'Улун');
 const old=(await del(legacy)).xpHistory.find(x=>x.name==='Улун');
 assert.deepEqual(old.xpMeta,legacy.xpMeta);
 assert.equal(self(await vote('Улун','4602441021116'),'Улун').xpMeta.repeat,true);
 assert.equal(self(await vote('Другое название','04602441021116'),'Другое название').xpMeta.repeat,true);
 assert.equal(self(edit,'Вишня').xpMeta.repeat,true,'clearing text must not reopen an XP reward');
 await as(b);
 assert.equal((await del(other)).xpHistory.length,1);
 assert.equal(self(await vote('Персик','4006381333931'),'Персик').xpMeta.repeat,true);
 await as(c);
 assert.deepEqual((await call('get')).xpHistory,[]);
 await assert.rejects(vote('Груша','4006381333930'),/scan_required/);
 await db.exec('reset role');
 assert.equal(await one("select count(*)::int x from udtl_xp.receipts where gtin='04006381333931'"),2);
 console.log('PASS per-account GTIN rewards, fresh reads, duplicate formats, aliases, independent users, edits and private retained credits')
 console.log('PASS transactional review deletion, access, stale versions, rollback, other votes, comments, reactions, XP, photo links and re-rating')
};
