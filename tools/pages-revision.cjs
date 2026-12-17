'use strict';
// A Pages push may record the event SHA before the branch update, then check
// out the updated branch by name. Prove the exact deployed checkout. An old
// successful deployment alone, or even a matching index.html, is insufficient.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');

function verifyCheckout({api,build,repo,head,files,log,compare}){
 const [deployment]=api('deployments?environment=github-pages&per_page=1');
 assert.equal(deployment.environment,'github-pages');
 assert.equal(deployment.ref,'main');
 assert.equal(deployment.sha,build.commit);
 const [status]=api('deployments/'+deployment.id+'/statuses');
 assert.equal(status.state,'success');
 assert.equal(status.environment_url,'https://nigthunter666-max.github.io/UDTL/');
 const link='https://github.com/'+repo+'/actions/runs/';
 assert.ok(status.log_url.startsWith(link));
 const [,runId,jobId]=/^(\d+)\/job\/(\d+)$/.exec(status.log_url.slice(link.length));
 const run=api('actions/runs/'+runId);
 assert.equal(run.head_repository.full_name,repo);
 assert.equal(run.head_branch,'main');
 assert.equal(run.head_sha,build.commit);
 assert.equal(run.path,'dynamic/pages/pages-build-deployment');
 assert.equal(run.event,'dynamic');
 assert.equal(run.status,'completed');
 assert.equal(run.conclusion,'success');
 assert.equal(run.run_attempt,1);
 assert.ok(Math.abs(Date.parse(run.created_at)-Date.parse(build.created_at))<=10000);
 const {jobs}=api('actions/runs/'+runId+'/jobs?filter=latest');
 assert.ok(jobs.every(j=>j.status==='completed' && j.conclusion==='success' && j.head_sha===build.commit));
 assert.ok(jobs.some(j=>j.name==='deploy' && String(j.id)===jobId && j.html_url===status.log_url));
 const builds=jobs.filter(j=>j.name==='build');
 assert.equal(builds.length,1);
 const lines=log(runId,builds[0].id).split(/\r?\n/).filter(s=>s.startsWith('build\tCheckout\t'))
   .map(s=>s.replace(/^build\tCheckout\t[0-9T:.-]+Z /,''));
 assert.ok(lines.includes('  ref: main'));
 const marker='[command]/usr/bin/git log -1 --format=%H';
 assert.equal(lines.filter(line=>line===marker).length,1);
 assert.equal(lines[lines.indexOf(marker)+1],head,'Фактический коммит Pages отличается от main');
 // Only reconcile backend/test edits. Any site, workflow, tool or path
 // change, rename, addition or deletion still needs matching Pages metadata.
 assert.ok(files.length>0 && files.length<=20);
 for(const line of files)assert.match(line,/^M\t(?:supabase\/functions\/[\w-]+\/|tests\/)[\w-]+\.(?:mjs|cjs|js|ts)$/);
 for(const path of ['index.html','manifest.webmanifest',...files.map(line=>line.slice(2))])compare(path);
 const latest=api('pages/builds/latest');
 assert.equal(latest.status,'built');
 assert.equal(latest.commit,build.commit);
 assert.equal(latest.created_at,build.created_at);
 return head;
}

function pagesRevision({api,git,repo,heads,source}){
 const build=api('pages/builds/latest');
 assert.equal(build.status,'built','Текущая публикация Pages не подтверждена.');
 if(build.commit===heads[source])return build.commit;
 assert.equal(source,'main');
 assert.equal(heads.main,heads.production);
 const head=heads.main;
 assert.match(build.commit,/^[a-f0-9]{40}$/);
 git('merge-base','--is-ancestor',build.commit,head);
 const files=git('diff','--no-renames','--name-status',build.commit,head,'--').split('\n');
 const run=(cmd,args,encoding)=>execFileSync(cmd,args,{encoding,timeout:30000,maxBuffer:8*1024*1024});
 const log=(runId,job)=>run('gh',['run','view',runId,'--repo',repo,'--job',String(job),'--log'],'utf8');
 function compare(path){
   const url='https://nigthunter666-max.github.io/UDTL/'+path+'?check='+head;
   const body=run('curl',['-q','--fail','--silent','--show-error','--compressed','--max-time','15',url]);
   assert.ok(body.equals(run('git',['show',head+':'+path])),'Содержимое Pages не совпадает с main — '+path);
 }
 const sha=verifyCheckout({api,build,repo,head,files,log,compare});
 console.log('Pages — подтверждены checkout и содержимое',sha,'при событии',build.commit);
 return sha;
}
module.exports={pagesRevision,verifyCheckout};
