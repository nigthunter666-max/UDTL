import postgres from 'npm:postgres@3.4.7';
import {notify} from './worker.mjs';
const sql=postgres(Deno.env.get('SUPABASE_DB_URL')!,{prepare:false,connect_timeout:6,max:1,ssl:'require',idle_timeout:10});
Deno.serve(async req=>{
 if(req.method!=='POST')return new Response(null,{status:405});
 const key=req.headers.get('x-udtl-cron');
 if(!key||key.length<32||key.length>512)return new Response(null,{status:403});
 try{
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  const hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  const [check]=await sql`select exists(select from vault.decrypted_secrets
    where name='udtl_notification_key' and sha256(convert_to(decrypted_secret,'UTF8'))=decode(${hash},'hex')) as valid`;
  if(!check.valid)return new Response(null,{status:403});
  const token=Deno.env.get('TELEGRAM_BOT_TOKEN');
  if(!token)throw Error('configuration');
  const [q]=await sql`select udtl_xp.claim97() as batch`;
  const failed=await notify(q.batch,async(body:object)=>{
   const response=await fetch('https://api.telegram.org/bot'+token+'/sendMessage',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
    redirect:'error',signal:AbortSignal.timeout(4500)
   });
   if(!response.ok||!(await response.json()).ok)throw Error('delivery')
  });
  return Response.json({failed})
 }catch{return new Response(null,{status:503})}
})
