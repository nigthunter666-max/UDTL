// Inputs are the unique current or retained ratings of ONE participant. Calendar
// rewards use the server's first-save time, never a mutable edit timestamp.
const udtlXP=(()=>{
 const thresholds=[0,40,100,180,270,370,480,600,740,900,1080,1280,1500,1740,2000,2280,2580,2900,3240,3600];
 const rates={drinks:20,reviews:10,categories:40,photos:10,added:30,comparisons:60,shared:30,lucky:20,daily:80,weekly:100,streaks:60};
 const goals={daily:3,weekly:10,streaks:3};
 const rotation=['Газированные напитки','Чай','Соки','Кофе','Смузи','Вода','Молочные коктейли','Какао','Морсы','Квас'];
 const day=ms=>Math.floor((ms+3*3600000)/86400000); // Midnight in Moscow
 const week=d=>Math.floor((d+3)/7); // 1970-01-01 was a Thursday
 const lucky=d=>rotation[((d%rotation.length)+rotation.length)%rotation.length];
 // One extra challenge per Moscow week. Count only first saves. Deletion receipts
 // keep earned XP, and edits, retries and later weeks cannot double-pay it.
 const challengeStart=week(day(Date.UTC(2026,11,14)));
 const challenges=[
  {name:'Горизонты',goal:4,detail:'Оцени напитки из четырёх категорий'},
  {name:'В деталях',goal:6,detail:'Оцени шесть напитков в одной категории'},
  {name:'Ритм недели',goal:4,detail:'Оценивай напитки в четыре разных дня'}
 ];
 function challenge(rows,now){
  const current=week(day(now)),weeks=new Map(),stamps=new Map(),seen=new Set();
  for(const {cat,d,r} of rows){
   const t=r.xpMeta?.first;
   if(!Number.isSafeInteger(t)||t<=0||t>now||r.xpMeta.repeat)continue;
   const key=cat+':'+d.id;
   if(seen.has(key))continue;
   seen.add(key);
   const stamp=day(t),w=week(stamp);
   stamps.set(stamp,Math.min(t,stamps.get(stamp)??t));
   if(w<challengeStart)continue;
   if(!weeks.has(w))weeks.set(w,{cats:new Map(),days:new Set(),depth:0});
   const group=weeks.get(w),n=(group.cats.get(cat)||0)+1;
   group.cats.set(cat,n);group.depth=Math.max(group.depth,n);group.days.add(stamp)
  }
  function task(w){
   const i=((w-challengeStart)%3+3)%3,data=weeks.get(w);
   const count=data?[data.cats.size,data.depth,data.days.size][i]:0;
   return {...challenges[i],count}
  }
  const streakDates=[];
  let previous=null,run=0,won=0;
  for(const [stamp,at] of [...stamps].sort((a,b)=>a[0]-b[0])){
   run=previous===stamp-1?run+1:1;
   if(run>streakDates.length)streakDates.push(at);
   previous=stamp
  }
  for(const w of weeks.keys()){
   const q=task(w);
   if(q.count>=q.goal)won++
  }
  return {...task(current),won,streakDates}
 }
 const levelStart=n=>thresholds[n-1];
 function levelAt(xp){
  let level=1;
  while(level<thresholds.length&&xp>=thresholds[level])level++;
  return {level,start:levelStart(level),next:levelStart(level+1)??null}
 }
 const comparePrefix=name=>'По сравнению с «'+name.replace(/[«»]/g,'"')+'» ';
 function comparison(text){
  const found=/^По сравнению с «([^»]{1,100})»\s+([\s\S]*)$/u.exec(text);
  return found?{name:found[1],length:(found[2].match(/\p{L}/gu)||[]).length}:null
 }
 function calculate(rows,now,canonical,history=rows){
  const today=day(now),counts=new Map(),days=new Map(),weeks=new Map(),rated=new Set(),pairs=new Set();
  const totals=Object.fromEntries(Object.keys(rates).map(k=>[k,0]));
  totals.depth=0;
  // The comparison may reference an older drink. Only a new review earns XP.
  for(const {cat,d} of history)rated.add(cat+':'+d.id);
  for(const {cat,r} of rows){
   totals.drinks++;
   const n=(counts.get(cat)||0)+1;
   counts.set(cat,n);totals.depth=Math.max(totals.depth,n);
   if(r.retained?.reviewed||r.body?.trim())totals.reviews++;
   const meta=r.xpMeta;
   if(meta?.own===true)totals.photos++;
   if(meta?.added===true)totals.added++;
   if(meta?.shared===true)totals.shared++;
   if(!Number.isSafeInteger(meta?.first)||meta.first<=0||meta.first>now)continue;
   const stamp=day(meta.first),w=week(stamp);
   if(lucky(stamp)===cat)totals.lucky++;
   days.set(stamp,(days.get(stamp)||0)+1);
   weeks.set(w,(weeks.get(w)||0)+1)
  }
  totals.categories=counts.size;
  for(const {cat,d,r} of rows){
   const ref=r.retained?.comparisonId?{name:r.retained.comparisonId,length:20}:comparison(r.body);
   if(!ref||ref.length<20)continue;
   const other=canonical(cat,ref.name);
   if(other.cat!==cat||other.id===d.id||!rated.has(cat+':'+other.id))continue;
   pairs.add(JSON.stringify([cat,...[d.id,other.id].sort()]))
  }
  totals.comparisons=pairs.size;
  let previous=null,run=0;
  for(const stamp of [...days.keys()].sort((a,b)=>a-b)){
   if(days.get(stamp)>=goals.daily)totals.daily++;
   run=previous===stamp-1?run+1:1;
   if(run%goals.streaks===0)totals.streaks++;
   previous=stamp
  }
  for(const count of weeks.values())if(count>=goals.weekly)totals.weekly++;
  const streak=previous===null||previous<today-1?0:run;
  const tasks={day:today,category:lucky(today),daily:days.get(today)||0,weekly:weeks.get(week(today))||0,streak};
  const xp=Object.keys(rates).reduce((sum,k)=>sum+totals[k]*rates[k],0);
  return {totals,tasks,xp}
 }
 return {rates,goals,challenge,levelStart,levelAt,calculate,comparison,comparePrefix,day,lucky}
})();
