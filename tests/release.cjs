// Exercise the gate without network calls, real pushes, or production secrets.
const assert = require('node:assert/strict');
const {execFileSync, spawnSync} = require('node:child_process');
const fs = require('node:fs');
const {verifyJobs, verifiedRun, release} = require('../tools/release.cjs');
const sha = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const run = {head_sha:sha, event:'push', head_branch:'staging', path:'.github/workflows/staging.yml',
 head_repository:{full_name:'nigthunter666-max/UDTL'}, status:'completed', conclusion:'success'};
assert.equal(verifiedRun([run],sha),run);
for (const invalid of [{head_sha:'0'.repeat(40)}, {event:'pull_request'}, {head_branch:'main'},
  {conclusion:'failure'}, {status:'queued'}, {head_repository:null},{path:'other.yml'}]) {
  assert.throws(()=>verifiedRun([{...run,...invalid}],sha));
}
assert.throws(()=>verifiedRun([{...run,conclusion:'failure'},run],sha));
assert.throws(()=>release('--publish',sha.slice(0,7)));
assert.throws(()=>release('--force',sha));
const jobs = ['app','community','database','levels','services'].map(s=>'test ('+s+')').concat('UDTL release gate')
 .map(name=>({name,status:'completed',conclusion:'success'}));
verifyJobs(jobs);
for (const job of jobs) {
  assert.throws(()=>verifyJobs(jobs.filter(j=>j!==job)));
  assert.throws(()=>verifyJobs(jobs.map(j=>j===job?{...j,conclusion:'skipped'}:j)));
}
const line = ref=>'HEAD '+sha+' refs/heads/'+ref+' '+sha+'\n';
const hook = (input,approval='')=>spawnSync('.githooks/pre-push',[],{
 input,env:{...process.env,UDTL_APPROVED_RELEASE:approval}}).status;
assert.equal(hook(line('staging')),0);
const both = line('main') + line('production');
assert.equal(hook(line('staging')+line('main')),1);
assert.equal(hook(line('production')),1);
assert.equal(hook(line('production').replace(sha,'0'.repeat(40))),1);
const approval = ['main','production'].map(r=>sha+':'+sha+':refs/heads/'+r).join('\n');
assert.equal(hook(both,approval),0);
assert.equal(hook(both,approval.replace(sha,'0'.repeat(40))),1);
const dir = '.github/workflows/';
for (const file of fs.readdirSync(dir).filter(name=>name.startsWith('deploy-'))) {
  const code = fs.readFileSync(dir+file,'utf8');
  assert.match(code,/on:\n  workflow_dispatch:/);
  assert.doesNotMatch(code,/^  (push|pull_request|schedule|workflow_run):/m);
  assert.ok(code.includes("github.ref == 'refs/heads/main' && inputs.confirm_sha == github.sha"));
  assert.match(code,/node tools\/verify-deploy\.cjs[\s\S]+secrets\.SUPABASE_ACCESS_TOKEN/);
}
const workflow = fs.readFileSync(dir+'staging.yml','utf8');
assert.doesNotMatch(workflow,/secrets\.|: write|supabase functions deploy/);
assert.match(workflow,/name: UDTL release gate/);
console.log('PASS release hook, exact revision, rejected checks and manual backend deployment');

{
 const {verifyTips}=require('../tools/release.cjs');
 const {stage}=require('../tools/stage.cjs');
 const base='b'.repeat(40),next='c'.repeat(40);
 const tips={main:base,production:base,staging:sha};
 const remote=Object.entries(tips).map(([name,id])=>id+'\trefs/heads/'+name).join('\n');
 verifyTips(remote,tips);
 for(const name of Object.keys(tips))assert.throws(()=>verifyTips(remote,{...tips,[name]:next}));
 let live=base,pushes=0;
 const mock=(command,...args)=>{
  if(command==='ls-remote')return live+'\trefs/heads/staging';
  if(command==='push'){
   assert.deepEqual(args,['origin',sha+':refs/heads/staging']);
   live=sha;pushes++;return ''
  }
  return {branch:'topic',status:'',remote:'https://github.com/nigthunter666-max/UDTL.git','rev-parse':sha,'merge-base':base}[command]
 };
 assert.equal(stage('--check',base,mock),sha);
 assert.equal(pushes,0);
 assert.equal(stage('--push',base,mock),sha);
 assert.throws(()=>stage('--push',base,mock),/изменилась/);
 assert.equal(pushes,1);
 const {withinBudget}=require('./performance.cjs');
 assert(withinBudget(50,65,17));
 assert(!withinBudget(50,115,17));
 assert(!withinBudget(50,NaN,17));
 assert.match(workflow,/group: .*github\.sha/);
 assert.match(workflow,/node tests\/performance\.cjs/);
 console.log('PASS stale staging and release tips, regression threshold')
}

