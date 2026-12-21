'use strict';
// A separate HTML snapshot for the design comparison. The production shell,
// its URL and its data sources stay untouched. stageHTML checks the finished
// snapshot for external connections, just like the normal sandbox.
module.exports=function homeSnapshot(source,read){
 const js=['const art1111=new Map(Object.entries('+read('tools/home1111/categories.json')+'));',
  require('./categories.cjs').toString(),read('tools/home1111/shelf.js'),read('tools/home1111/home.js')].join('\n');
 const css=read('tools/home1111/home.css').toString();
 function insert(key,value){
  if(source.split(key).length!==2)throw Error('Home preview hook changed: '+key.slice(0,40));
  source=source.replace(key,()=>value)
 }
 const version=source.match(/name="udtl-version" content="([\d.]+)"/)[1];
 insert('name="udtl-version" content="'+version+'"','name="udtl-version" content="1.10.11"');
 const title=source.match(/id="buildTag">Версия [^<]+/)[0];
 insert(title,'id="buildTag">Версия 1.10.11 · Новая главная');
 const homeButton=source.match(/<button data-tab="0"><svg[^]*?<span>Рейтинг<\/span><\/button>/)[0];
 insert(homeButton,`<button data-tab="0"><svg class="h11-house" viewBox="0 0 48 48" aria-hidden="true">
  <path d="M5 22 20.6 8.2q3.4-3 6.8 0L43 22M9 18.6V36q0 5 5 5h20q5 0 5-5V18.6"/>
  <path class="h11-drop" d="M24 19c-2 3-6 7.3-6 10a6 6 0 0 0 12 0c0-2.7-4-7-6-10Z"/>
 </svg><span>Главная</span></button>`);
 insert("el.src='data:image/jpeg;base64,'+data;",
  "el.src=(data.startsWith('UklGR')?'data:image/webp;base64,':'data:image/jpeg;base64,')+data;");
 insert('<style id="appStyle" media="not all">','<style id="appStyle" media="not all">\n'+css+'\n');
 insert("return rankHeader(!personal&&me!=='preview'?", "if(!personal&&me!=='preview')return home1111.render(picks.rows,content);\n return rankHeader(!personal&&me!=='preview'?");
 insert('bindHomePicks(picks.rows);bindOverview100();',
  "if(main.querySelector('.h11'))home1111.bind(picks.rows);else bindHomePicks(picks.rows);bindOverview100();");
 insert("['categories','Категории'],['drinks','Напитки']", "['categories','Главная'],['drinks','Напитки']");
 // The existing customizer takes its reset order from the label map.
 insert('layout100,pref100,block100,confirmPulse','layout100,pref100,block100:home1111.blocks(),confirmPulse');
 insert("const pref100=key=>", "const pref100=key=>key==='blocks'?home1111.layoutKey():");
 insert('const order=Object.keys(block100);','const order=home1111.order();');
 insert('function openLink(){',"function openLink(){if(location.hash==='#categories'&&me!=='preview')return home1111.gallery();");
 insert("$('from-picks').onclick=()=>{","$('from-picks').onclick=()=>{if(origin?.gallery)return origin.gallery();");
 insert("back('К рейтингу','id=\"from-picks\"')","back(origin?.gallery?'К подборкам':'К рейтингу','id=\"from-picks\"')");
 insert('function rank(){',js+'\nconst home1111=createHome1111();\nfunction rank(){');
 return source
}
