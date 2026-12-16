import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {gtin,resolveCode} from '../supabase/functions/drink-barcode/registry.mjs';
import {trackMisses,publicCode} from '../supabase/functions/drink-barcode/misses.mjs';
import {catalogueRevision} from '../supabase/functions/drink-barcode/seed.mjs';
const {PGlite}=createRequire(import.meta.url)('@electric-sql/pglite');
const db=new PGlite();
const sql=readFileSync('supabase/migrations/20261216090000_udtl_barcode_misses.sql','utf8');
const call=async(op,args={})=>(await db.query('select public.udtl_barcode_misses($1::text,$2::jsonb) as result',[op,JSON.stringify(args)])).rows[0].result;
const missing='4690363226269',added='4607017055434',revision='a'.repeat(64);
const checkDigit=base=>Array.from({length:10},(_,i)=>base+i).find(gtin);
for(const base of ['200000000001','021111111111','041111111111','981111111111','991111111111','1460000000000']){
 const number=checkDigit(base);
 assert(number);
 assert.equal(publicCode(number),null)
}
assert.equal(publicCode('96385074'),'00000096385074');
assert.equal(publicCode('4690363226268'),null);
assert.match(catalogueRevision,/^[a-f0-9]{64}$/);
try{
 await db.exec('create role anon;create role authenticated;create role service_role;');
 await db.exec(sql);
 await db.exec(sql);
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role);
  await assert.rejects(call('list',{page:0}),/permission denied/);
  await assert.rejects(call('report',{code:gtin(missing),reason:'not_found',revision}),/permission denied/);
  await assert.rejects(db.exec('select * from udtl_catalogue.misses'),/permission denied/);
  await db.exec('reset role')
 }
 await db.exec('set role service_role');
 const prior=trackMisses(call,{revision});
 await db.exec('begin');
 await prior.report(added,'not_found');
 await prior.report(missing,'category');
 await prior.report('0'+missing,'category');
 await prior.report(checkDigit('200000000001'),'not_found');
 await prior.report(missing,'timeout');
 await db.exec('commit');
 let rows=await call('list',{page:0});
 assert.deepEqual(rows.map(r=>[r.code,r.hits]),[[gtin(added),1],[gtin(missing),1]]);
 assert.deepEqual(Object.keys(rows[0]).sort(),['code','day','hits','reason']);
 await db.exec("reset role;update udtl_catalogue.misses set last_hit=last_hit-interval '2 minutes';set role service_role;");
 await prior.report(missing,'not_found');
 assert.equal((await prior.page()).items[0].hits,2);
 assert.deepEqual(await call('next',{revision}),[]);
 const current=trackMisses(call);
 await Promise.all([current.recheck(),current.recheck()]);
 assert.deepEqual((await current.page()).items.map(r=>r.code),[gtin(missing)]);
 assert.deepEqual(await call('next',{revision:catalogueRevision}),[]);
 await current.resolved(missing);
 assert.deepEqual(await current.page(),{items:[],more:false});
 console.log('PASS private aggregate, minute deduplication, snapshot change, matched and unresolved codes');

 const store={read:async()=>null,files:{read:async()=>null}};
 const context={misses:current,isModerator:async()=>false};
 const ask=(op,code=missing)=>resolveCode({op,code},store,context);
 assert.equal((await ask('status',added)).status,'available');
 assert.equal((await ask('misses')).error,'forbidden');
 assert.equal((await ask('lookup')).drink,null);
 assert.equal((await ask('link')).error,'scan_required');
 assert.equal((await ask('product','123')).error,'invalid_code');
 const fetch=globalThis.fetch;
 try{
  for(const response of [()=>Promise.reject(Error('offline')),()=>new Response('',{status:503}),
    ()=>new Response('x'.repeat(250001)),()=>Response.json({status:1,product:{code:added}}),()=>Response.json({})]){
   globalThis.fetch=response;
   await assert.rejects(ask('product'))
  }
  assert.deepEqual(await current.page(),{items:[],more:false});
  globalThis.fetch=async()=>Response.json({status:0});
  assert.equal((await ask('product')).error,'not_found');
  assert.equal((await current.page()).items[0].code,gtin(missing));
  context.misses=trackMisses(async()=>{throw Error('migration pending')});
  assert.equal((await ask('product')).error,'not_found')
 }finally{globalThis.fetch=fetch}
 console.log('PASS only verified product misses are collected, stale requests see the new catalogue, optional storage');

 const codes=Array.from({length:40},(_,i)=>checkDigit('952'+String(i).padStart(9,'0')));
 for(const code of codes)await prior.report(code,'not_found');
 const first=await prior.page(),second=await prior.page(1),last=await prior.page(2);
 assert.equal(first.more,true);
 assert.equal(last.more,false);
 assert.equal(new Set([...first.items,...second.items,...last.items].map(r=>r.code)).size,41);
 const nextRevision='b'.repeat(64);
 const failed=trackMisses(call,{revision:nextRevision,find:async()=>{throw Error('unavailable')}});
 await assert.rejects(failed.recheck(),/unavailable/);
 let lookups=0;
 const newer=trackMisses(call,{revision:nextRevision,find:async code=>{lookups++;return code!==gtin(missing)}});
 await Promise.all([newer.recheck(),newer.recheck()]);
 assert.equal(lookups,41);
 assert.deepEqual((await newer.page()).items.map(r=>r.code),[gtin(missing)]);
 assert.deepEqual(await call('next',{revision:nextRevision}),[]);
 console.log('PASS stable paging, failed batch retry and concurrent multi-batch recheck')
}finally{await db.close()}
