// Read-only check for the manual Edge Function and migration workflows.
const {verifyJobs, verifiedRun, api} = require('./release.cjs');
const assert = require('node:assert/strict');
const sha = process.env.GITHUB_SHA;
assert.equal(process.env.GITHUB_REPOSITORY,'nigthunter666-max/UDTL');
assert.equal(process.env.GITHUB_EVENT_NAME,'workflow_dispatch');
assert.equal(process.env.GITHUB_REF,'refs/heads/main');
assert.match(sha,/^[a-f0-9]{40}$/);
const {workflow_runs} = api('actions/runs?branch=staging&event=push&head_sha='+sha);
const run = verifiedRun(workflow_runs, sha);
verifyJobs(api('actions/runs/'+run.id+'/jobs?filter=latest').jobs);
for (const ref of ['main','production']) {
  assert.equal(api('git/ref/heads/'+ref).object.sha,sha,'Release branch changed: '+ref);
}
console.log('Verified release',sha);
