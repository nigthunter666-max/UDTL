const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {transformSync}=require('esbuild');
(async()=>{
for(const games of [false,true]){
 const dir='supabase/functions/'+(games?'udtl-games':'udtl-rivals');
 const worker=await import('../'+dir+'/worker.mjs');
 const event=randomUUID(),key='t'.repeat(48),chat='102';
 const batch=(games?['tasting','finish']:['invite','lead','passed','summary']).map(kind=>({kind,chat,event,name:'Мария',days:7}));
 const sent=[];
 let serve,claims=0;
 const sql=async(q,digest)=>{
  if(q[0].includes('decrypted_secrets'))return [{valid:digest===createHash('sha256').update(key).digest('hex')}];
  assert(q[0].includes(games?'udtl_xp.claim99()':'udtl_xp.claim97()'));return [{batch:claims++?[]:batch}]
 };
 const src=readFileSync(dir+'/index.ts','utf8');
 runInNewContext(transformSync(src,{loader:'ts',format:'cjs',target:'es2022'}).code,{
  crypto,TextEncoder,Response,AbortSignal,require:id=>id==='npm:postgres@3.4.7'?()=>sql:worker,
  Deno:{env:{get:()=> 'fake'},serve:f=>serve=f},
  fetch:async(url,opt)=>{assert.equal(url,'https://api.telegram.org/botfake/sendMessage');sent.push(JSON.parse(opt.body));return Response.json({ok:true})}
 });
 const call=value=>serve(new Request('https://example.invalid/',{method:'POST',headers:{'x-udtl-cron':value},body:'{"chat":"500","text":"spam"}'}));
 assert.equal((await call('')).status,403);assert.equal((await call('z'.repeat(48))).status,403);assert.equal(claims,0);
 assert.equal((await call(key)).status,200);assert.equal((await call(key)).status,200);
 assert.equal(sent.length,games?1:4);assert(sent.every(x=>x.chat_id===chat&&!x.text.includes('spam')));
 if(games){
  for(const [i,path] of ['#duel-result/'].entries())
   assert(sent[i].reply_markup.inline_keyboard[0][0].url.endsWith(path+event));
  assert.equal(await worker.notify([{kind:'finish',chat,event:'bad'}],async()=>{}),1);
  console.log('PASS retired invitations filtered, duel results, recipient and deduplication');continue
 }
 assert(sent[0].reply_markup.inline_keyboard[0][0].url.endsWith('#duels/'+event));
 assert(sent[1].reply_markup.inline_keyboard[0][0].url.endsWith('#race/week'));
 assert(sent[3].reply_markup.inline_keyboard[0][0].url.endsWith('#week'));
 assert.equal(await worker.notify([{kind:'summary',chat:'bad'}],async()=>{}),1);
 console.log('PASS four private Telegram notices, links, denied spoofed recipients, no duplicates')
 }
})().catch(err=>{console.error(err);process.exitCode=1})
