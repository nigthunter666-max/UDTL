export async function encodePhoto(bytes){
  if(!bytes||bytes.length<12||bytes.length>115000||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)return null;
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  const sha=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
  let raw='';
  for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return {sha,image:btoa(raw)}
}
export async function storedPhoto(data,sha){
  if(typeof data!=='string'||data.length>153336||!data.startsWith('/9j/'))return null;
  let raw;
  try{raw=atob(data)}catch{return null}
  const image=await encodePhoto(Uint8Array.from(raw,c=>c.charCodeAt(0)));
  return image?.sha===sha?image:null
}

// The submission UI re-encodes to a small, baseline JPEG. Strip APP and
// comment segments again here so EXIF (including location) never enters storage.
export async function submissionPhoto(data){
  if(typeof data!=='string'||data.length>153336||!data.startsWith('/9j/'))return null;
  let bytes;
  try{bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))}catch{return null}
  if(bytes.length>115000||bytes.at(-2)!==255||bytes.at(-1)!==217)return null;
  const out=bytes.slice();
  let src=2,dst=2,frame=false;
  while(src+4<bytes.length){
    if(bytes[src]!==255)return null;
    const tag=bytes[src+1],length=bytes[src+2]*256+bytes[src+3];
    if(length<2||src+2+length>bytes.length)return null;
    if(tag===0xc0){
      const h=bytes[src+5]*256+bytes[src+6],w=bytes[src+7]*256+bytes[src+8];
      if(frame||length<11||!w||!h||w>800||h>800||w*h<4096)return null;
      frame=true
    }
    if(tag===0xda){
      if(!frame||src+length+4>=bytes.length)return null;
      for(let i=src+length+2;i<bytes.length-2;i++){
        if(bytes[i]===255&&bytes[i+1]!==0&&(bytes[i+1]<208||bytes[i+1]>215))return null
      }
      out.set(bytes.subarray(src),dst);
      return encodePhoto(out.subarray(0,dst+bytes.length-src))
    }
    if(tag!==0xfe&&(tag<0xe0||tag>0xef)){
      if(![0xc0,0xc4,0xdb,0xdd].includes(tag))return null;
      out.set(bytes.subarray(src,src+2+length),dst);
      dst+=length+2
    }
    src+=length+2
  }
  return null
}
