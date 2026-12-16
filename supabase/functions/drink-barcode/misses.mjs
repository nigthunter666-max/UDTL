import {gtin} from './product.mjs';
import {catalogueRevision,seededProduct} from './seed.mjs';

const reasons=new Set(['not_found','category','incomplete','no_photo']);
// Exclude store-internal / variable-weight labels, coupons and serial numbers.
// A valid checksum does not make an arbitrary QR code a public product.
export function publicCode(value){
  const code=gtin(value);
  if(!code||code[0]!=='0')return null;
  const number=code.startsWith('000000')?code.slice(-8):code.slice(-13);
  return /^(?:2|0[24]|98|99)/.test(number)?null:code
}

// The DB is the durable cursor. A new snapshot is detected from its content,
// including replacements that leave the total number of entries unchanged.
export function trackMisses(call,{revision=catalogueRevision,find=seededProduct}={}){
  let active,nextCheck=0;
  async function sweep(){
    // Bound one background job. Large queues continue on the next invocation.
    for(let i=0;i<4;i++){
      const codes=await call('next',{revision});
      if(!Array.isArray(codes)||codes.length>32)throw Error('misses');
      if(codes.length){
        const found=[],absent=[];
        for(const code of codes){
          if(publicCode(code)!==code)throw Error('code');
          (await find(code)?found:absent).push(code)
        }
        await call('finish',{revision,found,absent})
      }
      if(codes.length<32){
        nextCheck=Date.now()+300000;
        return
      }
    }
  }
  function recheck(){
    if(active)return active;
    if(Date.now()<nextCheck)return Promise.resolve();
    nextCheck=Date.now()+10000;
    active=sweep().finally(()=>{active=null});
    return active
  }
  return {
    recheck,
    async report(value,reason){
      const code=publicCode(value);
      if(code&&reasons.has(reason))await call('report',{code,reason,revision})
    },
    async resolved(value){
      const code=publicCode(value);
      if(code)await call('resolved',{code})
    },
    async page(page=0){
      if(!Number.isSafeInteger(page)||page<0||page>100000)return {error:'invalid'};
      await recheck();
      const rows=await call('list',{page});
      return {items:rows.slice(0,20).map(({code,hits,day,reason})=>({code,hits,day,reason})),more:rows.length>20}
    }
  }
}
