// The real Edge handler and Supabase client, with local-only Auth and RPC.
import assert from 'node:assert/strict';
import {stripTypeScriptTypes,createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
const config={SUPABASE_URL:'https://mock.test',SUPABASE_ANON_KEY:'test'};
const origin='https://nigthunter666-max.github.io',endpoint='https://mock.test/functions/v1/publish-rating';
let handler,answer;
const writes=[];
globalThis.Deno={env:{get:k=>config[k]},serve:callback=>handler=callback};
const reply=(data,status=200)=>Response.json(data,{status});
globalThis.fetch=async (url,options)=>{
 const req=new Request(url,options),path=new URL(req.url).pathname,who=req.headers.get('authorization');
 if(path==='/auth/v1/user')return who==='Bearer reader'?reply({id:'reader'}):reply({message:'expired'},401);
 assert.equal(who,'Bearer reader');
 assert.equal(path,'/rest/v1/rpc/udtl_tiers21');
 writes.push(await req.json());
 return answer?.()||reply({entries20:[{author:'self'}]})
};
const moduleUrl=new URL('../supabase/functions/publish-rating/index.ts',import.meta.url);
const sdk=pathToFileURL(createRequire(import.meta.url).resolve('@supabase/supabase-js')).href;
const source=readFileSync(moduleUrl,'utf8').replace('npm:@supabase/supabase-js@2.120.0',sdk);
await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const fields={name:'Мандарин',cat:'Лимонады',grade:'C',body:'Очень быстро приедается.\nВторую не возьму.'};
const jpeg=Buffer.alloc(517500,39);
jpeg.set([255,216,255]);
async function send(entry=fields,file=jpeg,who='reader',site=origin){
 const form=new FormData();
 form.append('photo',new Blob([file],{type:'image/jpeg'}),'drink.jpg');
 form.append('entry',JSON.stringify(entry));
 return handler(new Request(endpoint,{method:'POST',headers:{origin:site,authorization:'Bearer '+who},body:form}))
}
assert.equal((await handler(new Request(endpoint,{method:'OPTIONS',headers:{origin}}))).status,204);
assert.equal((await send(fields,jpeg,'expired')).status,401);
assert.equal((await send(fields,jpeg,'reader','https://other.test')).status,403);
assert.equal((await send({...fields,grade:'E'})).status,400);
assert.equal((await send(fields,Buffer.alloc(16))).status,400);
assert.equal((await send(fields,Buffer.alloc(517501))).status,413);
assert.equal((await send(fields,Buffer.alloc(541001))).status,413);
assert.equal(writes.length,0);
const ok=await send({...fields,op:'hide',author:'other',account:'other'});
assert.equal(ok.status,200);
assert.deepEqual(await ok.json(),{data:{entries20:[{author:'self'}]}});
assert.deepEqual(writes,[{op:'save',args:{...fields,image:jpeg.toString('base64')}}]);
for(const [message,label] of [['bad_entry','bad_entry'],['invalid_category','invalid_category'],['private data in exception','rejected']]){
 answer=()=>reply({message,code:'P0001',details:'private row'},400);
 assert.deepEqual(await (await send()).json(),{status:400,error:{code:'P0001',message:label}})
}
answer=()=>{throw Error('offline')};
const failed=await (await send()).json();
assert.equal(failed.status,0);
assert.equal(writes.length,5);
console.log('PASS publish-rating auth, size, JPEG byte identity, caller permissions, redaction and no write retries');
