// Input is the existing selection, already ranked and filtered for this user.
// Only effective ratings on distinct drinks count toward a personal favourite.
module.exports=function categoryPicks1111(rows,ratings,points){
 const groups=new Map();
 for(const row of rows){
  const name=row.d.cat;
  if(!groups.has(name))groups.set(name,{name,rows:[],seen:new Set(),total:0});
  groups.get(name).rows.push(row)
 }
 for(const {cat,d,r} of ratings){
  const group=groups.get(cat);
  if(!group||group.seen.has(d.id))continue;
  const score=points(r.grade);
  if(!(score>=0&&score<=100))continue;
  group.seen.add(d.id);
  group.total+=score
 }
 const list=Array.from(groups.values(),({name,rows,seen,total})=>{
  const count=seen.size;
  // Two neutral B votes soften small samples. Cap the quantity bonus so
  // a frequently rated but disliked category doesn't dominate the shelf.
  const score=(total+120)/(count+2)+2*Math.min(count,6);
  return {name,rows,count,score,qualified:count>=2&&total/count>=70}
 });
 // Stable ties retain the order of the best recommendation in each category.
 list.sort((a,b)=>b.qualified-a.qualified||b.score-a.score||b.count-a.count);
 if(list[0]?.qualified)list[0].favorite=true;
 return list
}
