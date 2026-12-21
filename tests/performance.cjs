// Relative budgets run in one browser on local fixtures; never time a production request.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const {openPage,tea}=require('./ratings.cjs');
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
function withinBudget(before,after,extra){
 return Number.isFinite(before)&&before>0&&Number.isFinite(after)&&after>0&&after<=before*1.4+extra
}
async function sample(browser,baseline){
 const rows=Array.from({length:160},(_,i)=>({...tea,grade:'C',name:'Чай «Лесные ягоды» '+i,
  image:String(i).padStart(36,'0'),at:200-i,body:''}));
 const {page,errors,tab}=await openPage(browser,390,rows);
 try{
  // Both builds run with the same intercepted assets and the same synthetic account.
  if(baseline)await page.route('https://udtl.test/index.html',r=>r.fulfill({body:baseline,contentType:'text/html'}));
  await page.goto('https://udtl.test/index.html');
  await page.locator('#launch').waitFor({state:'detached'});
  await tab(1);await page.waitForTimeout(320);
  const values=await page.evaluate(async check=>{
   const frame=()=>new Promise(r=>requestAnimationFrame(r)),delay=n=>new Promise(r=>setTimeout(r,n));
   const click=async selector=>{
    const button=document.querySelector(selector);
    const start=performance.now();button.click();
    await frame();await frame();
    const ms=performance.now()-start;
    await delay(285);return ms
   };
   const board=[],card=[],frames=[];
   for(let n=0;n<6;n++){
    const list=await click('.collection');
    if(document.querySelectorAll('.tile').length!==160)throw Error('Missing rows');
    const item=await click('.tile');
    if(!document.querySelector('.drink')||check&&document.querySelector('.comparison'))throw Error('Unexpected mobile comparison');
    if(n){board.push(list);card.push(item)}
    await click('#to-board');
    if(n===5)break;
    await click('#to-lists')
   }
   const main=document.querySelector('main'),end=main.scrollHeight-main.clientHeight;
   let t=await frame();
   for(let i=1;i<=80;i++){
    main.scrollTop=end*i/80;
    const now=await frame();frames.push(now-t);t=now
   }
   return {card,board,frames}
  },!baseline);
  if(!baseline){
   await page.waitForFunction(()=>Array.from(document.querySelectorAll('.tile img')).at(-1).naturalWidth>0);
   await page.locator('.tile').last().evaluate(b=>b.click());
   await page.setViewportSize({width:1120,height:800});
   await page.waitForSelector('.comparison [aria-current]');
   await page.setViewportSize({width:390,height:760});
   await page.locator('.comparison').waitFor({state:'detached'});
   assert(await page.locator('.drink').isVisible())
  }
  assert.deepEqual(errors,[]);
  return {card:median(values.card),board:median(values.board),scroll95:values.frames.sort((a,b)=>a-b)[75]}
 }finally{await page.close()}
}
async function main(){
 const parent=process.env.UDTL_PERF_BASE||'HEAD^';
 assert(parent==='HEAD^'||/^[a-f0-9]{40}$/.test(parent));
 const previous=execFileSync('git',['show',parent+':index.html'],{encoding:'utf8',maxBuffer:12*1024*1024});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
  const a=await sample(browser,previous),b=await sample(browser);
  const lines=['### UDTL · Performance (ms)','| Metric | Base | Candidate | Limit |','|---|---:|---:|---:|'];
  const failed=[];
  // One frame of jitter for a card and two for a large list / tail latency.
  for(const [id,extra] of Object.entries({card:17,board:34,scroll95:34})){
   const limit=a[id]*1.4+extra;
   lines.push('| '+[id,a[id].toFixed(1),b[id].toFixed(1),limit.toFixed(1)].join(' | ')+' |');
   if(!withinBudget(a[id],b[id],extra))failed.push(id)
  }
  console.log(lines.join('\n'));
  if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
  assert.deepEqual(failed,[],'Performance budget exceeded: '+failed.join(', '))
 }finally{await browser.close()}
}
module.exports={withinBudget};
if(require.main===module)main().catch(e=>{console.error(e);process.exit(1)})
