import postgres from 'npm:postgres@3.4.7';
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
  // A scheduler from an older deployment may still call this URL.
  // Never claim a queued game event or read the Telegram token.
  return Response.json({failed:0,retired:true})
 }catch{return new Response(null,{status:503})}
})
