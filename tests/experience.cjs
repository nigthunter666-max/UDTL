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
 assert.equal(p.xp,[240,500,900][i]);
 assert.equal(p.tasks.streak,i+1);
 assert.equal(p.tasks.daily,4);
 assert.equal(p.tasks.weekly,4*(i+1));
 assert.equal(p.totals.daily,i+1)
}
assert.equal(calc(rows).totals.lucky,1);
assert.equal(calc(rows).totals.streaks,1);
assert.equal(calc(rows).totals.weekly,1);
const later=calc(rows,monday+8*day);
assert.equal(later.xp,900);assert.equal(later.tasks.streak,0);assert.equal(later.tasks.weekly,0);
assert.equal(calc([...rows].reverse()).xp,900);
assert.equal(calc(rows.map(v=>({...v,r:{...v.r,grade:'S',at:0}}))).xp,900);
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
console.log('PASS thresholds, 240 → 500 → 900 XP, daily/weekly rollover, streaks, duplicates and pair comparisons');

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
