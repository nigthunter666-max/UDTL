import postgres from 'npm:postgres@3.4.7';
import {handler} from './core.mjs';
const dbUrl=Deno.env.get('SUPABASE_DB_URL');
if(!dbUrl)throw Error('configuration');
const sql=postgres(dbUrl,{prepare:false,connect_timeout:6,max:1,ssl:'require',idle_timeout:10});
// Separate endpoint; own capability authentication means no existing webhook or JWT settings are changed.
Deno.serve(handler({
 async lookup(id:string){const [j]=await sql`select state, extract(epoch from expires_at)*1000 as expires, encode(token_sha,'hex') as digest, file_sha as sha,size_bytes as size,mime,caption,owner_account::text as owner from udtl_ops.owner_reports where id=${id}::uuid`;return j?{...j,expires:Number(j.expires),size:Number(j.size)}:null;},
 async owners(expected:string){const rows=await sql`select o.account::text as account,t.telegram_user_id::text as chat from udtl_xp.cover_owner o left join public.telegram_accounts t on o.account=t.user_id where udtl_xp.is_cover_owner(o.account)`;return rows.length===1&&rows[0].account===expected&&typeof rows[0].chat==='string'?[rows[0].chat]:[];},
 async claim(id:string,tokenHash:string,sha:string,size:number,mime:string,expected:string,chat:string){const rows=await sql`with actual as (select o.account,t.telegram_user_id::text as chat from udtl_xp.cover_owner o left join public.telegram_accounts t on o.account=t.user_id where udtl_xp.is_cover_owner(o.account)) update udtl_ops.owner_reports r set state='sending',token_sha=null,updated_at=now() where id=${id}::uuid and state='pending' and expires_at>now() and token_sha=decode(${tokenHash},'hex') and file_sha=${sha} and size_bytes=${size} and mime=${mime} and owner_account=${expected}::uuid and (select count(*) from actual)=1 and exists(select from actual where account=r.owner_account and chat=${chat}) returning id`;return rows.length===1;},
 async send({chat,caption,mime,data}:{chat:string;caption:string;mime:string;data:Uint8Array}){const token=Deno.env.get('TELEGRAM_BOT_TOKEN');if(!token||!/^\d+:[A-Za-z0-9_-]+$/.test(token))return {state:'rejected'};
 const video=mime==='video/mp4';const form=new FormData();form.append('chat_id',chat);form.append('protect_content','true');if(video){form.append('caption',caption);form.append('video',new Blob([new Uint8Array(data)],{type:'video/mp4'}),'UDTL-report.mp4');form.append('supports_streaming','true')}else form.append('text',caption);
 const r=await fetch('https://api.telegram.org/bot'+token+'/'+(video?'sendVideo':'sendMessage'),{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(60000)});
 let result;try{result=await r.json()}catch{return {state:'uncertain'}}
 if(r.ok&&result?.ok===true&&String(result?.result?.chat?.id)===chat&&Number.isSafeInteger(result?.result?.message_id))return {state:'sent',messageId:result.result.message_id};
 if(r.status>=400&&r.status<500&&result?.ok===false)return {state:'rejected'};return {state:'uncertain'};
 },
 async finish(id:string,state:string,messageId:string|null){const rows=await sql`update udtl_ops.owner_reports set state=${state},message_id=${messageId}::bigint,caption='',owner_account=null,token_sha=null,updated_at=now() where id=${id}::uuid and state='sending' returning id`;if(rows.length!==1)throw Error('receipt unavailable');}
}));
