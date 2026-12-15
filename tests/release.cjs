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
