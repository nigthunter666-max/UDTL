// Runs in the disposable PostgreSQL instance populated by experience-db.cjs.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
module.exports=async({db,sql,as,one,call,sync,a,b,c})=>{
 const migration=sql('20261215180000_udtl_delete_review');
 const remove=args=>one('select public.udtl_delete_review($1::jsonb) x',[JSON.stringify(args)]);
 const mint=s=>s.entries20.filter(r=>r.name==='Мята');
 const mine=async()=>{
  const {image,cat,name,grade,body,at}=mint(await call('get')).find(r=>r.author==='self');
  return {image,cat,name,grade,body,at}
 };
 await as(a);await sync();const target=await mine();
 await db.exec('reset role');await db.exec(migration);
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
 console.log('PASS transactional review deletion, access, stale versions, rollback, other votes, comments, reactions, XP, photo links and re-rating')
};
