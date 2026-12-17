// Pure scoring tests, including the same event seen in different time zones.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const xp=vm.runInNewContext(fs.readFileSync(require.resolve('../experience.js'),'utf8')+';udtlXP');
const canonical=(cat,id)=>({cat,id});
const monday=Date.UTC(2027,1,22,9),day=86400000;
function item(id,cat,first,body='',flags={}){
 return {cat,d:{id},r:{at:Date.UTC(2031,1,1),xpMeta:{first,...flags},body}}
}
const calc=(rows,now=monday+day*2)=>xp.calculate(rows,now,canonical);
const thresholds=[0,40,100,180,270,370,480,600,740,900,1080,1280,1500,1740,2000,2280,2580,2900,3240,3600];
for(const [i,n] of thresholds.entries()){
 assert.equal(xp.levelStart(i+1),n);
 assert.equal(xp.levelAt(n).level,i+1);
 assert.equal(xp.levelAt(n).next,thresholds[i+1]??null);
 if(i)assert.equal(xp.levelAt(n-1).level,i)
}
assert.equal(xp.levelAt(25275).level,20);
const rows=[];
for(let i=0;i<3;i++){
 const cat=['Молоко','Соки','Какао'][i];
 for(let j=0;j<4;j++)rows.push(item(String(4*i+j),j===0||i!==1?cat:'Молоко',monday+i*day,'Отзыв'));
 const p=calc(rows,monday+i*day);
 assert.equal(p.xp,[240,575,1175][i]);
 assert.equal(p.tasks.streak,i+1);
 assert.equal(p.tasks.daily,4);
 assert.equal(p.tasks.weekly,4*(i+1));
 assert.equal(p.totals.daily,i+1)
}
assert.equal(calc(rows).totals.lucky,1);
assert.equal(calc(rows).totals.streaks,1);
assert.equal(calc(rows).totals.weekly,1);
const later=calc(rows,monday+8*day);
assert.equal(later.xp,1175);assert.equal(later.tasks.streak,0);assert.equal(later.tasks.weekly,0);
assert.equal(calc([...rows].reverse()).xp,1175);
assert.equal(calc(rows.map(v=>({...v,r:{...v.r,grade:'S',at:0}}))).xp,1175);
assert.equal(calc(rows.slice(0,9)).totals.weekly,0);
assert.equal(calc([item('1','Чай',monday,'С мятой',{own:true,added:true})]).xp,130);
assert.equal(calc([item('1','Какао',monday,'',{shared:true})]).xp,90);
assert.equal(calc([item('1','Чай',null,' ')]).xp,60);
assert.equal(calc([item('1','Чай',monday+50*day)]).totals.lucky,0);
const before=Date.UTC(2027,1,21,20,59,59,999);
const pair=[item('1','Вода',before),item('2','Вода',before+1)];
assert.equal(calc(pair,before+1).tasks.daily,1);assert.equal(calc(pair,before+1).tasks.weekly,1);
assert.equal(calc(pair,before+1).tasks.streak,2);
assert.equal(calc(Array.from({length:6},(_,i)=>item(String(i),'Вода',monday+day*i)),monday+day*6).totals.streaks,2);
const desc='у этого чая ярче аромат мяты и меньше сахара.';
const review=(id,other,body=desc,cat='Чай')=>item(id,cat,null,xp.comparePrefix(other)+body);
for(const [rows,n] of [
 [[review('А','Б'),review('Б','А')],1],[[review('А','Б'),review('Б','В'),review('В','А')],3],
 [[review('А','А')],0],[[review('А','Б')],0],[[review('А','Б','Очень!'),item('Б','Чай')],0],
 [[review('А','Б'),item('Б','Кофе')],0]
])assert.equal(calc(rows).totals.comparisons,n);
const fresh=review('А','Б');
const afterReset=xp.calculate([fresh],monday,canonical,[fresh,item('Б','Чай')]);
assert.equal(afterReset.totals.comparisons,1);
assert.equal(afterReset.totals.drinks,1);
console.log('PASS thresholds, 240 → 575 → 1175 XP, daily/weekly rollover, streaks, duplicates and pair comparisons');

