import {levelSummaries,publicProfile} from '../supabase/functions/community/levels.mjs';
import {receipts,wardrobe,canWear} from '../supabase/functions/profile-style/styles.mjs';

export async function inspect(samples,links,revision){
 const complete=!samples.some(s=>s.hasLinks&&(!links||s.revision!==revision));
 const result={accounts:samples.length,complete,entries:0,retained:0,untracked:0,boardDifferences:0,
  titlesChecked:0,brandReceipts:0,photos:0,badGrants:0,wrongLevels:0,wrongTitles:0,missing:{},historical:{},eligible:0,xp:0};
 const inc=(list,id)=>list[id]=(list[id]||0)+1;
 const all=samples.flatMap(({snapshot},i)=>snapshot.entries20.map(r=>({...r,author:'other',image:i+'-'+r.image,source:i})));
 for(const [i,s] of samples.entries()){
  const {snapshot,proof,records,stored,board}=s;
  const rows=all.map(r=>r.source===i?{...r,author:'self'}:r);
  const own=snapshot.entries20;
  result.entries+=own.length;result.retained+=snapshot.xpHistory.length;
  result.untracked+=own.filter(r=>!r.xpMeta&&Date.parse(r.at)>globalThis.udtlXP.resetAt).length;
  const [{xp}]=(await levelSummaries(['self'],async()=>[{id:'self',snapshot}],async()=>links||{})).levels;
  const profile=publicProfile({id:'public'},{id:'public',snapshot},links||{},null);
  if(profile.level!==globalThis.udtlXP.levelAt(xp).level||'xp' in profile||'snapshot' in profile)result.wrongLevels++;
  result.xp+=xp;
  if(xp!==board.xp)result.boardDifferences++;
  const {photoCount,photoGrants,medalXP,otherGrants,xpBonus}=snapshot;
  result.photos+=photoCount;
  if(photoGrants.length!==photoCount||photoCount!==records.photos||
   photoGrants.reduce((s,r)=>s+r.points,0)!==photoCount*50+medalXP||
   otherGrants.reduce((s,r)=>s+r.points,0)+photoCount*50+medalXP!==xpBonus)result.badGrants++;
  const expected=receipts(rows,links||{},records,proof);
  result.eligible+=expected.length;
  result.brandReceipts+=stored.filter(id=>id.startsWith('brand:')).length;
  for(const id of expected)if(!stored.includes(id))inc(result.missing,id);
  for(const id of stored)if(!expected.includes(id))inc(result.historical,id);
  for(const [title,gate] of Object.entries(wardrobe(rows,links||{},records,proof).title)){
   result.titlesChecked++;
   if(gate.earned!==canWear({title,background:'level',frame:'level',badges:[]},rows,links||{},records,snapshot.xpNow,proof))result.wrongTitles++
  }
 }
 return result
}

// For an operator-only check, pipe {rows:[{sample:...}],rules:{links,revision}}
// to stdin. Never write the individual audit inputs to logs or source control.
if(process.argv[1]&&import.meta.url===(await import('node:url')).pathToFileURL(process.argv[1]).href){
 try{
  let input='';
  for await(const part of process.stdin.setEncoding('utf8'))input+=part;
  const {rows,rules}=JSON.parse(input);
  const report=await inspect(rows.map(r=>r.sample),rules?.links,rules?.revision);
  console.log(JSON.stringify(report));
  if(!report.accounts||!report.complete||report.badGrants||report.boardDifferences||
     report.wrongLevels||report.wrongTitles||Object.keys(report.missing).length)process.exitCode=1
 }catch{
  console.error('Incomplete audit input');
  process.exitCode=1
 }
}
