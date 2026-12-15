// Only the moderator invokes this. No remote OCR, telemetry or automatic approvals.
import Tesseract from './ocr/tesseract.esm.min.js';
const base=new URL('./ocr/',import.meta.url).href;
export async function readPackage(photo,signal){
 const worker=await Tesseract.createWorker('rus+eng',1,{
   workerPath:base+'worker.min.js',workerBlobURL:false,
   corePath:base+'tesseract-core-lstm.wasm.js',langPath:base.slice(0,-1),
   errorHandler:()=>{}
 });
 const stop=()=>worker.terminate();
 try{
  signal.throwIfAborted();
  signal.addEventListener('abort',stop,{once:true});
  await worker.setParameters({tessedit_pageseg_mode:'11'});
  const {data}=await worker.recognize(photo);
  const title=data.text.split('\n').map(s=>s.trim()).filter(s=>/[а-яёa-z]{3}/i.test(s)).slice(0,4)
   .join(' ').replace(/\s+/gu,' ').slice(0,90);
  const rules=[
   [/безалкогольное пиво|alcohol.free beer/i,'Безалкогольное пиво'],
   [/энергетич|energy drink|adrenaline rush/i,'Энергетики'],
   [/лимонад|газированный напиток|кола|cola|lemonade/i,'Газированные напитки'],
   [/минеральная вода|питьевая вода|spring water/i,'Вода'],
   [/нектар|сок |juice/i,'Соки'],[/квас/i,'Квас'],[/кефир/i,'Кисломолочные напитки'],
   [/молоко|milk/i,'Молоко'],[/пиво|beer/i,'Пиво']
  ];
  return {title,cat:rules.find(([re])=>re.test(data.text))?.[1]}
 }finally{
  signal.removeEventListener('abort',stop);
  if(!signal.aborted)await worker.terminate()
 }
}
