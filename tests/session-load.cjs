// Concurrency and isolation in disposable test accounts. No production endpoints.
const {randomUUID}=require('node:crypto');
const assert=require('node:assert/strict');
const {createStage}=require('../tools/staging.cjs');
async function run(){
 const server=await createStage();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/_stage/rpc';
 const requests=[],sessions=Array.from({length:12},()=>randomUUID());
 const read=(id,op='get',args={},extra={})=>fetch(url,{
  method:'POST',headers:{'content-type':'application/json','x-udtl-test':id,'x-udtl-test-role':'participant',...extra},
  body:JSON.stringify({name:'udtl_xp57',args:{op,args}}),signal:AbortSignal.timeout(10000)
 });
 try{
  assert.equal((await read('invalid')).status,403);
  assert.equal((await read(sessions[0],'get',{}, {'sec-fetch-site':'cross-site'})).status,403);
  const started=performance.now();
  await Promise.all(sessions.map(async(id,i)=>{
   const name='Тест '+String(i+1).padStart(2,'0');
   for(let j=0;j<20;j++){
    const t=performance.now();
    const res=j===0?await read(id,'profile',{name,image:null}):await read(id);
    assert.equal(res.status,200);
    const {data,error}=await res.json();
    assert(!error&&Array.isArray(data?.entries20)&&Array.isArray(data?.xpHistory));
    assert.equal(data.identity.nick,name);
    requests.push(performance.now()-t)
   }
  }));
  const ms=Math.round(performance.now()-started);
  requests.sort((a,b)=>a-b);
  const pct=p=>Math.round(requests[Math.ceil(requests.length*p/100)-1]*10)/10;
  console.log(JSON.stringify({sessions:sessions.length,requests:requests.length,ms,p50:pct(50),p95:pct(95),p99:pct(99)}))
 }finally{server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