// GitHub Pages checks out a branch. Only the exact successful checkout, bound
// to this deployment and verified live, can disambiguate stale event metadata.
{
 const {verifyCheckout,pagesRevision}=require('../tools/pages-revision.cjs');
 const repo='nigthunter666-max/UDTL',head='a'.repeat(40),old='b'.repeat(40);
 const link='https://github.com/'+repo+'/actions/runs/10/job/12';
 const build={commit:old,created_at:'2026-12-17T17:00:00Z',status:'built'};
 const inputs=()=>({
  'deployments?environment=github-pages&per_page=1':[{id:20,environment:'github-pages',ref:'main',sha:old}],
  'deployments/20/statuses':[{state:'success',log_url:link,environment_url:'https://nigthunter666-max.github.io/UDTL/'}],
  'actions/runs/10':{head_repository:{full_name:repo},head_sha:old,head_branch:'main',created_at:build.created_at,
   event:'dynamic',path:'dynamic/pages/pages-build-deployment',status:'completed',conclusion:'success',run_attempt:1},
  'actions/runs/10/jobs?filter=latest':{jobs:['build','deploy'].map((name,i)=>({name,id:11+i,head_sha:old,
   html_url:i===1?link:'',status:'completed',conclusion:'success'}))},
  'pages/builds/latest':{...build}
 });
 const prefix='build\tCheckout\t2026-12-17T17:00:05.001Z ';
 const log=()=>['  ref: main','[command]/usr/bin/git log -1 --format=%H',head].map(s=>prefix+s).join('\n');
 const files=['M\tsupabase/functions/udtl-notifications/worker.mjs','M\ttests/moderation-alerts.mjs'];
 function verify(change=()=>{},opts={}){
  const responses=inputs(),seen=[];
  change(responses);
  const actual=verifyCheckout({repo,head,files,build,api:key=>responses[key],log,compare:f=>seen.push(f),...opts});
  assert.deepEqual(seen,['index.html','manifest.webmanifest',...files.map(f=>f.slice(2))]);
  return actual
 }
 assert.equal(verify(),head);
 for(const change of [
  r=>r['deployments/20/statuses'][0].state='failure',
  r=>r['actions/runs/10'].path='other',
  r=>r['actions/runs/10'].created_at='2026-12-17T14:00:00Z',
  r=>r['actions/runs/10/jobs?filter=latest'].jobs[1].id=44,
  r=>r['actions/runs/10/jobs?filter=latest'].jobs[0].conclusion='failure',
  r=>r['pages/builds/latest'].status='building'
 ])assert.throws(()=>verify(change));
 for(const opts of [{log:()=>log().replace(head,old)},{log:()=>''},{log:()=>log()+'\n'+log()},
  {compare:()=>{throw Error('wrong bytes')}},{files:[]},{files:['M\tindex.html']},{files:['D\ttests/test.js']},
  {files:['M\ttests/../app.js']},{files:['M\ttools/release.cjs']}])assert.throws(()=>verify(undefined,opts));
 const normal={api:()=>build,heads:{main:old,production:old},source:'main'};
 assert.equal(pagesRevision(normal),old);
 assert.throws(()=>pagesRevision({...normal,api:()=>({...build,status:'failed'})}));
 console.log('PASS exact Pages checkout, deployment binding, changed files, rejected stale or partial evidence');
}
