// Only called by the disposable experience-db harness, never a production RPC.
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
module.exports=async({db,as,one,call})=>{
 const cat='Энергетики',name='Adrenaline Rush',raw=name+' Оригинальный.',A='4600494223013',B='4600494694202';
 const actor=randomUUID();
 await db.exec('reset role; begin');
 try{
  await db.exec(`insert into auth.users values('${actor}');insert into public.telegram_accounts values('${actor}')`);
  const key=n=>one('select udtl_xp.drink_id($1,$2) x',[cat,n]);
  assert.equal(await key(name),'adrenalinerush');
  assert.equal(await key(raw),'adrenalinerushоригинальный');
  await as(actor);
  const vote=(name,code)=>call('save',{name,cat,code,grade:'A',image:'/9j/new',body:'Первое впечатление'});
  const mine=s=>s.entries20.filter(r=>r.author==='self'&&r.cat===cat);
  const del=({cat,name,image,grade,body,at})=>one('select public.udtl_delete_review($1::jsonb) x',[JSON.stringify({cat,name,image,grade,body,at})]);
  const start=await vote(raw,A),[first]=mine(start);
  assert(first.xpMeta.first&&!first.xpMeta.repeat);
  const edit=await call('save',{name:raw,cat,body:'Уточнение вкуса',grade:'B'});
  const [row]=mine(edit);
  assert.equal(mine(edit).length,1);assert.equal(row.name,raw);assert.equal(row.body,'Уточнение вкуса');
  assert.equal(row.image,first.image);assert.equal(row.xpMeta.first,first.xpMeta.first);
  assert.deepEqual(edit.xpHistory,start.xpHistory);
  const gone=await del(row);
  assert.equal(mine(gone).length,0);assert.equal(gone.xpHistory.length,1);assert.equal(gone.xpHistory[0].name,raw);
  // Document why a UI hold is necessary. Do not retain this negative control.
  await db.exec('savepoint alternate');
  const [split]=mine(await vote(name,B));
  assert(split.xpMeta.first&&!split.xpMeta.repeat);
  await db.exec('rollback to alternate');
  console.log('CONTROL existing SQL permits a different key with a different GTIN after deletion');
  const [same]=mine(await vote(name,A));
  assert(same.xpMeta.repeat&&!same.xpMeta.first);
  assert.deepEqual((await del(same)).xpHistory,gone.xpHistory);
  await db.exec('reset role');
  assert.equal(await one("select count(*)::int x from udtl_xp.receipts where account=$1 and credit is distinct from '{}'::jsonb",[actor]),1);
  const second=randomUUID();
  await db.exec(`insert into auth.users values('${second}');insert into public.telegram_accounts values('${second}')`);
  await as(second);
  const [canonical]=mine(await vote(name,A));
  const kept=await del(canonical);
  const rescan=await vote(name,B),[again]=mine(rescan);
  assert(again.xpMeta.repeat&&!again.xpMeta.first);assert.deepEqual(rescan.xpHistory,kept.xpHistory);
  console.log('PASS canonical retained receipt and distinct packaging grant no second credit');
  console.log('PASS raw edit without taste/code, one row, deletion, repeat GTIN, one earned receipt');
 }finally{await db.exec('rollback; reset role')}
};
