import {gtin,reviewedBinding} from '../drink-barcode/product.mjs';
import {catalogueEntry} from '../drink-duplicates/reports.mjs';
import {createClient} from 'npm:@supabase/supabase-js@2.120.0';

// Only private Storage uses the elevated client. All catalogue access, including
// the read that authorizes a full image, runs with the caller's own JWT.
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
const maxRequest=665000;
const maxPhoto=517500;
const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};

const bucket='udtl-rating-photos-v1';
let prepared=false;
async function images(){
  const storage=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth}).storage;
  if(!prepared){
    let {data,error}=await storage.getBucket(bucket);
    if(error&&(Number(error.statusCode)===404||/not found/i.test(error.message))){
      await storage.createBucket(bucket,{public:false,fileSizeLimit:maxPhoto,allowedMimeTypes:['image/jpeg']});
      ({data,error}=await storage.getBucket(bucket))
    }
    if(error||!data||data.public)throw Error('storage');
    prepared=true
  }
  return storage.from(bucket)
}
function base64(bytes:Uint8Array){
  let raw='';
  for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(raw)
}
const encode=(value:string)=>new TextEncoder().encode(value);
async function digest(bytes:Uint8Array){
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
// A standard JPEG comment makes even identical thumbnails distinct, without
// exposing the account or a URL. Byte-identical retries use the same object.
// The name of the private object is derived solely from the stored preview.
async function mark(thumb:Uint8Array,actor:string,request:string,source:string){
  const tag=encode('UDTL59:'+await digest(encode(actor+':'+request))+source);
  const bytes=new Uint8Array(thumb.length+4+tag.length);
  bytes.set([255,216,255,254,0,tag.length+2]);
  bytes.set(tag,6);bytes.set(thumb.subarray(2),6+tag.length);
  return bytes
}
const objectPath=async(thumb:Uint8Array)=>'photos/'+await digest(thumb)+'.jpg';
const isJPEG=(b:Uint8Array)=>b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255;

function reason(error:{message:string,code:string}){
  // Do not forward database exception details, row contents or hints.
  const label=error.message.trim().toLowerCase().replace(/[ -]+/g,'_');
  if(['invalid_taste','scan_required','invalid_catalogue','unconfirmed'].includes(label))return label;
  if(/^(?:bad|invalid|missing|unknown|unsupported|disallowed)_(?:drink_)?(?:category|cat|grade|tier|name|entry|drink|rating|body|review|text|image|photo|payload|data|input|args|request|item|fields|value)$/.test(label)||
    /^(?:cat|category|category_(?:not_allowed|invalid|unsupported|unknown)|login_required|auth_required|unauthorized|forbidden|rate_limit|limit|photo_required|image_too_large|body_required|invalid)$/.test(label))return label;
  if(['23514','23503','22P02'].includes(error.code)&&/(?:^|[^a-z])cat(?:egory|egories)?(?:[^a-z]|$)/i.test(error.message))return 'category';
  return 'rejected'
}
// Lab-only dependency. Never construct from request headers, payload or Storage.
// Requires actor74 + a locked authoritative decision recheck in every first-write RPC.
type Decision={code:string,cat:string,name:string,revision:number,photoSha:string,
  source:'reviewed_seed'|'verified_retail'|'moderated',approved:boolean};
export function publisher(resolve?:(code:string)=>Promise<Decision|null>){
 return async (req:Request)=>{
  if(req.headers.get('origin')!==origin)return response(403,{error:'origin'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return response(405,{error:'method'});
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return response(401,{error:'auth'});
  const type=req.headers.get('content-type')||'';
  const viewing=type.startsWith('application/json');
  if(!req.body||(!viewing&&!type.toLowerCase().startsWith('multipart/form-data;')))return response(400,{error:'format'});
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
    const payload=new Response(bounded,{headers:{'Content-Type':type}});
    if(viewing){
      const {id,op}=await payload.json();
      if(op!=='original'||typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id))return response(400,{error:'id'});
      const visible=await client.rpc('udtl_tiers21',{op:'get',args:{}});
      if(visible.error||!visible.data?.entries20?.some((r:{image:string})=>r.image===id))return response(404,{error:'missing'});
      const photo=await client.rpc('udtl_tiers21',{op:'photo',args:{id}});
      if(photo.error||typeof photo.data!=='string')return response(404,{error:'missing'});
      const thumb=Uint8Array.from(atob(photo.data),c=>c.charCodeAt(0));
      if(new TextDecoder().decode(thumb.slice(6,13))!=='UDTL59:')return response(404,{error:'missing'});
      const store=await images();
      const original=await store.download(await objectPath(thumb));
      if(original.error)return response(404,{error:'missing'});
      return new Response(original.data,{headers:{...headers,'Content-Type':'application/octet-stream'}})
    }
    const form=await payload.formData().catch(()=>null);
    if(!form)return response(bytes>maxRequest?413:400,{error:'format'});
    const file=form.get('photo'),entry=form.get('entry');
    if(!(file instanceof Blob)||file.type!=='image/jpeg'||file.size<4||file.size>maxPhoto)
      return response(413,{error:'photo'});
    const input=typeof entry==='string'?JSON.parse(entry):null;
    const {cat,name,grade,body,taste}=input||{};
    if(typeof cat!=='string'||!cat.trim()||cat.length>100||typeof name!=='string'||!name.trim()||name.length>100||
       typeof grade!=='string'||!/^[SABCDF]$/.test(grade)||typeof body!=='string'||body.length>1200)
      return response(400,{error:'entry'});
    // The database decides whether scores may be omitted. Supplied scores
    // still require all four axes, including requests from older clients.
    if(taste!==undefined&&(!taste||typeof taste!=='object'||Array.isArray(taste)||Object.keys(taste).length!==4||
       !['sweetness','acidity','intensity','finish'].every(k=>Number.isInteger(taste[k])&&taste[k]>=1&&taste[k]<=5)))
      return response(400,{error:'invalid_taste'});
    const jpeg=new Uint8Array(await file.arrayBuffer());
    if(!isJPEG(jpeg))return response(400,{error:'photo'});
    const code=gtin(input.code);
    if(!code||input.account!==user.data.user.id)return response(403,{error:'scan_required'});
    if(typeof input.request!=='string'||!/^[0-9a-f]{32}$/.test(input.request))return response(400,{error:'request'});
    if(resolve&&input.bindingRevision===undefined){
      // Only the DB can prove exact visible ownership and unchanged original bytes.
      const edit=await client.rpc('udtl_xp57',{op:'edit_existing',catalog_photo:true,
        args:{cat,name,grade,body,...(taste===undefined?{}:{taste}),code,request:input.request,image:base64(jpeg)}});
      if(edit.error?.code==='P0001'&&edit.status===400)return response(403,{error:'scan_required'});
      if(edit.error||!Array.isArray(edit.data?.entries20)||edit.data?.committed?.request!==input.request)
        return response(503,{error:'unconfirmed'});
      return response(200,{data:edit.data});
    }
    if(resolve&&(input.xp!==true||!Number.isSafeInteger(input.bindingRevision)||input.bindingRevision<1))
      return response(403,{error:'scan_required'});
    const index=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth}).storage.from('udtl-drink-codes-v1');
    const lookup=await index.download('codes/'+code+'.json',{},{cache:'no-store'});
    if(lookup.error)return response(503,{error:'registry'});
    const binding=reviewedBinding(JSON.parse(await lookup.data.text()));
    if(!binding)return response(403,{error:'product_mismatch'});
    const product=catalogueEntry(binding);
    const label=catalogueEntry({cat,name});
    if(gtin(product.off||product.udtl)!==code||product.name!==label.name||product.cat!==label.cat||
       jpeg.length>115000||!/^[a-f0-9]{64}$/.test(product.sha))return response(403,{error:'product_mismatch'});
    const sha=await digest(jpeg);
    if(sha!==product.sha){
      // Only drink-barcode may authorize a replacement. A valid JPEG,
      // its marker or a client-supplied digest is never sufficient.
      if(!(product.off||product.label))return response(403,{error:'product_mismatch'});
      const alt=await index.download('alternates/'+code+'/'+product.sha+'.json',{},{cache:'no-store'});
      if(!alt.data||JSON.parse(await alt.data.text()).sha!==sha)return response(403,{error:'product_mismatch'});
    }
    if(cat==='Вода'&&name.startsWith('[UDTL2:')){
      const label=name.match(/^\[UDTL2:([^\]]{2,32})\] /)?.[1];
      const registry=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth}).storage.from('udtl-community-v1');
      const latest=await registry.list('categories',{sortBy:{column:'name',order:'desc'},limit:1});
      if(latest.error||!latest.data.length)return response(503,{error:'registry'});
      const file=await registry.download('categories/'+latest.data[0].name,{},{cache:'no-store'});
      if(file.error)return response(503,{error:'registry'});
      const categories=JSON.parse(await file.data.text()).requests;
      if(!label||!categories.some((r:{name:string,status:string})=>r.name===label&&r.status==='approved'))
        return response(200,{status:400,error:{code:'P0001',message:'bad_category'}})
    }
    // Never use a caller-supplied preview. The catalogue JPEG is already small.
    let revision:number|undefined;
    if(resolve){
      // The client supplies an expectation only. Check the raw key and actual JPEG,
      // including any previously pinned alternate, against an independent decision.
      const d=await resolve(code);
      if(!d||d.approved!==true||d.code!==code||d.cat!==cat||d.name!==name||d.photoSha!==sha||
        d.revision!==input.bindingRevision||!['reviewed_seed','verified_retail','moderated'].includes(d.source))
        return response(403,{error:'product_mismatch'});
      revision=d.revision;
    }
    const thumb=await mark(jpeg,user.data.user.id,input.request,product.off?':OFF:'+product.off:':UDTL:'+code);
    const rpc=input.xp===true?'udtl_xp57':'udtl_tiers21';
    // Forward the verified barcode independently of scores on upgraded XP
    // installations. Pre-taste clients still use the original argument list.
    const scanned=input.xp===true&&input.tasteOptional===true;
    const args={cat,name,grade,body,...(taste!==undefined?{taste,code}:scanned?{code}:{}),
      ...(revision===undefined?{}:{code,revision,request:input.request}),image:base64(thumb)};
    const path=await objectPath(thumb);
    const store=await images();
    const claim=await store.upload(path,jpeg,{contentType:'image/jpeg',upsert:false,cacheControl:'0'});
    if(claim.error){
      if(claim.error.status===409||['409','Duplicate','ResourceAlreadyExists','KeyAlreadyExists'].includes(String(claim.error.statusCode))){
        // This request may still be committing. Never send another save.
        // A Storage conflict alone cannot confirm this exact committed request.
        if(resolve){
          const check=await client.rpc('udtl_xp57',{op:'receipt',args,catalog_photo:true});
          if(!check.error&&check.data?.replay===true&&check.data.committed?.request===input.request&&
             check.data.committed?.code===code&&Array.isArray(check.data.entries20))
            return response(200,{data:check.data,replay:true});
          return response(503,{error:'unconfirmed'});
        }
        const check=await client.rpc(rpc,{op:'get',args:{}});
        if(!check.error&&Array.isArray(check.data?.entries20))return response(200,{data:check.data,replay:true});
        return response(503,{error:'unconfirmed'})
      }
      return response(503,{error:'storage'})
    }
    const {data,error,status}=await client.rpc(rpc,{op:'save',args,...(input.xp===true?{catalog_photo:true}:{})});
    if(error){
      // A transport failure can follow a committed transaction. Keep its file
      // and reservation. Only a confirmed database refusal releases the key.
      if(store&&(!resolve||(status===400&&error.code==='P0001'))&&status>=400&&status<500&&status!==408&&error.code)
        await store.remove([path]).catch(()=>{});
      if(resolve&&status===400&&error.code==='P0001'&&
        ['revision_required','binding_required','exact_edit_required','identity_hold','request_conflict','separate_photo'].includes(error.message))
        return response(403,{error:'product_mismatch'});
      const code=/^(?:[A-Z0-9]{5}|PGRST\d{3})$/.test(error.code)?error.code:'';
      return response(200,{status,error:{code,message:reason(error)}})
    }
    if(resolve&&(data?.committed?.request!==input.request||data?.committed?.code!==code))
      return response(503,{error:'unconfirmed'});
    if(!Array.isArray(data?.entries20))return response(502,{error:'unconfirmed'});
    return response(200,{data})
  }catch(e){
    return e instanceof SyntaxError?response(400,{error:'entry'}):response(503,{error:'unconfirmed'})
  }
 };
}
// No live resolver until DB and direct-client rollout are verified.
Deno.serve(publisher());
