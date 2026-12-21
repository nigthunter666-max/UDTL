// No deployments from a development push. Promote one reviewed commit without rebuilding.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const repo = 'nigthunter666-max/UDTL';
const branches = ['main', 'production'];
const git = (...args) => execFileSync('git', args, {cwd:root, encoding:'utf8'}).trim();
const api = route => JSON.parse(execFileSync('gh', ['api', '--hostname', 'github.com', 'repos/'+repo+'/'+route],
  {cwd:root, encoding:'utf8', maxBuffer:4*1024*1024}));
function requireState(ok, message) {
  if (!ok) throw Error(message);
}

function verifiedRun(runs, sha) {
  const run = runs.find(x => x.head_sha === sha && x.event === 'push' && x.head_branch === 'staging' &&
    x.path === '.github/workflows/staging.yml' && x.head_repository?.full_name === repo);
  requireState(run?.status === 'completed' && run.conclusion === 'success', 'Нет успешной проверки staging для этой версии.');
  return run;
}

function verifyJobs(jobs) {
  for (const name of ['test (app)', 'test (community)', 'test (database)', 'test (levels)', 'test (services)', 'UDTL release gate']) {
    requireState(jobs.some(j => j.name === name && j.status === 'completed' && j.conclusion === 'success'),
      'Проверка не пройдена — '+name);
  }
}

function verifyTips(lines,expected){
  const current=new Map(lines.split('\n').map(line=>line.split(/\s+/).reverse()));
  for(const [name,sha] of Object.entries(expected)){
    requireState(current.get('refs/heads/'+name)===sha,'Ветка '+name+' изменилась во время проверки. Выпуск остановлен.');
  }
}

function release(mode, sha, ...extra) {
  requireState(['--check','--publish'].includes(mode) && /^[a-f0-9]{40}$/.test(sha) && !extra.length,
    'Укажи node tools/release.cjs --check <полный SHA> или --publish <полный SHA>.');
  requireState((mode==='--check'||git('branch','--show-current') === 'staging') && git('rev-parse','HEAD') === sha && !git('status','--porcelain'),
    'Нужна чистая рабочая копия staging на указанном коммите.');
  for (const option of [[],['--push']]) {
    const remote = git('remote','get-url',...option,'--all','origin').replace(/\.git$/, '');
    requireState(['https://github.com/'+repo, 'git@github.com:'+repo].includes(remote), 'Проверь адрес origin.');
  }
  const hook = path.resolve(root, git('rev-parse','--git-path','hooks/pre-push'));
  fs.accessSync(hook, fs.constants.X_OK);
  requireState(fs.readFileSync(hook).equals(fs.readFileSync(path.join(root,'.githooks/pre-push'))),
    'Установи актуальную защиту .githooks/pre-push согласно RELEASE.md.');
  git('fetch','--no-tags','origin', ...['staging', ...branches].map(b=>'refs/heads/'+b+':refs/remotes/origin/'+b));
  requireState(git('rev-parse','origin/staging') === sha, 'Ветка staging изменилась.');
  const heads = Object.fromEntries(branches.map(b => [b,git('rev-parse','origin/'+b)]));
  for (const head of Object.values(heads)) git('merge-base','--is-ancestor',head,sha);
  const pages = api('pages');
  const source = pages.source?.branch;
  requireState(pages.build_type === 'legacy' && pages.source?.path === '/' && branches.includes(source),
    'Источник Pages изменён. Проверь порядок публикации.');
  const deployed = require('./pages-revision.cjs').pagesRevision({api,git,repo,heads,source});
  requireState(deployed === heads[source], 'Текущая публикация Pages не подтверждена.');
  const {workflow_runs} = api('actions/runs?branch=staging&event=push&head_sha='+sha);
  const run = verifiedRun(workflow_runs, sha);
  verifyJobs(api('actions/runs/'+run.id+'/jobs?filter=latest').jobs);
  const backend = git('diff','--name-only',heads[source],sha,'--','supabase','*.sql');
  // The checks above can outlive a parallel staging push. Re-read all tips
  // immediately before promotion. The hook also checks each release ref.
  verifyTips(git('ls-remote','--refs','origin','refs/heads/staging',...branches.map(b=>'refs/heads/'+b)),{staging:sha,...heads});
  console.log('Pages ('+source+')',deployed,'→',sha);
  console.log('Проверки пройдены.',run.html_url);
  if (backend) console.log('Изменения сервера требуют отдельной проверки совместимости и ручного развёртывания.\n'+backend);
  if (mode === '--check') return console.log('Только проверка. Ветки выпуска не изменялись.');
  // The hook matches both the proposed revision and each expected old remote tip.
  const approval = branches.map(b => sha+':'+heads[b]+':refs/heads/'+b).join('\n');
  execFileSync('git',['push','--atomic','origin',...branches.map(b => sha+':refs/heads/'+b)],
    {cwd:root, env:{...process.env, UDTL_APPROVED_RELEASE:approval}, stdio:'inherit'});
  console.log('Ветки обновлены. Проверь завершение сборки Pages и версию на сайте.');
}
module.exports = {verifiedRun,verifyJobs,verifyTips,release,api};
if (require.main === module) {
  try { release(...process.argv.slice(2)) }
  catch(e) { console.error('UDTL — выпуск остановлен.',e.message); process.exitCode = 1 }
}