// A receipt replaces a removed post without reconstructing the review text.
const kept=({cat,d,r})=>({cat,d,r:{xpMeta:r.xpMeta,retained:{reviewed:!!r.body,comparisonId:xp.comparison(r.body)?.name}}});
assert.deepEqual(calc(rows.map(kept)),calc(rows));
const mix=[item('А','Чай',monday,xp.comparePrefix('Б')+desc,{own:true,added:true,shared:true}),item('Б','Чай',monday)];
assert.deepEqual(calc(mix.map(kept)),calc(mix));
assert.deepEqual(calc([mix[0],kept(mix[1])]),calc(mix));
console.log('PASS retained review, category, calendar, media, social and comparison XP');

// Midnight in Moscow, 14 December 2026. A challenge is paid once per week.
const start=Date.UTC(2026,11,13,21);
const season=Array.from({length:4},(_,i)=>item(String(i),'Категория '+i,start+i*day));
assert.equal(xp.challenge(season,start+3*day-1).won,0);
assert.equal(xp.challenge([...season,...season],start+3*day).won,1);
assert.deepEqual(xp.challenge(season.map(kept),start+3*day),xp.challenge(season,start+3*day));
assert.equal(xp.challenge(season,start+7*day).count,0);
assert.equal(xp.challenge(season,start+7*day).streakDates.length,4);
const deep=Array.from({length:6},(_,i)=>item('d'+i,'Вода',start+7*day));
const repeat=item('another','Вода',start+7*day,'',{repeat:true});
assert.equal(xp.challenge([...season,...deep.slice(1),repeat],start+7*day).won,1);
assert.equal(xp.challenge([...season,...deep],start+7*day).won,2);
const varied=Array.from({length:4},(_,i)=>item('v'+i,'Соки',start+(14+i)*day));
assert.equal(xp.challenge([...season,...deep,...varied],start+18*day).won,3);
console.log('PASS three weekly challenges, Moscow rollover, retained XP, repeats and longest streak');

// Price every award on the day it was first earned, including retrospectively
// loaded credits. No rating edits, repeats or photo bonuses can stretch a run.
const run=Array.from({length:15},(_,i)=>item('d'+i,'Тест',start+day*i));
for(const [n,factor] of [[0,1],[1,1],[2,1],[3,1.5],[4,1.5],[5,1.5],[6,2],[8,2],[9,2.5],[11,2.5],[12,3],[15,3]]){
 const snapshot=calc(run.slice(0,n),start+day*Math.max(0,n-1));
 assert.equal(snapshot.tasks.factor,factor);
 if(n)assert.equal(snapshot.lastReward.drinks,20*factor);
 assert.equal(xp.reward('photos',factor),10);
 assert.equal(snapshot.xp,Object.keys(xp.rates).reduce((s,k)=>s+snapshot.totals[k]*xp.rates[k],0)+snapshot.boost)
}
const thirdDay=start+day*2;
const sameCategory=run.slice(0,3);
assert.equal(calc(sameCategory,thirdDay).xp,200); // 60 + 20 + 30 + 90
const extended=[...sameCategory,item('four','Тест',thirdDay,'Отзыв',{own:true,added:true,shared:true})];
const priced=calc(extended,thirdDay);
assert.equal(priced.xp,345); // 200 + (20 + 10 + 30 + 30) × 1.5 + 10
assert.equal(priced.lastReward.photos,10);
assert.equal(priced.lastReward.shared,45);
assert.equal(priced.lastReward.reviews,15);
assert.equal(priced.lastReward.added,45);
assert.equal(priced.lastReward.streaks,90);
assert.equal(calc(extended.map(kept),thirdDay).xp,priced.xp);
assert.equal(calc([...extended].reverse(),thirdDay).xp,priced.xp);
assert.equal(calc([...extended,extended.at(-1),repeat],thirdDay).xp,priced.xp);
assert.equal(calc(extended,thirdDay+day*2).tasks.factor,1);
assert.equal(calc(extended,thirdDay+day*2).xp,priced.xp);
assert.equal(calc([...extended,item('reset','Тест',thirdDay+day*2)],thirdDay+day*2).xp,priced.xp+20);
assert.equal(calc(run.slice(0,2),thirdDay-1).tasks.nextFactor,1);
assert.equal(calc(run.slice(0,2),thirdDay).tasks.nextFactor,1.5);
assert.equal(xp.calculate(extended,thirdDay,canonical,extended,[{at:thirdDay,points:50}]).xp,priced.xp+25);
const pairAtThird=[...sameCategory,item('cmp','Тест',thirdDay,xp.comparePrefix('d0')+desc)];
assert.equal(calc(pairAtThird,thirdDay).lastReward.comparisons,90);
assert.equal(calc([...sameCategory,item('bonus',xp.lucky(xp.day(thirdDay)),thirdDay)],thirdDay).lastReward.lucky,30);
assert.equal(calc(rows).lastReward.weekly,150);
assert.equal(calc(rows).lastReward.daily,120);
assert.equal(calc(rows).lastReward.categories,60);
assert.equal(calc(rows).lastReward.challenge,75);
const complete=[...season.slice(0,3),item('extra','Новое',thirdDay)];
assert.equal(calc(complete,thirdDay).lastReward.challenge,113);
console.log('PASS ×1 to ×3 for all non-photo credits, once per date, after reset and rounding');

