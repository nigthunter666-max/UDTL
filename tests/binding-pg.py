"""Local-only test harness. No external endpoint, DSN or credentials."""
from pathlib import Path
import hashlib,subprocess,sys,uuid,json
import psycopg2
def require(ok,msg):
    if not ok:raise RuntimeError(msg)

def test(cs,db,policy,ordered):
    c=cs[0]
    def one(sql,params=()):
        c.execute(sql,params)
        return c.fetchone()[0]
    require(one("select current_setting('data_directory')=%s and inet_server_addr()='127.0.0.1' and current_setting('server_version_num')='170012'",(db,)),'not disposable')
    c.execute('begin')
    one('select lab.login(32)')
    require(one('select lab.map74(1,0,false)')==2,'map')
    c.execute('commit')
    c.execute('begin')
    one('select lab.login(32)')
    c.execute('set local role lab_curator')
    require(one("select lab.advance('04600494694202',1)")==2,'different revisions')
    c.execute('commit')
    def rpc(sql,args=(),ro=False,actor=4):
        c.execute('begin read only' if ro else 'begin')
        try:
            one('select lab.login(%s)',(actor,))
            c.execute('set local role authenticated')
            value=one(sql,args)
            c.execute('commit')
            return value
        except BaseException:
            c.execute('rollback')
            raise
    def read():
        # This is the only writer in this isolated fixture. Production needs one coherent read.
        snap=rpc('select trial.snapshot()',ro=True)
        bindings=[]
        for p,b in snap['packs'].items():
            original=one('select coalesce((select pack from lab.source where entry=%s and uid=lab.actor(4)),%s)',(b['own'],p))
            require(b['original']==original and b['originalRevision']==snap['packs'][original]['revision'],'snapshot origin')
            bindings.append(dict(b,pack=p,original=original,key='Энергетики:'+{2:'adrenalinerush',3:'adrenalinerushzerosugar'}[b['card']]))
        return dict(entries20=snap['entries'],reviewMap=dict(actor='account-4',protocol=1,bindings=bindings))
    def audit():
        return one("""select jsonb_build_array(lab.verify_head(lab.actor(4)),
          (select count(*) from lab.journal where account=lab.actor(4)),
          (select count(*) from udtl_xp.receipts where account=lab.actor(4)),
          (select count(*) from udtl_private.entries21 where uid=lab.actor(4)),
          (select first_ms from udtl_xp.ratings where account=lab.actor(4)),
          (select id from udtl_private.entries21 where uid=lab.actor(4)),
          (select title from udtl_private.entries21 where uid=lab.actor(4)))""")
    require(audit()[:4]==[0,0,0,0],'fresh')
    print('local-client',uuid.uuid4(),one('select pg_backend_pid()'),file=sys.stderr)
    def denied_direct(existing):
        before=audit()
        fields=dict(cat='Энергетики',name='Adrenaline Rush Оригинальный.',body='Обход',grade='B')
        full=dict(fields,request='c'*32,code='04600494223013',image=one('select udtl_gate74.jpeg()'))
        for fn,args,reason in [
            ('udtl_tiers21',fields,'mapped_writer_required' if existing else 'exact_edit_required'),
            ('udtl_xp57',fields,'mapped_writer_required' if existing else 'binding_required'),
            ('udtl_xp57',dict(full,revision=1),'identity_hold' if existing else 'mapped_writer_required'),
            *([] if existing else [('udtl_xp57',full,'revision_required')])]:
            for suffix in ([')',',true)'] if fn=='udtl_xp57' else [')']):
                try:
                    rpc("select public."+fn+"('save',%s::jsonb"+suffix,(json.dumps(args),))
                except psycopg2.Error as e:
                    expected='binding_required' if 'code' in args and suffix==')' else reason
                    require(e.diag.message_primary==expected,(fn,existing,expected,e.diag.message_primary))
                    print('denied',fn,'catalog' if suffix!=')' else 'default','edit' if existing else 'new',expected,file=sys.stderr)
                else:
                    raise RuntimeError('unfenced writer')
                require(audit()==before,'direct mutation')
    denied_direct(False)
    states=[]
    completed=[]
    with subprocess.Popen(['node',str(Path(__file__).with_name('binding-client.mjs'))],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as node:
        for line in node.stdout:
            arg=json.loads(line)
            if arg=='read':out=read()
            elif 'receipt' in arg:
                params=tuple(arg['receipt'][k] for k in ('version','pack','revision','expected','bodyVersion','request','grade','body'))
                saved=audit()
                result=rpc(receipt,params,ro=True)
                require((params,result) in completed and audit()==saved,'client read-only recovery')
                out=dict(committed=result,snapshot=read())
            else:
                try:
                    args=tuple(arg[k] for k in ('version','pack','revision','expected','bodyVersion','request','grade','body'))
                    write='select trial.put(%s,%s,%s,%s,%s,%s,%s,%s)'
                    receipt=write.replace('trial.put','trial.receipt74')
                    proof=rpc(write,args)
                    # Discard the transport result. Only a read-only receipt can restore the response.
                    saved=audit()
                    restored=rpc(receipt,args,ro=True)
                    require(restored==proof and proof["first"]==saved[4] and restored['entry']==saved[5] and restored['revision']==1
                        and restored['scanRevision']==(2 if arg['expected'] else 1),'receipt revision')
                    require(rpc(receipt,args,ro=True,actor=3) is None,'foreign')
                    try:
                        rpc(receipt,(*args[:-1],'Подмена'),ro=True)
                    except psycopg2.Error as e:
                        require(e.diag.message_primary=='request_conflict','fingerprint')
                    else:
                        raise RuntimeError('confused receipt')
                    require(rpc(write,args,ro=True)==dict(restored,replay=True) and audit()==saved,'replay')
                    completed.append((args,restored))
                    proof=restored
                    row=next(r for r in read()['entries20'] if r['image']==saved[5])
                    require(row['xpMeta']['first']==saved[4],'first date')
                    print('RESTORED',proof['revision'],proof['scanRevision'],row['at'],row['xpMeta']['first'],file=sys.stderr)
                    out=dict(committed=proof,snapshot=read())
                except psycopg2.Error as e:
                    if e.diag.message_primary not in ('stale_body','stale_map','not_current'):raise
                    out=dict(error=e.diag.message_primary)
                states.append(audit())
                print('SQL',arg['pack'],out.get('error','commit'),states[-1],file=sys.stderr)
            print(json.dumps(out),file=node.stdin,flush=True)
        require(node.wait(timeout=10)==0,'client')
    denied_direct(True)
    require(len(states)==3 and states[0][:4]==[70,1,1,1] and states[0][4]>0 and states[0][6]=='Adrenaline Rush Оригинальный.' and all(s==states[0] for s in states),'identity')
    require(one("select body='Правка через вторую упаковку' and grade='A' from udtl_private.entries21 where uid=lab.actor(4)"),'body')
    require(len(completed)==2,'both receipts')
    c.execute('begin')
    one('select lab.login(32)')
    c.execute('set local role lab_curator')
    require(one("select lab.advance('04600494694202',2)")==3,'revoke sibling')
    c.execute('commit')
    require('04600494694202' not in rpc('select trial.snapshot()',ro=True)['packs'],'held')
    for params,stored in completed:
        require(rpc(receipt,params,ro=True)==stored and audit()==states[0],'revoked replay')
    print('PASS read-only receipts unchanged after revocation',file=sys.stderr)
    print('PASS native initial + edit + stale refusal',file=sys.stderr)

if __name__=='__main__':
    repo=Path(sys.argv[1]).resolve()
    def git(*args):return subprocess.check_output(['git','-C',repo,*args]).decode().strip()
    proof_mode=git('rev-parse','HEAD')=='737905e72a42bdc88676c80555debd64630d5333'
    require(proof_mode and not git('status','--porcelain'),'exact disposable replica required')
    source=repo/'tools/ci/gate74/earned/load.py'
    require(hashlib.sha256(source.read_bytes()).hexdigest()=='f6fda350f9b686e6a341fc0a3418e760eb689b297a87803c8e3c8cd9c8c4936d','loader changed')
    # Replace the test callback only. Leave the exact DDL, startup, authentication and cleanup untouched.
    hook="exercise=runpy.run_path(str(here/('scoped.py' if scoped else 'routes.py' if routes else 'merge.py')))['test']"
    raw=source.read_text()
    require(raw.count(hook)==1,'callback')
    sys.argv=[str(source),sys.argv[2],'--scoped']
    exec(compile(raw.replace(hook,'exercise=fixture'),str(source),'exec'),dict(__file__=str(source),fixture=test))
