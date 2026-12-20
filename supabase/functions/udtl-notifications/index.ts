import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import postgres from 'npm:postgres@3.4.7';
import {seededProduct} from '../drink-barcode/seed.mjs';
import {api,callback,dispatch,productBot} from './worker.mjs';
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const rpc=async(action:string,args:object)=>{
 const {data,error}=await db.rpc('udtl_bot94',{action,args});
 if(error||!data)throw Error('notifications');
 return data
};
// The scheduler and webhook have distinct credentials in this project's Vault.
// Compare inside Postgres. Never fetch the stored values or log the incoming key.
const sql=postgres(Deno.env.get('SUPABASE_DB_URL')!,{prepare:false,connect_timeout:6,max:1,ssl:'require',idle_timeout:10});
async function valid(key:string,cron:boolean){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
 const hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
 const [check]=await sql`select exists(select from vault.decrypted_secrets
   where name=${cron?'udtl_notification_key':'udtl_webhook_secret'}
   and sha256(convert_to(decrypted_secret,'UTF8'))=decode(${hash},'hex')) as valid`;
 return check?.valid===true
}
Deno.serve(async req=>{
 if(req.method!=='POST')return new Response(null,{status:405});
 const cron=req.headers.has('x-udtl-cron');
 const webhook=req.headers.has('x-telegram-bot-api-secret-token');
 const key=req.headers.get(cron?'x-udtl-cron':'x-telegram-bot-api-secret-token');
 if(cron===webhook||!key||key.length<32||key.length>512)return new Response(null,{status:403});
 try{
  if(!await valid(key,cron))return new Response(null,{status:403});
  const send=api(Deno.env.get('TELEGRAM_BOT_TOKEN'));
  const products=productBot(db);
  if(cron)return Response.json(await dispatch(rpc,send,seededProduct,products));
  const {callback_query:q,message}=await req.json();
  if(message)await products.reply(message,send);
  else if(q?.data?.startsWith('drink-'))await products.press(q,send);
  else await callback(q,rpc,send);
  return new Response('ok')
 }catch{return new Response(null,{status:503})}
})
