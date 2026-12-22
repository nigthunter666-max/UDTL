import {digest, HEADER} from '../supabase/functions/udtl-owner-reports/core.mjs';
import assert from 'node:assert/strict';
const capability='1'.repeat(64), receipt='3'.repeat(64), id='3b1ceafe-4d34-42c9-8404-e2aba3f2aea3';
let registered, responseType='private', lastFinish, lastForm, seen=[];
globalThis.Deno={env:{get(name){seen.push(name);if(name==='SUPABASE_URL')return 'https://vrfhuwssmcwadduwbxpf.supabase.co';if(name==='SUPABASE_PUBLISHABLE_KEYS')return JSON.stringify({default:'sb_publishable_synthetic'});if(name==='TELEGRAM_BOT_TOKEN')return '1234:SYNTHETIC';if(name==='UDTL_OWNER_REPORT_EDGE_KEY')return 'e'.repeat(64);throw Error('unauthorized env access')}},serve(fn){registered=fn}};
globalThis.fetch=async (url,opts)=>{
 if(url.includes('/rest/v1/rpc/')){assert.equal(opts.headers.apikey,'sb_publishable_synthetic');assert.equal(opts.headers.authorization,undefined);assert.equal(opts.redirect,'error');const args=JSON.parse(opts.body);assert.equal(args.p_edge,'e'.repeat(64));
 if(url.endsWith('udtl_report_lookup')){assert.equal(args.p_cap,capability);return Response.json({sha:await digest(new Uint8Array()),size:0,mime:'application/octet-stream'})}
 if(url.endsWith('udtl_report_claim')){assert.equal(args.p_cap,capability);assert.equal(args.p_id,id);return Response.json({chat:'123456789',caption:'authoritative test',receipt})}
 if(url.endsWith('udtl_report_finish')){assert.equal(args.p_receipt,receipt);lastFinish=args;return Response.json(true)}
 throw Error('unexpected RPC')}
 assert.equal(url,'https://api.telegram.org/bot1234:SYNTHETIC/sendMessage');assert.equal(opts.redirect,'error');lastForm=opts.body;return Response.json({ok:true,result:{chat:{id:123456789,type:responseType},message_id:1234}});
};


await import('../supabase/functions/udtl-owner-reports/index.ts');
const req=()=>new Request('https://unit.invalid/report?id='+id,{method:'POST',headers:{[HEADER]:capability,'content-type':'application/octet-stream'},body:new Uint8Array()});
assert.equal((await registered(req())).status,200);assert.equal(lastForm.get('chat_id'),'123456789');assert.equal(lastForm.get('text'),'authoritative test');assert.equal(lastForm.get('protect_content'),'true');assert.deepEqual(JSON.parse(lastForm.get('link_preview_options')),{is_disabled:true});assert.equal(lastFinish.p_state,'sent');assert.equal(lastFinish.p_message,'1234');responseType='group';assert.equal((await registered(req())).status,502);assert.equal(lastFinish.p_state,'uncertain');assert.deepEqual([...new Set(seen)].sort(),['SUPABASE_PUBLISHABLE_KEYS','SUPABASE_URL','TELEGRAM_BOT_TOKEN','UDTL_OWNER_REPORT_EDGE_KEY']);console.log('PASS adapter publishable-only + Edge factor, fixed recipient/authoritative caption, no previews, group reply rejected');
