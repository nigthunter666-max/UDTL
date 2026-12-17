import postgres from 'npm:postgres@3.4.7';
import {remindStreaks} from './worker.mjs';

// Private cron only. Check the existing Vault credential inside Postgres.
// No user-supplied recipients, dates or text reach Telegram.
const sql=postgres(Deno.env.get('SUPABASE_DB_URL')!,{prepare:false,connect_timeout:6,max:1,ssl:'require',idle_timeout:10});
Deno.serve(async req=>{
 if(req.method!=='POST')return new Response(null,{status:405});
 const key=req.headers.get('x-udtl-cron');
 if(!key||key.length<32||key.length>512)return new Response(null,{status:403});
 try{
  const [check]=await sql`select exists(select from vault.decrypted_secrets
    where name='udtl_notification_key' and decrypted_secret=${key}) as valid`;
  if(!check.valid)return new Response(null,{status:403});
  const token=Deno.env.get('TELEGRAM_BOT_TOKEN');
  if(!token)throw Error('configuration');
  const failed=await remindStreaks(async()=>{
   const [q]=await sql`select udtl_xp.claim_streak96(now()) as batch`;
   return q.batch
  },async(method:string,body:object)=>{
   const response=await fetch('https://api.telegram.org/bot'+token+'/'+method,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
    redirect:'error',signal:AbortSignal.timeout(6000)
   });
   if(!response.ok||!(await response.json()).ok)throw Error('delivery')
  });
  return Response.json({failed})
 }catch{return new Response(null,{status:503})}
})
