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
   event.daily=record.count===goals.daily;
   event.weekly=group.count===goals.weekly;
   event.streak=record.count===1&&record.run%goals.streaks===0;
   if(w>=challengeStart&&group.completed===undefined&&progress(w)>=task(w).goal){
    group.completed=stamp;wonDays.push(stamp);event.challenge=true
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
 function calculate(rows,now,canonical,history=rows,grants=[],freezeFrom,changes=null){
  const {events,days,tasks,quest,activity}=calendar(rows,now,freezeFrom);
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
  for(const event of events){
   const {cat,d,r,stamp}=event;
   const start=xp;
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
   if(ref&&ref.length>=20){
    const other=canonical(cat,ref.name);
    const pair=JSON.stringify([cat,...[d.id,other.id].sort()]);
    if(other.cat===cat&&other.id!==d.id&&rated.has(cat+':'+other.id)&&!pairs.has(pair)){
     pairs.add(pair);give('comparisons',stamp)
    }
   }
   if(event.daily)give('daily',stamp);
   if(event.streak)give('streaks',stamp);
   if(event.weekly)give('weekly',stamp);
   if(event.challenge)give('challenge',stamp);
   if(changes)changes.push({at:firstTime(r),points:xp-start,image:r.image})
  }
  // Only dated non-photo grants enter here. Their base is in xpBonus already.
  for(const {at,points} of grants){
   if(!Number.isSafeInteger(at)||at<=0||at>now||!Number.isSafeInteger(points)||points<=0)continue;
   const extra=Math.round(points*factor(day(at)))-points;
   xp+=extra;boost+=extra;
   if(changes&&extra)changes.push({at,points:extra})
  }
  return {totals,tasks,quest,activity,xp,boost,lastReward,dayFactors:new Map([...days].map(([d,r])=>[d,r.factor]))}
 }
 // Resolve receipts and active ratings once, with the same rules in the
 // browser and on the server. No client-supplied XP totals are persisted.
 const resetAt=Date.parse('2026-12-15T00:11:57Z');
 function timestamp(value){
  const n=Number(value);
  return Number.isFinite(n)?n>=1e9&&n<1e11?n*1000:n:Date.parse(value)||0
 }
 function firstTime(r){
  if(r.xpMeta?.repeat)return 0;
  if(r.xpMeta==null)return timestamp(r.at);
  if(r.xpMeta.first===null)return timestamp(r.xpMeta.originalAt);
  return Number.isSafeInteger(r.xpMeta.first)?r.xpMeta.first:0
 }
 function receipts(facts,canonical,entry){
  const credits=new Map();
  for(const fact of facts){
   if(typeof fact?.name!=='string'||typeof fact.cat!=='string')continue;
   const {name,cat}=entry(fact),d=canonical(cat,name);
   const r={at:fact.at,xpMeta:fact.xpMeta,retained:{reviewed:fact.reviewed===true,comparisonId:fact.comparisonId}};
   credits.set(d.cat+':'+d.id,{cat:d.cat,d,r})
  }
  return credits
 }
 function balance(rows,credits,data,now,canonical,time=firstTime,trace=false){
  const history=[...credits.values(),...rows.filter(({cat,d,r})=>!r.xpMeta?.repeat&&!credits.has(cat+':'+d.id))];
  const eligible=history.filter(({r})=>{
   const at=time(r);
   return at>resetAt&&at<=8640000000000000
  });
  const bonus=Number.isSafeInteger(data.xpBonus)&&data.xpBonus>0?data.xpBonus:0;
  const photoCount=Number.isSafeInteger(data.photoCount)&&data.photoCount>0&&data.photoCount*50<=bonus?data.photoCount:0;
  const grants=Array.isArray(data.otherGrants)?data.otherGrants:[];
  const nonPhoto=bonus-photoCount*50-(data.medalXP||0);
  const dated=grants.every(g=>Number.isSafeInteger(g?.points)&&g.points>0)&&grants.reduce((s,g)=>s+g.points,0)===nonPhoto;
  const changes=trace?[]:null;
  const result=calculate(eligible,now,canonical,history,dated?grants:[],data.freezeFrom,changes);
  const xp=result.xp+bonus;
  const promotions=[];
  if(changes){
   // A private credit can change the running balance, but it can never
   // produce a public event or disclose a removed review.
   for(const g of [...grants,...(data.photoGrants||[])])changes.push({at:g.at,points:g.points});
   if(dated&&changes.every(c=>Number.isFinite(c.at)&&c.at>0)&&changes.reduce((n,c)=>n+c.points,0)===xp){
    let total=0;
    for(const {at,points,image} of changes.sort((a,b)=>a.at-b.at)){
     const before=levelAt(total).level;
     total+=points;
     const level=levelAt(total).level;
     if(image&&level>before)promotions.push({image,level,at})
    }
   }
  }
  return {...result,...levelAt(xp),xp,bonus,photoCount,promotions}
 }
 function packageName(label){
  const m=/^(.+?)\s+(\(?)(\d{1,5}(?:[.,]\d{1,3})?)\s*(мл|ml|л|l|cl|сл)(\)?)$/iu.exec(label.trim());
  if(!m||!!m[2]!==!!m[5]||!/[а-яёa-z]/iu.test(m[1])||/(?:\d\s*[xх×*]|[\/+.,-])$/iu.test(m[1]))return label;
  const ml=Number(m[3].replace(',','.'))*(/^(л|l)$/iu.test(m[4])?1000:/^(сл|cl)$/iu.test(m[4])?10:1);
  return ml>=10&&ml<=20000?m[1].trim():label
 }
 return {packageName,resetAt,timestamp,firstTime,receipts,balance,rates,goals,tiers,protections,reward,multiplier,challenge,levelStart,levelAt,calculate,comparison,comparePrefix,day,month,lucky}
})();

// The Edge worker loads the same classic script as the browser.
if(typeof document==='undefined')globalThis.udtlXP=udtlXP;
