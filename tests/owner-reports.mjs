import {handler, HEADER, digest} from '../supabase/functions/udtl-owner-reports/core.mjs';

import assert from 'node:assert/strict';
const id='3b1ceafe-4d34-42c9-8404-e2aba3f2aea3', tok='1'.repeat(64), now=1234;
const mp4=new Uint8Array([0,0,0,20,102,116,121,112,105,115,111,109,0,0,0,0,109,112,52,50]); // synthetic ftyp
async function fixture({mime='video/mp4',data=mp4,state='pending',expiry=now+1000,chat=['123456789'],out={state:'sent',messageId:17},throwSend=false,timeoutMs=20000,ownerChanged=false,changedCaption=null,failFinish=false}={}){
 let jobs={state,expires:expiry,digest:await digest(new TextEncoder().encode(tok)),mime,size:data.length,sha:await digest(data),caption:'synthetic report',owner:'synthetic-owner'};
 const receipt='3'.repeat(64);
 const valid=async t=>jobs.state==='pending'&&jobs.expires>now&&jobs.digest===await digest(new TextEncoder().encode(t));
 const lookup=async(_id,t)=>await valid(t)?{sha:jobs.sha,size:jobs.size,mime:jobs.mime}:null;
 const claim=async(_id,t,s,n,m)=>{if(!await valid(t)||ownerChanged||chat.length!==1||!(/^[1-9]\d{0,15}$/).test(chat[0])||jobs.state!=='pending'||jobs.sha!==s||jobs.size!==n||jobs.mime!==m)return null;jobs.state='sending';jobs.digest=null;jobs.receiptHash=await digest(new TextEncoder().encode(receipt));if(changedCaption!==null)jobs.caption=changedCaption;return {chat:chat[0],caption:jobs.caption,receipt}};
 let sends=[],receipts=[];
 const finish=async(_id,secret,state,msg)=>{if(failFinish||jobs.state!=='sending'||jobs.receiptHash!==await digest(new TextEncoder().encode(secret)))return false;jobs.state=state;jobs.receiptHash=null;receipts.push([state,msg]);return true};
 const h=handler({timeoutMs,lookup,claim,send:async x=>{sends.push(x);if(throwSend)throw Error('network');return out},finish});
 const request=({token=tok,body=data,mt=mime,path='?id='+id,headers={}}={})=>new Request('https://unit.invalid/report'+path,{method:'POST',headers:{[HEADER]:token,'content-type':mt,...headers},body});
 return {h,request,sends,receipts,jobs,lookup,claim,finish,receipt}
}
let f=await fixture();assert.equal((await f.h(f.request())).status,200);assert.equal(f.sends[0].chat,'123456789');assert.equal(f.sends[0].caption,'synthetic report');assert.equal((await f.h(f.request())).status,403);assert.equal(f.sends.length,1);assert.equal(f.jobs.digest,null);
f=await fixture({mime:'application/octet-stream',data:new Uint8Array()});assert.equal((await f.h(f.request())).status,200);assert.equal(f.sends[0].data.length,0);
for(const [name,opts,req,status] of [
 ['wrong-token',{}, {token:'2'.repeat(64)},403],['expired',{expiry:now}, {},403],['recipient-param',{}, {path:'?id='+id+'&chat_id=999'},400],['url-param',{}, {path:'?id='+id+'&url=http://evil'},400],['wrong-mime',{}, {mt:'video/webm'},415],['short-body',{}, {body:mp4.slice(0,12)},400],['oversized-body',{}, {body:new Uint8Array(21)},400],['wrong-content-length',{}, {headers:{'content-length':'19'}},400],['wrong-hash',{}, {body:new Uint8Array(20)},422],['bad-ftyp',{data:new Uint8Array(20)}, {},422],['zero-owner',{chat:[]},{},403],['multi-owner',{chat:['1','2']},{},403],['group-owner',{chat:['-123']},{},403],['already-sending',{state:'sending'},{},403],['revoked',{state:'revoked'},{},403]
]){f=await fixture(opts);assert.equal((await f.h(f.request(req))).status,status,name);assert.equal(f.sends.length,0,name)}
f=await fixture({throwSend:true});assert.equal((await f.h(f.request())).status,502);assert.deepEqual(f.receipts,[['uncertain',null]]);assert.equal((await f.h(f.request())).status,403);assert.equal(f.sends.length,1);
f=await fixture({out:{state:'rejected'}});assert.equal((await f.h(f.request())).status,502);assert.deepEqual(f.receipts,[['rejected',null]]);
f=await fixture();let parallel=await Promise.all([f.h(f.request()),f.h(f.request())]);assert.deepEqual(parallel.map(r=>r.status).sort(),[200,403]);assert.equal(f.sends.length,1);
f=await fixture({timeoutMs:25});const stream=new ReadableStream({start(controller){controller.enqueue(mp4.slice(0,5))}});const stalled=new Request('https://unit.invalid/report?id='+id,{method:'POST',headers:{[HEADER]:tok,'content-type':'video/mp4'},body:stream,duplex:'half'});assert.equal((await f.h(stalled)).status,400);assert.equal(f.sends.length,0);assert.equal(f.jobs.state,'pending');
f=await fixture({ownerChanged:true});assert.equal((await f.h(f.request())).status,403);assert.equal(f.sends.length,0);
f=await fixture({changedCaption:'atomic caption'});assert.equal((await f.h(f.request())).status,200);assert.equal(f.sends[0].caption,'atomic caption');
f=await fixture({failFinish:true});assert.equal((await f.h(f.request())).status,503);assert.equal(f.sends.length,1);assert.equal((await f.h(f.request())).status,403);
f=await fixture();assert.deepEqual(Object.keys(await f.lookup(id,tok)).sort(),['mime','sha','size']);assert.equal(await f.lookup(id,f.jobs.digest),null);assert.equal(await f.claim(id,'2'.repeat(64),f.jobs.sha,f.jobs.size,f.jobs.mime),null);const claimed=await f.claim(id,tok,f.jobs.sha,f.jobs.size,f.jobs.mime);assert.equal(await f.lookup(id,tok),null);assert.equal(await f.finish(id,'2'.repeat(64),'sent','17'),false);assert.equal(await f.finish(id,claimed.receipt,'sent','17'),true);assert.equal(await f.finish(id,claimed.receipt,'sent','17'),false);
console.log('PASS 25 synthetic cases: no metadata on bad raw cap, authoritative caption, failed receipt, single-use finish plus v1 regression set');