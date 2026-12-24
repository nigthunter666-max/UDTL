"""Compose disposable stack files only. Never edits the checkout."""
import hashlib, pathlib, subprocess, sys, os
src=pathlib.Path(__file__).resolve().parent
base=src.parent/'local74'
def exact(p,h):
    b=p.read_bytes()
    if hashlib.sha256(b).hexdigest()!=h:raise RuntimeError('source drift')
    return b.decode()
def replace(s,a,b):
    if s.count(a)!=1:raise RuntimeError('anchor drift')
    return s.replace(a,b)
def stage(root):
    subprocess.run(['bash',base/'prepare.sh',root],check=True)
    f=root/'supabase/functions'
    text=exact(f/'publish-rating/index.ts','b15c0fef83ed3594d8e3675954a9ede7fb1f8b7a4293582aa3501a34cbaff160')
    (f/'publish-rating/core.ts').write_text(replace(text,'Deno.serve(publisher74());',''))
    d=f/'authority74'
    d.mkdir()
    (d/'index.ts').write_bytes((src/'index.ts').read_bytes())
    (d/'bridge74.mjs').write_text(exact(src/'bridge74.mjs','8bbe31bc4b1e96a247c5def28412cdea0a5b9adaa570e023c205c25300c8b56e'))
    with (root/'supabase/config.toml').open('a') as h:h.write('\n[functions.authority74]\nenabled=true\nverify_jwt=false\n')
    subprocess.run(['chmod','-R','a+rX',f],check=True)
if __name__=='__main__':
    run=exact(base/'run.sh','262fe312ce40965418c62df031a618d760015757152636320b5266c16daca55d')
    exact(base/'prepare.sh','3e806f371eca6dddb8b5df6f3fc62a36041fe7e6dd5d20f4bbd9cea5567cb192')
    exact(base/'smoke.py','625005b9b0eae889a944b9b449fc6b0ec36b35b2f38ea680590097b4d7c731a5')
    if len(sys.argv)==2:
        stage(pathlib.Path(sys.argv[1]).resolve(strict=True))
    elif len(sys.argv)==1 and os.getenv('CI')=='true' and os.getenv('RUNNER_ENVIRONMENT')=='github-hosted':
        run=replace(run,'bash "$src/prepare.sh"','python3 -IB "$src/../authseal74/stage.py"')
        run=replace(run,'timeout 480 python3','timeout 330 python3')
        run+='\ntimeout 150 python3 -IB "$src/../authseal74/probe.py" "$cli" "$net"\n'
        os.execve('/bin/bash',['bash','-c',run],dict(CI='true',PATH='/usr/local/bin:/usr/bin:/bin',RUNNER_TEMP=os.environ['RUNNER_TEMP']))
    else:raise RuntimeError('hosted local stack only')
