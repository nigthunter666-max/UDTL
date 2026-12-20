import assert from 'node:assert/strict';
import {inspect} from '../tools/progress-audit.mjs';
import {wardrobe,canWear,receipts} from '../supabase/functions/profile-style/styles.mjs';
import {rarity} from '../workshop/collector.mjs';
import {levelSummaries,publicProfile} from '../supabase/functions/community/levels.mjs';
const xp=globalThis.udtlXP,day=86400000,t0=Date.parse('2026-12-16T12:00Z');
const rows=Array.from({length:500},(_,i)=>({cat:'Энергетики',name:'Тест '+i,grade:'A',at:t0+i,
 author:'self',image:String(i+1),body:'Вкус',xpMeta:{first:t0+i}}));
const titleCases={
 rookie:['drinks',1],taster:['drinks',10],gourmet:['drinks',10],explorer:['drinks',50],critic:['drinks',25],
 master:['drinks',100],legend:['drinks',500],scout:['cats',4],photographer:['photos',10],resolute:['bestRun',30],
 champion:['weeks',1],monster:['monster',1],founder:['owner',1]
};
assert.deepEqual(Object.keys(wardrobe([],{}).title).sort(),Object.keys(titleCases).sort());
for(const [title,[key,goal]] of Object.entries(titleCases))for(const n of [goal-1,goal]){
 const input=key==='cats'?['Вода','Чай','Квас','Кофе'].slice(0,n).map((cat,i)=>({...rows[i],cat})):
  key==='drinks'?rows.slice(0,n):[];
 const proof={owner:key==='owner'&&!!n,receipts:key==='monster'&&n?['brand:Monster Energy']:[]};
 const records={[key]:n},args=[input,{},records];
 const gate=wardrobe(...args,proof).title[title];
 assert.equal(gate.earned,n===goal,title+' '+n);
 assert.equal(canWear({background:'level',frame:'level',title,badges:[]},...args,t0,proof),gate.earned,title)
}
assert(!wardrobe(rows.slice(0,25).map(r=>({...r,body:' '})),{}).title.critic.earned);
assert(!wardrobe([],{}, {},{serial:1}).title.founder.earned);
const duplicates=rows.slice(0,10).map((r,i)=>({...r,name:'Бёрн '+(i+1)*100+' мл'}));
assert(!wardrobe(duplicates,{}).title.taster.earned);
const brand='brand:Monster Energy';
for(const [n,tier] of [[500,0],[499,1],[200,1],[199,2],[50,2],[49,3],[10,3],[9,4]])
 assert.equal(rarity(brand,{total:1000,counts:{[brand]:n}}).tier,tier);
for(const n of [undefined,0,-1,'1',1.5,2])assert.equal(rarity(brand,{total:1,counts:{[brand]:n}}),null);
assert.equal(rarity(brand,{total:2000,counts:{[brand]:1}}).label,'<0,1% · 1 из 2000');

for(let i=0;i<14;i++)assert.equal(xp.multiplier(i),Math.min(3,1+.5*Math.floor(i/3)));
const at=t0+2*day,base=rows.slice(0,3).map((r,i)=>({...r,at:t0+i*day,xpMeta:{first:t0+i*day,own:i===2}}));
const snapshot={entries20:base,xpHistory:[],xpNow:at+1,xpBonus:125,photoCount:1,
 photoGrants:[{at,points:75}],otherGrants:[{at,points:50}],medalXP:25};
const id='123456789';
const expected=70+30+Math.round((30+60)*1.5)+10+75+75;
const levels=async s=>levelSummaries(['self',id],async()=>[{id,snapshot:s},{id:'self',snapshot:s}],async()=>({}));
const pair=await levels(snapshot);
assert.deepEqual(pair.levels.map(r=>r.xp),[expected,expected]);
assert.equal(publicProfile({id},{id,snapshot},{},{}).level,xp.levelAt(expected).level);
const retained={...base[0],reviewed:true};
const replay={...snapshot,entries20:[...base,{...base[0],image:'4',name:'Тест 0 500 мл'}],xpHistory:[retained,retained]};
assert.deepEqual((await levels(replay)).levels.map(r=>r.xp),[expected,expected]);
const records={photos:1,bestRun:3},proof={serial:1},stored=receipts(base,{},records,proof);
const sample={snapshot,records,proof,stored,board:{xp:expected},hasLinks:true};
assert.equal((await inspect([{...sample,revision:2}],{},1)).complete,false);
const clean=await inspect([{...sample,revision:2}],{},2);
assert.equal(clean.complete,true);
assert.equal(clean.badGrants+clean.wrongLevels+clean.wrongTitles+clean.boardDifferences,0);
assert.deepEqual(clean.missing,{});
const broken=await inspect([{...sample,board:{xp:1},snapshot:{...snapshot,photoGrants:[]},stored:[]}],null);
assert.equal(broken.complete,false);
assert.equal(broken.badGrants,1);assert.equal(broken.boardDifferences,1);
assert.equal(broken.missing.founder,1);
console.log('PASS 13 title gates, line rarity, XP multipliers, photo exclusions, replay, profiles and audit alarms')
