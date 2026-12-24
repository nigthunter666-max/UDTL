// Unregistered server-only connector for publisher74. Never import pg or accept a DSN from a request.
import {gtin} from '../drink-barcode/product.mjs';
const keys='body bodyVersion expected grade pack request revision version';
const limits=['direct','membership','family','moderation','receipt','storage'];
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x);
const counter=x=>Number.isSafeInteger(x)&&x>0;
function require74(ok){if(!ok)throw Error('unconfirmed')}
export async function fingerprint74(actor,x){
  require74(uuid(actor)&&x&&Object.keys(x).sort().join(' ')===keys&&
    typeof x.request==='string'&&/^[0-9a-f]{32}$/.test(x.request)&&
    typeof x.pack==='string'&&gtin(x.pack)===x.pack&&
    [x.version,x.revision].every(n=>counter(n)&&n<=2147483647)&&
    (x.expected===null?x.bodyVersion===0:uuid(x.expected)&&counter(x.bodyVersion))&&
    typeof x.grade==='string'&&/^[SABCDF]$/.test(x.grade)&&
    typeof x.body==='string'&&x.body.isWellFormed()&&!x.body.includes('\0')&&
    x.body.trim()!==''&&x.body.length<=1200);
  // Preserve exact Unicode, including line breaks. No implicit normalization of earlier operations.
  const bytes=new TextEncoder().encode(JSON.stringify([1,actor,x.request,x.pack,x.version,
    x.revision,x.expected,x.bodyVersion,x.grade,x.body,null]));
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')
}
// checkout returns a fresh dedicated backend lease. resolve is an independent trusted session exchange.
export function bridge74(config){return connector(config,false)}
// Optional, isolated JSON cancel handler. No registration, no client-selected mode.
export function sealV1Handler(publisher74,config){
  if(config?.enabled!==true||config?.legacySealV1!==true)return undefined;
  return sealBoundary(publisher74(connector(config,true)))
}
// Same factory for a private PG lease and the isolated GoTrue adapter.
export function sealBoundary(handle){
  return async req=>{
    if(req.headers.get('origin')!=='https://nigthunter666-max.github.io')
      return new Response(null,{status:403,headers:{Vary:'Origin','Cache-Control':'no-store'}});
    const preflight=await handle(new Request(req.url,{method:'OPTIONS',headers:req.headers}));
    if(preflight.status!==204||preflight.headers.get('access-control-allow-origin')!==req.headers.get('origin'))
      return new Response(null,{status:403});
    if(req.method==='OPTIONS')return preflight;
    const fail=status=>Response.json({error:'unconfirmed'},{status,headers:preflight.headers});
    if(req.method!=='POST'||req.headers.get('content-type')?.split(';')[0]!=='application/json'||!req.body)
      return fail(400);
    const reader=req.body.getReader(),chunks=[];
    let size=0;
    try{
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        if((size+=value.length)>16384){void reader.cancel().catch(()=>{});return fail(413)}
        chunks.push(value);
      }
      const bytes=await new Blob(chunks).arrayBuffer();
      let input;
      try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{return fail(400)}
      if(input?.op!=='cancel'||input.protocol!==1)return fail(426);
      return await handle(new Request(req.url,{method:'POST',headers:req.headers,body:bytes}))
    }catch{return fail(503)}
  }
}
function connector(config,seal){
  if(config?.enabled!==true)return undefined;
  const {checkout,resolve}=config;
  require74(typeof checkout==='function'&&typeof resolve==='function');
  return async(actor,client)=>{
    const {handle,capability,until,epoch,ready}=await resolve(actor,client);
    require74(uuid(actor)&&uuid(handle)&&counter(epoch)&&counter(until)&&until>Date.now()&&
      typeof capability==='string'&&/^[0-9a-f]{64}$/.test(capability)&&limits.every(k=>ready[k]===true));
    async function invoke(op,claim){
      const change=claim?structuredClone(claim.change):null;
      const fp=change?await fingerprint74(actor,change):null;
      if(claim)require74(claim.actor===actor&&claim.epoch===epoch&&claim.fingerprint===fp);
      // legacy tiers21 trims its input while XP compares exact strings. Never change a signed body.
      if(seal&&change)require74(['receipt','cancel'].includes(op)&&change.body!==change.body.trim());
      if(!seal&&change&&op!=='receipt')require74(change.body===change.body.trim());
      require74(Date.now()<until);
      const db=await checkout();
      let discard=false;
      try{
        await db.query(op==='check'||op==='receipt'?'BEGIN READ ONLY':'BEGIN');
        await db.query("SET LOCAL statement_timeout='4s'");
        await db.query("SET LOCAL lock_timeout='2500ms'");
        const {rows}=await db.query(
          seal&&op==='cancel'?'select review_private.seal_v1($1::uuid,$2::uuid,$3::bigint,$4::text,$5::text,$6::jsonb,$7::text) as proof':
          'select review_private.dispatch74($1::uuid,$2::uuid,$3::bigint,$4::text,$5::text,$6::jsonb,$7::text) as proof',
          [handle,actor,epoch,capability,op,change,fp]);
        require74(rows.length===1&&Date.now()<until);
        await db.query('COMMIT');
        require74(Date.now()<until);
        return rows[0].proof
      }catch(e){
        discard=true;
        try{await db.query('ROLLBACK')}catch{}
        if(e.code==='P0001'&&e.message==='request_conflict'&&op!=='check')return {conflict:true};
        throw Error('unconfirmed')
      }finally{await db.release(discard)}
    }
    return {subject:actor,capability,epoch,until,ready:{...ready},
      reauthorize:async()=>await invoke('check')===true,
      receipt:c=>invoke('receipt',c),cancel:c=>invoke('cancel',c),
      prepare:async(_,bytes)=>{require74(bytes===null);return null},
      commit:(c,stage)=>{require74(stage===null);return invoke('put',c)},
      reconcile:async()=>{throw Error('storage_off')}}
  }
}
