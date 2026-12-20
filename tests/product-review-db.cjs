const assert=require('node:assert/strict');
module.exports=async({db,sql,as,one,service,a,b,c,hub})=>{
 await db.exec(sql('20261217020000_udtl_optional_taste'));
 const migration=sql('20261220010000_udtl_product_reviews');
 await db.exec(migration);await db.exec(migration);
 const rpc=(actor,action,args={})=>one('select public.udtl_product_review($1,$2,$3) x',[actor,action,args]);
 const data={ticket:crypto.randomUUID(),code:'04690363226269',sha:'1'.repeat(64),image:'/9j/test',cat:'Газированные напитки',
   name:'Кизил и мята',grade:'A',body:'Кислый, с мятой',actor:b,account:c};
 const mine=async user=>{
  await as(user);
  const x=await one("select public.udtl_xp57('get') x");
  return x.entries20.filter(r=>r.name.endsWith(data.name)&&r.author==='self')
 };
 await as(b);await assert.rejects(rpc(c,'approve',data),/permission denied/);
 await assert.rejects(db.exec('select * from udtl_xp.catalogue_additions'),/permission denied/);
 await service();
 assert.equal((await rpc(c,'approve',data)).error,'changed');
 const register=({ticket,code,sha})=>hub(a,'track',{kind:'product',ticket,code,sha});
 await register(data);
 assert.equal((await rpc(b,'approve',data)).error,'forbidden');
 assert.equal((await rpc(c,'approve',{...data,sha:'a'.repeat(64)})).error,'changed');
 assert.equal((await rpc(c,'approve',{...data,body:' '})).error,'invalid');
 assert.deepEqual((await rpc(c,'catalogue')).items,[]);
 const rejected={...data,ticket:crypto.randomUUID()};
 await register(rejected);
 assert.equal((await rpc(c,'reject',rejected)).status,'rejected');
 assert.equal((await rpc(c,'approve',rejected)).status,'rejected');
 const bad={...data,ticket:crypto.randomUUID(),code:'04690363226260'};
 await register(bad);
 await assert.rejects(rpc(c,'approve',bad),/scan_required/);
 assert.deepEqual((await rpc(c,'catalogue')).items,[]);
 assert.deepEqual(await mine(a),[]);
 await as(c);await service();
 const approved=await rpc(c,'approve',data);
 assert.equal(approved.status,'approved');
 assert.equal(await one("select current_setting('request.jwt.claim.sub') x"),c);
 assert.deepEqual(await rpc(c,'approve',{...data,name:'Подмена'}),approved);
 assert.deepEqual(await rpc(c,'reject',data),approved);
 assert.deepEqual((await rpc(a,'catalogue')).items,[{code:data.code,cat:data.cat,name:data.name}]);
 assert.equal((await rpc(a,'lookup',data)).sha,data.sha);
 const notices=(await hub(a,'feed')).items.filter(row=>row.ticket===data.ticket);
 assert.equal(notices.length,1);assert.equal(notices[0].review,true);
 assert.equal((await hub(b,'feed')).items.some(row=>row.ticket===data.ticket),false);
 const [row]=await mine(a);
 assert.equal(row.grade,'A');assert.equal(row.body,data.body);assert.equal(row.cat,'Лимонады');
 assert(row.xpMeta.first&&row.xpMeta.added&&!row.xpMeta.own);
 assert.deepEqual(await mine(c),[]);assert.deepEqual(await mine(b),[]);
 await service();
 const other={...data,ticket:crypto.randomUUID(),code:'04600494223013',body:'Не заменить'};
 await register(other);
 assert.equal((await rpc(c,'approve',other)).error,'already_rated');
 assert.equal((await mine(a))[0].body,data.body);
 await db.exec('reset role');
 assert.equal(await one("select count(*)::int x from udtl_xp.receipts where account=$1 and gtin=$2",[a,data.code]),1);
 console.log('PASS single moderated save as author, XP, code, notification, rejection, rollback, replay, ownership and conflicts')
}
