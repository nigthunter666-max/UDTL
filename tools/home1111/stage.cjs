'use strict';
// A separate HTML snapshot for the design comparison. The production shell,
// its URL and its data sources stay untouched. stageHTML checks the finished
// snapshot for external connections, just like the normal sandbox.
module.exports=function homeSnapshot(source,read){
 const js=read('tools/home1111/home.js').toString();
 const css=read('tools/home1111/home.css').toString();
 function insert(key,value){
  if(source.split(key).length!==2)throw Error('Home preview hook changed: '+key.slice(0,40));
  source=source.replace(key,()=>value)
 }
 const version=source.match(/name="udtl-version" content="([\d.]+)"/)[1];
 insert('name="udtl-version" content="'+version+'"','name="udtl-version" content="1.10.11"');
 const title=source.match(/id="buildTag">Версия [^<]+/)[0];
 insert(title,'id="buildTag">Версия 1.10.11 · Новая главная');
 insert('<span>Рейтинг</span></button><button data-tab="1">','<span>Главная</span></button><button data-tab="1">');
 insert('<style id="appStyle" media="not all">','<style id="appStyle" media="not all">\n'+css+'\n');
 insert("return rankHeader(!personal&&me!=='preview'?", "if(!personal&&me!=='preview')return home1111.render(picks.rows,content);\n return rankHeader(!personal&&me!=='preview'?");
 insert('bindHomePicks(picks.rows);bindOverview100();',
  "if(main.querySelector('.h11'))home1111.bind(picks.rows);else bindHomePicks(picks.rows);bindOverview100();");
 insert("['categories','Категории'],['drinks','Напитки']", "['categories','Главная'],['drinks','Напитки']");
 insert("const block100={card:'Паспорт и цель дня',short:'Рейтинг по категориям',rail:'Подборки'};",
  "const block100={card:'Серия и цель дня',rail:'Подборки',short:'Рейтинг по категориям'};");
 insert("const pref100=key=>", "const pref100=key=>key==='blocks'?home1111.layoutKey():");
 insert('const order=Object.keys(block100);','const order=home1111.order();');
 insert('function rank(){',js+'\nconst home1111=createHome1111();\nfunction rank(){');
 return source
}
