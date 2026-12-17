import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import {seededProduct} from '../drink-barcode/seed.mjs';
import {api,callback,dispatch} from './worker.mjs';
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const rpc=async(action:string,args:object)=>{
 const {data,error}=await db.rpc('udtl_bot94',{action,args});
 if(error||!data)throw Error('notifications');
 return data
};
function valid(header:string|null,name:string){
 const key=Deno.env.get(name);
 return !!key&&key.length>=32&&key===header
}
Deno.serve(async req=>{
 if(req.method!=='POST')return new Response(null,{status:405});
 const cron=valid(req.headers.get('x-udtl-cron'),'UDTL_CRON_SECRET');
 if(!cron&&!valid(req.headers.get('x-telegram-bot-api-secret-token'),'UDTL_WEBHOOK_SECRET'))return new Response(null,{status:403});
 try{
  const send=api(Deno.env.get('TELEGRAM_BOT_TOKEN'));
  if(cron)return Response.json(await dispatch(rpc,send,seededProduct));
  await callback((await req.json()).callback_query,rpc,send);
  return new Response('ok')
 }catch{return new Response(null,{status:503})}
})
