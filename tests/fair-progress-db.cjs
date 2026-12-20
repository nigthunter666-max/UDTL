const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
module.exports=async({db,sql,as,one,service})=>{
 const migration=sql('20261220161500_udtl_fair_progress');
 const owner=randomUUID(),other=randomUUID(),cat='Энергетики',at=Date.parse('2026-12-17T10:00:00Z');
 await db.exec(`create schema if not exists storage;
 create table if not exists storage.objects (bucket_id text,name text,created_at timestamptz,updated_at timestamptz,metadata jsonb);
 insert into auth.users values('${owner}'),('${other}');
 insert into udtl_xp.founder100(account,serial) values('${owner}',90001)`);
 const insert=(statement,...params)=>db.query(statement,params);
 for(const [i,scenario] of ['valid','ambiguous','changed','wrong','rejected','pending','same'].entries()){
  const ticket=randomUUID(),name='Банка '+i,code='0469123456789'+i,sha=(scenario==='same'?'0':String(i)).repeat(64);
  const moment=t=>new Date(at+i*10000+t*1000).toISOString();
  const payload=JSON.stringify({udtl:code,name,cat,sha});
  const meta={eTag:'"'+createHash('md5').update(scenario==='wrong'?'modified':payload).digest('hex')+'"',size:Buffer.byteLength(payload)};
  await insert('insert into public.mock(account,cat,name,grade,body,photo) values($1,$2,$3,\'A\',\'\',\'x\')',owner,cat,name);
  await insert("insert into udtl_xp.tickets94(ticket,account,kind,data,resolved) values($1,$2,'product',$3,$4)",ticket,owner,{code},scenario!=='pending');
  await insert("insert into udtl_xp.activity(kind,data,happened,unique_key) values('product',$1,$2,$3)",
   {ticket,code,name,outcome:scenario==='rejected'?'rejected':'approved'},moment(4),'product:'+ticket);
  const object=(key,t,bucket='udtl-catalogue-v1',updated=t)=>insert('insert into storage.objects values($1,$2,$3,$4,$5)',bucket,key+'.json',moment(t),moment(updated),meta);
  await object('decisions/'+ticket,0);
  await object('photos/'+sha,1);
  if(scenario==='ambiguous')await object('photos/'+'a'.repeat(64),2);
  await object('codes/'+code,3,'udtl-drink-codes-v1',scenario==='changed'?4:3)
 }
 await db.exec(migration);await db.exec(migration);
 const photos=()=>one('select count(*)::int x from udtl_xp.catalogue_photos where account=$1',[owner]);
 assert.equal(await photos(),1);
 assert.equal(await one('select sum(points)::int x from udtl_xp.bonuses where account=$1',[owner]),50);
 assert.deepEqual(await one('select jsonb_agg(medal order by medal) x from udtl_xp.medals110 where account=$1',[owner]),['founder','photo1']);
 const put=(n,links)=>one('select public.udtl_catalogue_rules1105($1,$2) x',[n,links]);
 await as(other);await assert.rejects(put(3,{}),/permission denied/);
 await assert.rejects(db.exec('select * from udtl_xp.catalogue_rules1105'),/permission denied/);
 await service();
 const links={'Энергетики:старое':{cat,name:'Новое'}};
 await put(2,links);await put(1,{});await put(2,{});
 await db.exec('reset role');
 assert.deepEqual(await one('select links x from udtl_xp.catalogue_rules1105'),links);
 const key=label=>one("select key x from udtl_xp.card1105('Энергетики',$1,$2)",[label,links]);
 assert.equal(await key('Старое 0,5 л'),'новое');
 assert.equal(await key('Бёрн (500 мл)'),'burn');
 assert.equal(await key('Бёрн 2 x 500 мл'),'берн2x500мл');
 assert.equal(await one("select key x from udtl_xp.card1105('Саке','[UDTL1:S] Лето','{}')"),'лето');
 const total=()=>one("select jsonb_build_array(sum(points),sum(drinks),max(run)) x from udtl_xp.score96($1,'2026-12-24')",[other]);
 const add=async(name,first,origin,own=false)=>{
  const id=randomUUID();
  await insert("insert into public.mock(account,cat,name,grade,body,photo,image) values($1,$2,$3,'A','отзыв','photo',$4)",other,cat,name,id);
  await insert('insert into udtl_xp.ratings(account,category,drink,photo_id,first_ms,own_photo,added,shared,original_at) values($1,$2,udtl_xp.drink_id($2,$3),$4,$5,$6,false,false,$7)',other,cat,name,id,first,own,origin)
 };
 await add('Старое',null,String(at-86400000));
 await add('Новое 500 мл',null,new Date(at-86400000).toISOString());
 await add('До сброса',null,'2026-12-14T20:00:00Z');
 assert.deepEqual(await total(),[70,0,0]);
 for(let i=0;i<3;i++)await add('Новый '+i,at+i*86400000,null,i===2);
 assert.deepEqual(await total(),[70+30+30+(30+60)*1.5+10,3,3]);
 // A deleted review with a retained credit cannot pay again, even if a
 // different package of the same drink is currently visible.
 await insert('insert into udtl_xp.receipts(account,category,drink,credit) values($1,$2,$3,$4)',
  other,cat,'старое',{name:'Старое',cat,reviewed:true,at:at-86400000});
 assert.deepEqual(await total(),[275,3,3]);
 await insert('insert into udtl_xp.receipts(account,category,drink,credit) values($1,$2,$3,$4)',
  other,cat,'архив',{name:'Архив',cat,reviewed:true,at:at-86400000});
 assert.deepEqual(await total(),[305,3,3]);
 await db.exec(migration);
 assert.deepEqual(await total(),[305,3,3]);
 assert.equal(await photos(),1);
 // Preserve sub-millisecond historical timestamps, never round into a new day.
 const ticks=sql('20261220163000_udtl_legacy_ticks');
 await db.exec(ticks);await db.exec(ticks);
 for(const raw of [String(at)+'.998',String(at/1000)+'.000123',new Date(at).toISOString()])
  assert.equal(Number(await one('select udtl_xp.origin1105($1) x',[raw])),at);
 for(const raw of ['12.34.5','2026-02-31T12:00Z','1e20','--'])
  assert.equal(await one('select udtl_xp.origin1105($1) x',[raw]),null);
 await add('Дробное время',null,String(at-86400000)+'.125');
 await insert('insert into udtl_xp.receipts(account,category,drink,credit) values($1,$2,$3,$4)',
  other,cat,'дробныйархив',{name:'Дробный архив',cat,reviewed:true,at:at-86400000+.625});
 assert.deepEqual(await total(),[365,3,3]);
 await insert("insert into udtl_xp.collectors110(account) values ($1) on conflict do nothing",other);
 await insert("insert into udtl_xp.medals110(account,medal) values ($1,'fire7')",other);
 assert.equal(await one('select udtl_xp.best_run1105($1,3) x',[other]),7);
 assert.equal(await one('select udtl_xp.best_run1105($1,8) x',[other]),8);
 assert.equal(await one('select udtl_xp.best_run1105($1,1) x',[owner]),1);
 assert.deepEqual(await total(),[365,3,3]);
 await as(other);
 assert.equal((await one('select public.udtl_records98() x')).bestRun,7);
 await assert.rejects(db.exec('select udtl_xp.best_run1105(null,7)'),/permission denied/);
 await db.exec('reset role');
 console.log('PASS fair progress, verified legacy photos, duplicate packages, ranking, protected redirects and founder receipts')
}
