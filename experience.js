// Inputs are the unique current or retained ratings of ONE participant. Calendar
// rewards use the server's first-save time, never a mutable edit timestamp.
const udtlXP=(()=>{
 const thresholds=[0,40,100,180,270,370,480,600,740,900,1080,1280,1500,1740,2000,2280,2580,2900,3240,3600];
 const rates={drinks:20,reviews:10,categories:40,photos:10,added:30,comparisons:60,shared:30,lucky:20,daily:80,weekly:100,streaks:60,challenge:75};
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
 // Every award uses the run at its first confirmed day. Never multiply a
 // stored balance, count a second rating as a new day, or let edits move a day.
 const tiers=[1,1.5,2,2.5,3];
 const multiplier=run=>tiers[Math.min(tiers.length-1,Math.floor(run/goals.streaks))];
 const reward=(key,factor)=>Math.round(rates[key]*(key==='photos'?1:factor));
 // One date per protection, three per Moscow month. Skip an entire dormant
 // interval as soon as the first unprotected day breaks the run.
 const protections=3;
 const month=stamp=>Math.floor(new Date(stamp*86400000).setUTCDate(1)/86400000);
 function calendar(rows,now,freezeFrom){
  const today=day(now),current=week(today),weeks=new Map(),days=new Map();
  const events=[],seen=new Set();
  for(const {cat,d,r} of rows){
   const key=cat+':'+d.id;
   if(seen.has(key)||r.xpMeta?.repeat)continue;
   seen.add(key);
   const t=r.xpMeta?.first;
   const at=Number.isSafeInteger(t)&&t>0&&t<=now?t:0;
   events.push({cat,d,r,at})
  }
  events.sort((a,b)=>a.at-b.at);
  const streakDates=[],wonDays=[];
  const frozen=new Set(),used=new Map();
  const enabled=Number.isSafeInteger(freezeFrom)&&freezeFrom>0;
  let previous=null,run=0;
  function bridge(next){
   if(previous===null)return false;
   for(let gap=previous+1;gap<next;gap++){
    if(!enabled||gap<freezeFrom)return false;
    const m=month(gap),n=used.get(m)||0;
    if(n===protections)return false;
    used.set(m,n+1);
    frozen.add(gap)
   }
   return true
  }
  const task=w=>challenges[((w-challengeStart)%3+3)%3];
  function progress(w){
   const q=task(w),group=weeks.get(w);
   if(!group)return 0;
   return [group.cats.size,group.depth,group.days.size][challenges.indexOf(q)]
  }
  for(const event of events){
   if(!event.at)continue;
   const stamp=day(event.at),w=week(stamp);
   if(!days.has(stamp)){
    run=bridge(stamp)?run+1:1;
    previous=stamp;
    if(run>streakDates.length)streakDates.push(event.at);
    days.set(stamp,{run,count:0,factor:multiplier(run)})
   }
   const record=days.get(stamp);
   event.stamp=stamp;record.count++;
   if(!weeks.has(w))weeks.set(w,{cats:new Map(),days:new Set(),count:0,depth:0});
   const group=weeks.get(w),n=(group.cats.get(event.cat)||0)+1;
   group.cats.set(event.cat,n);group.depth=Math.max(group.depth,n);group.days.add(stamp);
   if(++group.count===goals.weekly)group.weekly=stamp;
   if(w>=challengeStart&&group.completed===undefined&&progress(w)>=task(w).goal){
    group.completed=stamp;wonDays.push(stamp)
   }
  }
  const streak=previous===today||bridge(today)?run:0;
  const activity={days,frozen,record:streakDates.length,enabled,remaining:enabled?protections-(used.get(month(today))||0):0,
   protectedYesterday:frozen.has(today-1)};
  const daily=days.get(today)?.count||0;
  const tasks={day:today,category:lucky(today),daily,weekly:weeks.get(current)?.count||0,streak,
   factor:multiplier(streak),nextFactor:multiplier(streak+Number(!daily))};
  const quest={...task(current),count:progress(current),won:wonDays.length,streakDates};
  return {events,days,weeks,wonDays,tasks,quest,activity}
 }
 function challenge(rows,now,freezeFrom){return calendar(rows,now,freezeFrom).quest}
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
 function calculate(rows,now,canonical,history=rows,grants=[],freezeFrom){
  const {events,days,weeks,wonDays,tasks,quest,activity}=calendar(rows,now,freezeFrom);
  const counts=new Map(),rated=new Set(),pairs=new Set();
  const totals=Object.fromEntries(Object.keys(rates).map(k=>[k,0]));
  const lastReward={};
  let xp=0,boost=0;
  const factor=stamp=>days.get(stamp)?.factor??1;
  function give(key,stamp){
   const points=reward(key,factor(stamp));
   totals[key]++;
   lastReward[key]=points;
   boost+=points-rates[key];xp+=points
  }
  totals.depth=0;
  for(const {cat,d} of history)rated.add(cat+':'+d.id);
  for(const {cat,d,r,stamp} of events){
   give('drinks',stamp);
   const n=(counts.get(cat)||0)+1;
   counts.set(cat,n);totals.depth=Math.max(totals.depth,n);
   if(n===1)give('categories',stamp);
   if(r.retained?.reviewed||r.body?.trim())give('reviews',stamp);
   if(r.xpMeta?.own===true)give('photos',stamp);
   if(r.xpMeta?.added===true)give('added',stamp);
   if(r.xpMeta?.shared===true)give('shared',stamp);
   if(stamp!==undefined&&lucky(stamp)===cat)give('lucky',stamp);
   const ref=r.retained?.comparisonId?{name:r.retained.comparisonId,length:20}:comparison(r.body);
   if(!ref||ref.length<20)continue;
   const other=canonical(cat,ref.name);
   if(other.cat!==cat||other.id===d.id||!rated.has(cat+':'+other.id))continue;
   const pair=JSON.stringify([cat,...[d.id,other.id].sort()]);
   if(!pairs.has(pair)){pairs.add(pair);give('comparisons',stamp)}
  }
  for(const [stamp,{count,run}] of days){
   if(count>=goals.daily)give('daily',stamp);
   if(run%goals.streaks===0)give('streaks',stamp)
  }
  for(const {weekly} of weeks.values())if(weekly!==undefined)give('weekly',weekly);
  for(const stamp of wonDays)give('challenge',stamp);
  // Only dated non-photo grants enter here. Their base is in xpBonus already.
  for(const {at,points} of grants){
   if(!Number.isSafeInteger(at)||at<=0||at>now||!Number.isSafeInteger(points)||points<=0)continue;
   const extra=Math.round(points*factor(day(at)))-points;
   xp+=extra;boost+=extra
  }
  return {totals,tasks,quest,activity,xp,boost,lastReward,dayFactors:new Map([...days].map(([d,r])=>[d,r.factor]))}
 }
 return {rates,goals,tiers,protections,reward,multiplier,challenge,levelStart,levelAt,calculate,comparison,comparePrefix,day,month,lucky}
})();
