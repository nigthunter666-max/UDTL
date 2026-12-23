// Extract a GTIN only. No link is ever followed, and no lot, serial or
// marking-code data is returned. This is format validation, not authentication.
const digits = value=>value.length>0&&!/[^0-9]/.test(value);
function validGTIN(code) {
  if(typeof code!=='string'||![8,12,13,14].includes(code.length)||!digits(code)||/^0+$/.test(code))return '';
  let sum=0;
  for(let i=0;i<code.length;i++)sum+=Number(code[code.length-1-i])*(i%2?3:1);
  return sum%10?'':code
}

// Numeric eight-digit payloads are EAN-8, not compressed UPC-E.
const GS='\x1d';
const qualifiers=new Map([['22',20],['10',20],['21',20],['235',28]]);
const fixed=new Map([['01',14],['11',6],['12',6],['13',6],['15',6],['16',6],['17',6],['20',2]]);
const variable=new Map([...qualifiers,['30',8],['37',8],['90',30],['240',30],['422',3]]);
for(let ai=91;ai<=99;ai++)variable.set(String(ai),90);
const fieldValid=(ai,value)=>{
  // AI 422 is numeric but not a predefined-length element string:
  // retain the separator before any following AI. Never expose its value.
  if(ai==='422')return value.length===3&&digits(value);
  if(fixed.has(ai)){
    const length=fixed.get(ai);
    if(value.length!==length||!digits(value))return false;
    if(length!==6)return true;
    // A zero day is valid for GS1 dates specified only to the month.
    const yy=Number(value.slice(0,2)),month=Number(value.slice(2,4)),day=Number(value.slice(4));
    return month>=1&&month<=12&&day<=[31,yy%4?28:29,31,30,31,30,31,31,30,31,30,31][month-1]
  }
  return variable.has(ai)&&value.length>0&&value.length<=variable.get(ai)&&
    (/^(?:30|37)$/.test(ai)?digits(value):!/[^\x21\x22\x25-\x3fA-Z_a-z]/.test(value))
};
function elementGTIN(text) {
  // Common trade-item fields, dates, lots, serials and GS1 internal-use
  // fields. Unknown or malformed fields fail closed, not a substring search.
  text=text.replace(/^\](?:d2|Q2|Q3)/,'');
  if(text.startsWith(GS))text=text.slice(1);
  const human=text.startsWith('(01)');
  if(!human&&!text.startsWith('01'))return '';
  let at=0,gtin='';
  const seen=new Set();
  while(at<text.length) {
    let ai,value;
    if(human){
      const token=/^\(([0-9]{2,4})\)/.exec(text.slice(at));
      if(!token)return '';
      ai=token[1];at+=token[0].length;
      const next=text.slice(at).search(/\([0-9]{2,4}\)/);
      value=next<0?text.slice(at):text.slice(at,at+next);
      at+=value.length
    }else{
      const prefix=text.slice(at,at+3);
      ai=prefix.length===3&&variable.has(prefix)?prefix:text.slice(at,at+2);
      at+=ai.length;
      if(fixed.has(ai)){
        value=text.slice(at,at+fixed.get(ai));at+=value.length;
      }else if(variable.has(ai)){
        const end=text.indexOf(GS,at);
        value=end<0?text.slice(at):text.slice(at,end);
        at+=value.length
      }else return '';
      if(text[at]===GS){
        at++;
        if(text[at]===GS)return ''
      }
    }
    if(seen.has(ai)||!fieldValid(ai,value))return '';
    seen.add(ai);
    if(ai==='01'){
      gtin=validGTIN(value);
      if(!gtin)return ''
    }
  }
  return gtin
}
function digitalLink(text) {
  // The host may belong to a brand, not only GS1: a syntactically valid
  // Digital Link is still merely a GTIN lookup input. Require HTTPS,
  // a clear uncompressed primary key, and ordered qualifiers.
  if(!/^https:\/\//i.test(text)||/[\x00-\x20\x7f\\]/.test(text))return '';
  const raw=/^https:\/\/([^/?#]+)(\/[^?#]*)?(?:\?([^#]*))?(?:#[^#]*)?$/i.exec(text);
  if(!raw||!raw[2])return '';
  try{
    const url=new URL(text);
    if(url.protocol!=='https:'||url.username||url.password||url.port||!url.hostname)return '';
    const parts=raw[2].slice(1).split('/');
    if(parts[parts.length-1]==='')parts.pop();
    const segments=parts.map(part=>decodeURIComponent(part));
    if(segments.some(part=>!part||part==='.'||part==='..'||/[\x00-\x20\x7f\\]/.test(part)))return '';
    // A numeric GTIN elsewhere in an advertisement is not a product key.
    const keys=segments.flatMap((part,i)=>part==='01'&&segments[i+1]?.length===14&&validGTIN(segments[i+1])?[i]:[]);
    if(keys.length!==1)return '';
    const start=keys[0];
    if(segments.slice(0,start).some(part=>part==='01'||part.includes('/')))return '';
    const gtin=segments[start+1];
    if(!gtin||gtin.length!==14||!validGTIN(gtin))return '';
    const suffix=segments.slice(start+2);
    if(suffix.length%2)return '';
    let order=-1;
    const sequence=['22','10','21'];
    for(let i=0;i<suffix.length;i+=2){
      const ai=suffix[i],value=suffix[i+1];
      if(!qualifiers.has(ai)||!fieldValid(ai,value))return '';
      if(ai==='235'){
        if(suffix.length!==2)return ''
      }else{
        const next=sequence.indexOf(ai);
        if(next<=order)return '';
        order=next
      }
    }
    // Query attributes are not product keys. Reject a second AI01 (also
    // when percent encoded), including the GS1 ';' parameter delimiter.
    if(raw[3])for(const entry of raw[3].split(/[&;]/)){
      const separator=entry.indexOf('=');
      const key=decodeURIComponent(separator<0?entry:entry.slice(0,separator));
      if(key==='01')return '';
      // Validate percent encoding without retaining the attribute.
      if(separator>=0)decodeURIComponent(entry.slice(separator+1))
    }
    return gtin
  }catch{return ''}
}

export function productCode(value) {
  if(typeof value!=='string'||value.length>2048)return '';
  const text=value.trim();
  return validGTIN(text)||(/^[A-Za-z][A-Za-z0-9+.-]*:/.test(text)?
    digitalLink(text):elementGTIN(text))
}
