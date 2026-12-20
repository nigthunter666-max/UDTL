const assert=require('node:assert/strict');
module.exports=async({db,sql,as,one,service,a,b,c,hub})=>{
 await db.exec(sql('20261217020000_udtl_optional_taste'));
 const migration=sql('20261220010000_udtl_product_reviews');
 await db.exec(migration);await db.exec(migration);
 const proposal=sql('20261220071710_udtl_proposal_inbox');
 await db.exec(proposal);await db.exec(proposal);
 const inbox=(actor,action,args={})=>one('select public.udtl_proposal_inbox($1,$2,$3) x',[actor,action,args]);
 const rpc=(actor,action,args={})=>one('select public.udtl_product_review($1,$2,$3) x',[actor,action,args]);
 const data={ticket:crypto.randomUUID(),code:'04690363226269',sha:'1'.repeat(64),image:'/9j/test',cat:'Газированные напитки',
   name:'Кизил и мята',grade:'A',body:'Кислый, с мятой',actor:b,account:c};
 const mine=async user=>{
  await as(user);
  const x=await one("select public.udtl_xp57('get') x");
  return x.entries20.filter(r=>r.name.endsWith(data.name)&&r.author==='self')
 };
 await as(b);await assert.rejects(rpc(c,'approve',data),/permission denied/);
 await assert.rejects(inbox(a,'mine'),/permission denied/);
 await assert.rejects(db.exec('select * from udtl_xp.catalogue_additions'),/permission denied/);
 await service();
 assert.equal((await rpc(c,'approve',data)).error,'changed');
 const register=({ticket,code,sha})=>hub(a,'track',{kind:'product',ticket,code,sha});
 await register(data);
 const ticket=data.ticket;
 assert.equal((await inbox(a,'mine')).items[0].ticket,ticket);
 assert.deepEqual((await inbox(b,'mine')).items,[]);
 assert.equal((await inbox(null,'bot',{ticket,chat:'88'})).error,'forbidden');
 assert.equal((await inbox(null,'bot',{ticket,chat:'777'})).owner,c);
 assert.equal((await inbox(null,'rename',{ticket,chat:'777',name:'Тест',cat:'Вода'})).revision,1);
 assert.equal((await inbox(null,'rename',{ticket,chat:'777',name:'Повтор',cat:'Вода',revision:0})).error,'stale');
 assert.equal((await inbox(c,'labels',{tickets:[ticket]})).items[ticket].name,'Тест');
 assert.equal((await inbox(a,'labels',{tickets:[ticket]})).error,'forbidden');
 assert.equal((await inbox(c,'decide',{...data,revision:0,decision:'approve'})).error,'stale');
 assert.equal((await rpc(b,'approve',data)).error,'forbidden');
 assert.equal((await rpc(c,'approve',{...data,sha:'a'.repeat(64)})).error,'changed');
 assert.equal((await rpc(c,'approve',{...data,body:' '})).error,'invalid');
 assert.deepEqual((await rpc(c,'catalogue')).items,[]);
 const rejected={...data,ticket:crypto.randomUUID()};
 await register(rejected);
 const draft={image:data.image,grade:data.grade,body:data.body,code:data.code};
 assert.equal((await inbox(c,'decide',{...rejected,decision:'reject',reason:'text',draft})).status,'rejected');
 assert.deepEqual(await inbox(a,'edit',{ticket:rejected.ticket}),draft);
 const sensitive={...data,ticket:crypto.randomUUID(),code:'04600494223013'};
 await register(sensitive);
 await inbox(c,'decide',{...sensitive,decision:'reject',reason:'privacy',draft:{...draft,code:sensitive.code}});
 const corrected=await inbox(a,'edit',{ticket:sensitive.ticket});
 assert.equal(corrected.image,undefined);
 assert.equal(corrected.body,draft.body);
 assert.equal((await inbox(b,'edit',{ticket:rejected.ticket})).error,'changed');
 assert.equal((await hub(a,'feed')).items.find(x=>x.ticket===rejected.ticket).reason,'text');
 assert.equal((await rpc(c,'approve',rejected)).status,'rejected');
 const bad={...data,ticket:crypto.randomUUID(),code:'04690363226260'};
 await register(bad);
 await assert.rejects(rpc(c,'approve',bad),/scan_required/);
 assert.deepEqual((await rpc(c,'catalogue')).items,[]);
 assert.deepEqual(await mine(a),[]);
 await as(c);await service();
 const approved=await inbox(c,'decide',{...data,revision:1,decision:'approve'});
 assert.equal((await inbox(a,'edit',{ticket:rejected.ticket})).error,'changed');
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
 const off={code:'04680232932629',image:'/9j/AAAA'};
 assert.equal((await inbox(c,'off',{...off,digest:'4'.repeat(64)})).error,'filled');
 off.code='04690363226269';
 off.digest=require('node:crypto').createHash('sha256').update(Buffer.from(off.image,'base64')).digest('hex');
 assert.equal((await inbox(b,'off',off)).error,'forbidden');
 assert.equal((await inbox(c,'off',off)).status,'published');
 assert.deepEqual((await inbox(a,'available',{codes:[off.code]})).codes,[]);
 await as(b);assert.equal((await one('select public.udtl_read_cover($1) x',[off.code])).source,'off');
 await service();
 const other={...data,ticket:crypto.randomUUID(),code:'04600494223013',body:'Не заменить'};
 await register(other);
 assert.equal((await rpc(c,'approve',other)).error,'already_rated');
 assert.equal((await mine(a))[0].body,data.body);
 await db.exec('reset role');
 assert.equal(await one("select count(*)::int x from udtl_xp.receipts where account=$1 and gtin=$2",[a,data.code]),1);
 // The first package was approved on the previous schema. Its approval date,
 // award and reviewer must be preserved through upgrades and retries.
 const credit=sql('20261220151500_udtl_product_photo_credit');
 const points=()=>one(`select jsonb_agg(jsonb_build_array(p.account,p.code,b.points,b.awarded_at=p.created_at)
  order by p.code) x from udtl_xp.catalogue_photos p join udtl_xp.bonuses b using(account,award_id)
  where product_digest is not null`);
 await db.exec(credit);await db.exec(credit);
 const restored=[[a,data.code,50,true]];
 assert.deepEqual(await points(),restored);
 assert.equal(await one(`select p.created_at=a.happened x from udtl_xp.catalogue_photos p
  join udtl_xp.activity a on a.unique_key=$1 where p.code=$2`,['product:'+ticket,data.code]),true);
 await as(a);await assert.rejects(points(),/permission denied/);
 await service();
 assert.deepEqual(await rpc(c,'approve',data),approved);
 assert.equal((await inbox(c,'off',off)).error,'filled');
 const submitter=crypto.randomUUID();
 await db.exec(`reset role; insert into auth.users values('${submitter}');
  insert into public.telegram_accounts(user_id) values('${submitter}')`);
 await service();
 const image='/9j/'+'T'.repeat(160);
 const sha=require('node:crypto').createHash('sha256').update(Buffer.from(image,'base64')).digest('hex');
 async function send(code,name,hash=sha){
  const next={...data,ticket:crypto.randomUUID(),code,name,sha:hash,image};
  await hub(submitter,'track',{kind:'product',ticket:next.ticket,code,sha:hash});
  return next
 }
 const next=await send('04600494223013','Вишня');
 assert.equal((await rpc(b,'approve',next)).error,'forbidden');
 assert.equal((await rpc(c,'approve',{...next,body:' '})).error,'invalid');
 await db.exec('reset role');assert.deepEqual(await points(),restored);
 await service();
 const publish=()=>inbox(c,'decide',{...next,revision:0,decision:'approve'});
 assert.equal((await publish()).status,'approved');
 assert.equal((await publish()).status,'approved');
 const duplicate=await send('04006381333931','Другой вкус');
 assert.equal((await rpc(c,'approve',duplicate)).status,'approved');
 const broken=await send(bad.code,'Неудачное сохранение','b'.repeat(64));
 await assert.rejects(rpc(c,'approve',broken),/scan_required/);
 const list=await one("select public.udtl_published_covers($1,'') x",[c]);
 assert(list.items.every(row=>row.image&&row.code!==next.code));
 assert.equal((await one("select public.udtl_replace_cover($1,$2,$3,null) x",[c,next.code,image])).error,'changed');
 assert.equal((await one("select public.udtl_submit_cover($1,'09998887776661',$2) x",[b,image])).error,'duplicate');
 await db.exec('reset role');await db.exec(credit);
 assert.deepEqual(await points(),[[submitter,next.code,50,true],...restored]);
 await as(submitter);
 const state=await one("select public.udtl_xp57('get') x");
 assert.equal(state.photoCount,1);assert.equal(state.xpBonus,75);
 assert.equal(state.medalXP,25);assert(state.photoDates[1]);
 assert.deepEqual(state.otherGrants,[]);
 // Mixed sources must unlock exactly one five-photo award and leave personal
 // grants out of the streak multiplier, including the public level inputs.
 await db.exec('reset role');
 for(let i=1;i<=4;i++)assert.equal(await one('select udtl_xp.publish_cover($1,$2,$3) x',
  [submitter,'0811100000000'+i,'/9j/'+String(i).repeat(160)]),true);
 await as(submitter);
 const five=await one(`select public.udtl_photo_medals('pin','{"goal":5}') x`);
 assert.equal(five.photoCount,5);assert.equal(five.photoPin,5);assert.equal(five.medalXP,75);
 assert.equal(five.xpBonus,325);assert(five.photoDates[5]);
 await service();
 const [{snapshot}]=await one("select public.udtl_level_inputs186($1,array['self']) x",[submitter]);
 assert.equal(snapshot.photoCount,5);assert.equal(snapshot.xpBonus,325);
 assert.equal(snapshot.photoGrants.reduce((sum,r)=>sum+r.points,0),325);
 await db.exec('reset role');
 await require('./fair-progress-db.cjs')({db,sql,as,one,service});
 console.log('PASS product photo credit, dated backfill, rejected and failed saves, duplicate photo, retry and role isolation')
 console.log('PASS single moderated save as author, XP, code, notification, rejection, rollback, replay, ownership and conflicts')
}
