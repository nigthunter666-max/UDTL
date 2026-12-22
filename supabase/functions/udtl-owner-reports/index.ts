import {handler} from './core.mjs';
const origin='https://vrfhuwssmcwadduwbxpf.supabase.co';
if(Deno.env.get('SUPABASE_URL')?.replace(/\/$/,'')!==origin)throw Error('configuration');
function publicHeaders(){
 let publishable:string|undefined;
 try{const keys=JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')||'{}');if(typeof keys?.default==='string'&&keys.default.startsWith('sb_publishable_'))publishable=keys.default}catch{}
 if(publishable)return {'apikey':publishable,'content-type':'application/json','content-profile':'public','accept-profile':'public'};
 const anon=Deno.env.get('SUPABASE_ANON_KEY')||'';
 try{const p=anon.split('.');const claims=JSON.parse(atob(p[1].replace(/-/g,'+').replace(/_/g,'/')));
 if(p.length===3&&claims.role==='anon')return {'apikey':anon,'authorization':'Bearer '+anon,'content-type':'application/json','content-profile':'public','accept-profile':'public'};
 }catch{}
 throw Error('configuration');
}
const headers=publicHeaders();
const edgeKey=Deno.env.get('UDTL_OWNER_REPORT_EDGE_KEY')||'';
if(!/^[0-9a-f]{64}$/.test(edgeKey))throw Error('configuration');
type Op='udtl_report_lookup'|'udtl_report_claim'|'udtl_report_finish';
async function rpc(name:Op,args:Record<string,unknown>){
 const r=await fetch(origin+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify({...args,p_edge:edgeKey}),redirect:'error',signal:AbortSignal.timeout(6000)});
 if(!r.ok)throw Error('rpc unavailable');return await r.json();
}
Deno.serve(handler({
 async lookup(id:string,cap:string){return await rpc('udtl_report_lookup',{p_id:id,p_cap:cap});},
 async claim(id:string,cap:string,sha:string,size:number,mime:string){return await rpc('udtl_report_claim',{p_id:id,p_cap:cap,p_hash:sha,p_size:size,p_mime:mime});},
 async send({chat,caption,mime,data}:{chat:string;caption:string;mime:string;data:Uint8Array}){const token=Deno.env.get('TELEGRAM_BOT_TOKEN');if(!token||!/^\d+:[A-Za-z0-9_-]+$/.test(token))return {state:'rejected'};
 const video=mime==='video/mp4';const form=new FormData();form.append('chat_id',chat);form.append('protect_content','true');if(video){form.append('caption',caption);form.append('video',new Blob([new Uint8Array(data)],{type:'video/mp4'}),'UDTL-report.mp4');form.append('supports_streaming','true')}else{form.append('text',caption);form.append('link_preview_options',JSON.stringify({is_disabled:true}));}
 const r=await fetch('https://api.telegram.org/bot'+token+'/'+(video?'sendVideo':'sendMessage'),{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(60000)});
 let result;try{result=await r.json()}catch{return {state:'uncertain'}}
 if(r.ok&&result?.ok===true&&result?.result?.chat?.type==='private'&&String(result?.result?.chat?.id)===chat&&Number.isSafeInteger(result?.result?.message_id)&&result.result.message_id>0)return {state:'sent',messageId:result.result.message_id};
 if(r.status>=400&&r.status<500&&result?.ok===false)return {state:'rejected'};return {state:'uncertain'};
 },
 async finish(id:string,receipt:string,state:string,messageId:string|null){return await rpc('udtl_report_finish',{p_id:id,p_receipt:receipt,p_state:state,p_message:messageId})===true;}
}));
