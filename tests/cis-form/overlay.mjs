// In-memory transformation of one pinned client. Never loaded by the application.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const sha=x=>createHash('sha256').update(x).digest('hex');
export function overlay(html,enabled=false){
 assert.equal(sha(html),'67a044901d9a870182df6895b81d32c26d8b227c6efb2f743aec7559fb822bf0');
 if(enabled!==true)return html;
 const raw=readFileSync(new URL('../cis74/drafts.json',import.meta.url));
 assert.equal(sha(raw),'4081ed1aa4d74fed9ab4d123a18e6123ca21e881b25fe570dbabf7e8b6c99c62');
 const list=JSON.parse(raw).map(({code,name,cat,size,status})=>{
  assert.equal(status,'draft_metadata_only');return {code,name,cat,size}
 });
 function edit(a,b){
  assert.equal(html.split(a).length,2,a);
  html=html.replace(a,()=>b)
 }
 edit("if(!record)record=await barcodeRequest(code,'product',signal);",`if(record===null){
  try{record=await barcodeRequest(code,'product',signal)}
  catch(err){
   if(err.message==='not_found')throw Object.assign(Error('not_found'),{missingPack74:code});
   throw err
  }
 }`);
 edit('const n=stop();controller=new AbortController();','const n=stop(),owner74=appData.accountId;controller=new AbortController();');
 edit('let localRow=selection?.cat?selection:undefined;',`let localRow=selection?.cat?selection:undefined,allowDraft74=null;`);
 edit('localRow=match??null;',`localRow=match??null;
    if(e.message==='not_found'&&e.missingPack74===code&&!selection&&
       website?.revision==='ec66406aee2b1b966f096123d4c0072f1a2b0587f390e9490bfa2c4c2f8c42e4'&&
       Array.isArray(website.matches)&&website.matches.length===1&&website.matches[0]===null){
     const owner=owner74;
     allowDraft74=()=>!!owner&&owner===appData.accountId&&active(n)&&!controller.signal.aborted
    }`);
 edit('requestDrink(dialog,code,info,lookup,e.message,undefined,localRow,e.scannedLabel)',`if(active(n)&&owner74===appData.accountId)requestDrink(dialog,code,info,lookup,e.message,undefined,localRow,e.scannedLabel,allowDraft74)`);
 edit('localRow,scanned){\n // A missing name',`localRow,scanned,allowDraft74){\n // A missing name`);
 edit('function proposalLabel(code,row,scanned){',`function metadata74(code){
 if(!/^[0-9]{13,14}$/.test(code)||barcodeValue(code)!==code)return;
 const id=proposalCode(code);
 const row=${JSON.stringify(list)}.find(item=>item.code===id);
 if(!row||!proposalLabel(code,row)||latestScans.some(s=>proposalCode(s.code)===id))return;
 const raw=drinkKey(row.cat,drinkId(row.cat,row.name));
 if(redirects.has(raw)||alternateIds.has(raw)||drinkById(all,row.cat,drinkId(row.cat,row.name)))return;
 return row
}
function proposalLabel(code,row,scanned){`);
 edit('let manual=!!resume;', `let manual=!!resume,offered74=false,confirmed74=null,verify74;
 const resumed74=resume?.metadata74Hold!==undefined;
 const marker74={code:proposalCode(code),account:actor,revision:'ec66406aee2b1b966f096123d4c0072f1a2b0587f390e9490bfa2c4c2f8c42e4'};
 // A persisted marker only adds a hold; it never proves user consent,
 // current catalogue identity, or a right to submit.
 const markerMatches74=()=>!!actor&&appData.accountId===actor&&
   resume?.metadata74Hold?.code===marker74.code&&
   resume?.metadata74Hold?.account===marker74.account&&
   resume?.metadata74Hold?.revision===marker74.revision&&
   barcodeValue(resume?.code)===resume?.code&&proposalCode(resume.code)===marker74.code;
 const fields74=()=>JSON.stringify([suggestion.value.trim(),category.value]);`);
 edit('cat:category.value,reason:resume?.reason}',`cat:category.value,reason:resume?.reason,
   ...(offered74?{metadata74Hold:marker74}:resumed74?{metadata74Hold:resume.metadata74Hold}:{})}`);
 edit('send.disabled=preparing||sending||!preview.value||!grade()||!body.value.trim()||body.value.length>1200',`send.disabled=preparing||sending||!preview.value||!grade()||!body.value.trim()||body.value.length>1200||
   (offered74&&(!manual||!suggestion.value.trim()||!category.value||!allowDraft74()))||
   (resumed74&&(!markerMatches74()||!suggestion.value.trim()||!category.value||confirmed74!==fields74()));
  if(verify74)verify74.disabled=!markerMatches74()||sending||!suggestion.value.trim()||!category.value`);
 edit(' if(!resume){\n  if(localRow!==undefined)',` if(!resume&&!scanned&&reason==='not_found'&&localRow===null&&allowDraft74?.()){
  const pick=metadata74(code);
  if(pick){
   offered74=true;
   const apply=document.createElement('button');
   apply.type='button';apply.className='secondary';
   apply.textContent='Совпадает с упаковкой — подставить';
   const entry=panel.querySelector('details');
   entry.open=true;
   source.textContent='Не подтверждено. '+pick.name+' · '+pick.cat+' · '+pick.size.replace('.',',')+'. Сверь с упаковкой или укажи название и категорию вручную. Нужно своё фото.';
   source.after(apply);
   const dismiss=()=>apply.remove();
   suggestion.addEventListener('input',dismiss);
   category.addEventListener('change',dismiss);
   apply.onclick=()=>{
    dismiss();
    if(!current()||!allowDraft74()||manual||sending||suggestion.value||category.value||
       panel.dataset.proposal!==clientId||proposalDrafts.get(proposalCode(code))?.queued||
       !metadata74(code))return;
    manual=true;suggestion.value=pick.name;category.value=pick.cat;
    source.textContent='По твоей сверке · '+pick.size.replace('.',',')+'. Данные и фото проверит модератор.';
    persist();compareProposal()
   }
  }
 }
 if(!resume){
  if(localRow!==undefined)`);
 edit("saved.textContent=resume.queued?'Заявка ожидает отправки.':'Данные заявки восстановлены.';\n  validate()",`saved.textContent=resume.queued?'Заявка ожидает отправки.':'Данные заявки восстановлены.';
  if(resumed74){
   panel.querySelector('details').open=true;
   source.textContent=markerMatches74()?'Данные черновика сохранены. Сверь название и категорию с упаковкой ещё раз.':
    'Не удалось сверить этот черновик с кодом и аккаунтом. Данные сохранены, отправка недоступна.';
   const verify=verify74=document.createElement('button');
   verify.type='button';verify.className='secondary';
   verify.textContent='Название и категория сверены';
   source.after(verify);
   verify.onclick=()=>{
    if(!current()||!markerMatches74()||sending||!suggestion.value.trim()||!category.value||
       panel.dataset.proposal!==clientId||proposalDrafts.get(proposalCode(code))?.queued)return;
    confirmed74=fields74();
    source.textContent='Данные сверены. Фото и отзыв проверит модератор.';
    persist()
   }
  }
  validate()`);
 return html
}
