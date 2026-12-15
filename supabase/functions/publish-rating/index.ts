import {createClient} from 'npm:@supabase/supabase-js@2.120.0';

// Binary transport for an already processed JPEG. No second photo store and
// no privileged client. The catalogue still authenticates and owns the write.
const url=Deno.env.get('SUPABASE_URL')!;
const anon=Deno.env.get('SUPABASE_ANON_KEY')!;
const origin='https://nigthunter666-max.github.io';
const headers={
  'Access-Control-Allow-Origin':origin,
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type',
  'Vary':'Origin','Cache-Control':'no-store'
};
const response=(status:number,data:object)=>Response.json(data,{status,headers});
const maxRequest=540000;
const maxPhoto=517500;
const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};

function reason(error:{message:string,code:string}){
  // Do not forward database exception details, row contents or hints.
  const label=error.message.trim().toLowerCase().replace(/[ -]+/g,'_');
  if(/^(?:bad|invalid|missing|unknown|unsupported|disallowed)_(?:drink_)?(?:category|cat|grade|tier|name|entry|drink|rating|body|review|text|image|photo|payload|data|input|args|request|item|fields|value)$/.test(label)||
    /^(?:cat|category|category_(?:not_allowed|invalid|unsupported|unknown)|login_required|auth_required|unauthorized|forbidden|rate_limit|limit|photo_required|image_too_large|body_required|invalid)$/.test(label))return label;
  if(['23514','23503','22P02'].includes(error.code)&&/(?:^|[^a-z])cat(?:egory|egories)?(?:[^a-z]|$)/i.test(error.message))return 'category';
  return 'rejected'
}
Deno.serve(async req=>{
  if(req.headers.get('origin')!==origin)return response(403,{error:'origin'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return response(405,{error:'method'});
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return response(401,{error:'auth'});
  const type=req.headers.get('content-type')||'';
  if(!req.body||!type.toLowerCase().startsWith('multipart/form-data;'))return response(400,{error:'format'});
  if(Number(req.headers.get('content-length'))>maxRequest)return response(413,{error:'size'});
  try{
    const client=createClient(url,anon,{auth,global:{headers:{Authorization:'Bearer '+token}}});
    const user=await client.auth.getUser(token);
    if(user.error||!user.data.user)return response(401,{error:'auth'});
    let bytes=0;
    const bounded=req.body.pipeThrough(new TransformStream<Uint8Array,Uint8Array>({
      transform(chunk,controller){
        bytes+=chunk.byteLength;
        if(bytes>maxRequest)throw Error('size');
        controller.enqueue(chunk)
      }
    }));
    const form=await new Response(bounded,{headers:{'Content-Type':type}}).formData().catch(()=>null);
    if(!form)return response(bytes>maxRequest?413:400,{error:'format'});
    const file=form.get('photo'),entry=form.get('entry');
    if(!(file instanceof Blob)||file.type!=='image/jpeg'||file.size<4||file.size>maxPhoto)
      return response(413,{error:'photo'});
    const input=typeof entry==='string'?JSON.parse(entry):null;
    const {cat,name,grade,body}=input||{};
    if(typeof cat!=='string'||!cat.trim()||cat.length>100||typeof name!=='string'||!name.trim()||name.length>100||
       typeof grade!=='string'||!/^[SABCDF]$/.test(grade)||typeof body!=='string'||body.length>1200)
      return response(400,{error:'entry'});
    const jpeg=new Uint8Array(await file.arrayBuffer());
    if(jpeg[0]!==255||jpeg[1]!==216||jpeg[2]!==255)return response(400,{error:'photo'});
    let raw='';
    for(let i=0;i<jpeg.length;i+=16384)raw+=String.fromCharCode(...jpeg.subarray(i,i+16384));
    const args={cat,name,grade,body,image:btoa(raw)};
    const {data,error,status}=await client.rpc('udtl_tiers21',{op:'save',args});
    if(error){
      const code=/^(?:[A-Z0-9]{5}|PGRST\d{3})$/.test(error.code)?error.code:'';
      return response(200,{status,error:{code,message:reason(error)}})
    }
    if(!Array.isArray(data?.entries20))return response(502,{error:'unconfirmed'});
    return response(200,{data})
  }catch(e){
    return e instanceof SyntaxError?response(400,{error:'entry'}):response(503,{error:'unconfirmed'})
  }
});
