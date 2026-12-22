
// core.mjs — pure owner-only report handler. Only injected adapter performs DB/Telegram I/O.
export const MAX=10*1024*1024, HEADER='x-udtl-report-capability';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const HEX64=/^[0-9a-f]{64}$/;
export function constantHex(a,b) { if(typeof a!=='string'||typeof b!=='string'||!HEX64.test(a)||!HEX64.test(b))return false;let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0; }
export async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
export function isMp4(b){if(b.length<16)return false;const v=new DataView(b.buffer,b.byteOffset,b.byteLength);const n=v.getUint32(0);if(n<16||n>b.length||n>4096||n%4!==0||String.fromCharCode(...b.subarray(4,8))!=='ftyp')return false;const known=new Set(['isom','iso2','iso4','iso5','iso6','mp41','mp42','avc1','M4V ','MSNV','dash']);let valid=known.has(String.fromCharCode(...b.subarray(8,12)));for(let i=16;i+4<=n;i+=4)valid ||=known.has(String.fromCharCode(...b.subarray(i,i+4)));return valid;}
async function bounded(req,n,timeoutMs){let hdr=req.headers.get('content-length');if(hdr!==null&&(!/^\d+$/.test(hdr)||Number(hdr)!==n))throw Error('length');let out=new Uint8Array(n),off=0;const reader=req.body?.getReader();if(reader){let timer;const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),timeoutMs)});try{for(;;){const {done,value}=await Promise.race([reader.read(),timeout]);if(done)break;if(off+value.byteLength>n)throw Error('length');out.set(value,off);off+=value.byteLength}}catch(e){void reader.cancel().catch(()=>{});throw e}finally{clearTimeout(timer);try{reader.releaseLock()}catch{}}}if(off!==n)throw Error('length');return out}
function resp(status,code){return Response.json({status:code},{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})}
export function handler({lookup,claim,send,finish,timeoutMs=20000}){
 return async function(req){try{
 if(req.method!=='POST')return resp(405,'method');
 const url=new URL(req.url); // Caller may pass ONLY id; caption, mode, chat and metadata are preauthorized DB fields.
 if([...url.searchParams.keys()].length!==1||url.searchParams.getAll('id').length!==1)return resp(400,'request');
 const id=url.searchParams.get('id');const token=req.headers.get(HEADER);
 if(!id||!UUID.test(id)||!token||!HEX64.test(token))return resp(403,'denied');
 const job=await lookup(id,token); // RPC validates raw capability server-side before disclosing metadata.
 if(!job)return resp(403,'denied');
 if(!Number.isSafeInteger(job.size)||job.size<0||job.size>MAX||!HEX64.test(job.sha))return resp(422,'invalid-job');
 const mime=req.headers.get('content-type');if(mime!==job.mime||!['video/mp4','application/octet-stream'].includes(mime)||((mime==='video/mp4')!==(job.size>0)))return resp(415,'mime');
 let data;try{data=await bounded(req,job.size,timeoutMs)}catch{return resp(400,'length')}
 if(!constantHex(await digest(data),job.sha)||(job.mime==='video/mp4'&&!isMp4(data)))return resp(422,'media');
 // Owner, caption and receipt are authoritative atomic-claim output, never stale lookup data or caller input.
 const claimed=await claim(id,token,job.sha,job.size,job.mime);if(!claimed)return resp(403,'denied');
 if(typeof claimed.chat!=='string'||!(/^[1-9]\d{0,15}$/).test(claimed.chat)||typeof claimed.caption!=='string'||claimed.caption.length<1||claimed.caption.length>850||typeof claimed.receipt!=='string'||!HEX64.test(claimed.receipt))return resp(503,'unavailable');
 // Atomic consume happened before send. Any network ambiguity is terminal; never retry automatically.
 let result;try{result=await send({chat:claimed.chat,caption:claimed.caption,mime:job.mime,data})}catch{await finish(id,claimed.receipt,'uncertain',null);return resp(502,'uncertain')}
 if(!result||!['sent','rejected','uncertain'].includes(result.state)||(result.state==='sent'&&(!Number.isSafeInteger(result.messageId)||result.messageId<1))){await finish(id,claimed.receipt,'uncertain',null);return resp(502,'uncertain')}
 if(await finish(id,claimed.receipt,result.state,result.state==='sent'?String(result.messageId):null)!==true)return resp(503,'unavailable');
 return resp(result.state==='sent'?200:502,result.state);
 }catch{ // If failure after claim, DB's sending row is terminal until reconciled by operator.
 return resp(503,'unavailable');
 }}
}
