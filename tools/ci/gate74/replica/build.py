"""Only on the disposable cluster, after Gate74B. No external inputs."""
import hashlib
from pathlib import Path
here=Path(__file__).resolve().parent
repo=here.parents[3]
def load(name):
    return (here/name).read_text()
def setup():
    original=(here.parent/'legacy.inc').read_text()
    if hashlib.sha256(original.encode()).hexdigest()!='c56b79c885f86fbcaae566b93f89cad1ab2af574c0690e73b001f5caaaaaa54d':
        raise ValueError('legacy DDL drift')
    # Reverse only the mappings proven by the body fingerprint.
    legacy=original.split('create function udtl_gate74.actor()')[0]+original[original.index('create function udtl_gate74.udtl_is_mod'):].split('do $$begin')[0]
    for name in ['people21','entries21']:
        legacy=legacy.replace('udtl_gate74.'+name,'udtl_private.'+name)
    legacy=legacy.replace('udtl_gate74.actor()','auth.uid()').replace('udtl_gate74.legacy(','public.udtl_tiers21(').replace('udtl_gate74.','public.')
    yield 'legacy',load('foundation.inc')+legacy+load('identity.inc')
    for tag in ('150000','150100','151800','151900','160000','160935','161500','170100','170200','170300','200100'):
        path,=(repo/'supabase/migrations').glob('202612'+tag+'00_*.sql')
        sql=path.read_text()
        if tag=='160935':
            sql=sql.removesuffix("select 'REVIEW_TIME_OK' as udtl_review_update;\n")
        if tag=='161500':
            sql='begin;\n'+sql+'\ncommit;'
        if tag=='200100':
            yield 'support',load('support.inc')
        yield path.name,sql
    yield 'fingerprints',load('preflight.inc')
    for name in ('scenarios','before','guard','after'):
        yield name,load(name+'.inc')

def integration(A,B,O,pids,ask,one,require,poll,expand):
    import json
    from concurrent.futures import ThreadPoolExecutor
    require(one(O,expand("select to_json(udtl_gate74.check_run('@REF@','@RUN@'));")) is True,'isolated target')
    ask(O,'set client_min_messages=warning;')
    for name,script in setup():
        require(ask(O,script)==[],name+' unexpected output')
        print('replica OK',name,flush=True)
    holder,waiter,observer=pids
    for i in range(11,17):
        rollback=i in (12,14)
        correction=i==16
        first=2 if i in (13,14) else 1
        second=1 if correction else 3-first
        uid=one(O,f'select to_json(lab.actor({i}));')
        def start(p,side):
            role='' if correction and side=='A' else 'set local role authenticated;'
            ask(p,f"""begin;
              set local application_name='gate74-{i}{side}';
              set local request.jwt.claim.sub='{uid}';
              {role}""")
        def save(pack,legacy=False):
            data=one(O,f'select lab.input({pack});')
            if legacy:
                del data['code'],data['revision']
            value=json.dumps(data,ensure_ascii=False).replace("'","''")
            if legacy:
                return f"select public.udtl_tiers21('save','{value}'::jsonb);"
            return f"select public.udtl_xp57('save','{value}'::jsonb,true);"
        expected='revision_required' if correction else 'exact_edit_required' if i==15 else 'identity_hold'
        start(A,'A')
        if correction:
            require(one(A,"update lab.pins set rev=2 where pack='04600494223013' and rev=1 returning rev;")==2,'revision')
        else:
            require('entries20' in one(A,save(first)),'A save')
        start(B,'B')
        stmt=save(second,i==15)
        with ThreadPoolExecutor(1) as pool:
            future=pool.submit(ask,B,stmt,not rollback)
            commit=False
            try:
                obs=poll(f"""select json_build_object('holder',a.pid,'waiter',b.pid,'observer',pg_backend_pid(),
                  'actor',x.k::text,'blockers',pg_blocking_pids(b.pid),'kind',a.locktype,'seen',clock_timestamp())
                from (select hashtextextended(lab.actor({i})::text,74) k) x
                join pg_locks a on a.pid={holder} and a.granted and a.mode='ExclusiveLock'
                join pg_locks b on b.pid={waiter} and not b.granted and b.locktype=a.locktype
                where a.pid=any(pg_blocking_pids(b.pid)) and
                (case when {str(correction)} then a.locktype='transactionid' and a.transactionid=b.transactionid
                  and b.mode='ShareLock' and exists(select from pg_locks l where l.pid=b.pid and l.granted
                  and l.locktype='advisory' and l.objsubid=1 and l.mode='ExclusiveLock'
                  and l.database=(select oid from pg_database where datname=current_database())
                  and l.classid::bigint=((x.k>>32)&4294967295) and l.objid::bigint=(x.k&4294967295))
                else a.locktype='advisory' and b.mode='ExclusiveLock' and a.database=b.database
                  and a.database=(select oid from pg_database where datname=current_database())
                  and a.objsubid=1 and b.objsubid=1 and a.classid=b.classid and a.objid=b.objid
                  and a.classid::bigint=((x.k>>32)&4294967295) and a.objid::bigint=(x.k&4294967295) end);""")
                require([obs[k] for k in ('holder','waiter','observer')]==pids and obs['blockers']==[holder],'blocker')
                commit=not rollback
            finally:
                ask(A,'commit;' if commit else 'rollback;')
            response=future.result(timeout=16)
        if rollback:
            require(len(response)==1 and 'entries20' in response[0],'B save')
            ask(B,'commit;')
        else:
            ask(B,'rollback;')
            require(response.splitlines()[0].split('ERROR:',1)[-1].strip()==expected,response)
        winner=second if rollback else first
        state=one(O,f"""select json_build_object(
          'entries',(select count(*) from udtl_private.entries21 where uid=u),
          'ratings',(select count(*) from udtl_xp.ratings where account=u),
          'receipts',(select count(*) from udtl_xp.receipts where account=u),
          'winner',(select count(*) from udtl_private.entries21 e join udtl_xp.ratings r
           on r.account=e.uid and r.photo_id=e.id::text join udtl_xp.receipts c using(account,category,drink)
           where e.uid=u and not e.hidden and e.title=data->>'name' and r.first_ms>0
             and c.gtin=lpad(data->>'code',14,'0')),
          'unused',(select count(*) from lab.delegation))
          from (select lab.actor({i}) u,lab.input({winner}) data) q;""")
        n=0 if correction else 1
        require(state==dict(entries=n,ratings=n,receipts=n,winner=n,unused=0),str(state))
        print('RPC',i,obs,'A commit',commit,'B','saved' if rollback else expected,state,flush=True)