// A skipped Moscow day consumes protection at midnight. The gap cannot
// earn rewards or advance the run, including if the previous month just ended.
{
 const start=Date.UTC(2027,0,28,21),stamp=xp.day(start);
 const activity=(offsets,t,first=stamp)=>xp.calculate(offsets.map((n,i)=>item('d'+i,'Тест',start+n*day)),start+t*day,canonical,undefined,[],first);
 const pending=activity([0,1],2);
 assert.equal(pending.activity.frozen.size,0);
 const skipped=activity([0,1],3);
 assert.equal(skipped.tasks.streak,2);
 assert.equal(skipped.tasks.daily,0);
 assert.equal(skipped.tasks.nextFactor,1.5);
 assert.equal(skipped.xp,pending.xp);
 assert.equal(skipped.activity.frozen.has(stamp+2),true);
 assert.equal(skipped.activity.remaining,3); // Jan 31 is covered from January.
 assert.equal(skipped.activity.protectedYesterday,true);
 assert.equal(activity([0,1],4).tasks.streak,2);
 assert.equal(activity([0,1],4).activity.remaining,2); // next date comes out of February
 assert.equal(activity([0,1],6).activity.remaining,0);
 assert.equal(activity([0,1],6).tasks.streak,2);
 assert.equal(activity([0,1],7).tasks.streak,0);
 const kept=activity([0,1,3,3,5],5);
 assert.equal(kept.tasks.streak,4);
 assert.equal(kept.activity.days.size,4);
 assert.equal(kept.activity.days.get(stamp+3).count,2);
 assert.equal(kept.activity.record,4);
 assert.equal(kept.activity.remaining,2);
 assert.equal(kept.activity.frozen.size,2);
 assert.equal(kept.totals.streaks,1);
 assert.equal(kept.lastReward.streaks,90);
 assert.equal(kept.quest.streakDates[2],start+3*day);
 const broken=activity([0,1,3,3,5,9],9);
 const spaced=activity([3,5,7,9,11],11);
 assert.equal(spaced.tasks.streak,1);
 assert.equal(spaced.activity.record,4);
 assert.equal(spaced.activity.frozen.size,3);
 assert.equal(spaced.activity.remaining,0);
 assert.equal(activity([3,4,5,9],9).tasks.streak,4);
 assert.equal(activity([3,4,5,9],9).totals.streaks,1);
 assert.equal(activity([3,4,5,10],10).tasks.streak,1);
 assert.equal(activity([3,4,5],41).activity.remaining,3); // dormant streak spends no March quota
 assert.equal(broken.tasks.streak,1);
 assert.equal(broken.activity.record,4);
 assert.equal(broken.xp,kept.xp+20);
 assert.equal(activity([0,1,3],3,stamp+3).tasks.streak,1); // no retroactive XP
 assert.equal(activity([],12).activity.frozen.size,0);
 assert.equal(activity([0],1).activity.record,1);
 assert.equal(activity([0,2,6,7],7).activity.record,4);
 assert.equal(activity([0,1,3],3).tasks.weekly,1);
 assert.equal(xp.month(xp.day(Date.UTC(2028,1,29,20,59))),xp.day(Date.UTC(2028,1,1)));
 console.log('PASS Moscow freeze, month switch, record, no retroactive credits, leap day');
}
