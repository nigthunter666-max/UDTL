// Compare the candidate to an explicit base. Neither merge nor force-push.
'use strict';
const {execFileSync}=require('node:child_process');
const root=require('node:path').resolve(__dirname,'..');
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const ref='refs/heads/staging';
function stage(mode,base,run=git){
 if(!['--check','--push'].includes(mode)||!/^[0-9a-f]{40}$/.test(base))throw Error('Нужны --check или --push и полный SHA исходной staging.');
 const branch=run('branch','--show-current');
 if(!branch||['main','production'].includes(branch)||run('status','--porcelain'))throw Error('Нужна чистая рабочая ветка.');
 const url=run('remote','get-url','--push','--all','origin').replace(/\.git$/,'');
 if(!['https://github.com/nigthunter666-max/UDTL','git@github.com:nigthunter666-max/UDTL'].includes(url))throw Error('Проверь адрес origin.');
 const sha=run('rev-parse','HEAD');
 if(sha===base||run('merge-base',base,sha)!==base)throw Error('Кандидат должен продолжать проверенную исходную версию.');
 const tip=()=>run('ls-remote','--refs','origin',ref).split(/\s/)[0];
 if(tip()!==base)throw Error('Staging изменилась. Сверь изменения и проверь объединённую версию заново.');
 if(mode==='--push'){
  // Git rejects a competing, divergent push even after the initial check.
  run('push','origin',sha+':'+ref);
  if(tip()!==sha)throw Error('Ветка изменилась после отправки. Проверяй по SHA.')
 }
 return sha
}
module.exports={stage};
if(require.main===module){
 if(process.argv.length!==4)throw Error('node tools/stage.cjs --check|--push <base SHA>');
 console.log(stage(process.argv[2],process.argv[3]))
}
