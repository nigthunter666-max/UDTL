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
    for name in ('scenarios','before','guard','registry','after'):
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

    for name in ('boundary','boundary-check'):
        require(ask(O,load(name+'.inc'))==[],name)
        print('RPC registry serial',name,flush=True)
    for i,pack,rev,correct_first,abort in (
        (17,2,1,True,True),(18,2,1,True,False),
        (19,2,2,False,True),(20,3,4,False,False)):
        data=one(O,f'select lab.input({pack});')
        code=data['code'].zfill(14)
        data.update(code=code,revision=rev,request=f'{i:032x}')
        require(one(O,f"select lab.resolve('{code}');")['revision']==rev,'prepared revision')
        value=json.dumps(data,ensure_ascii=False).replace("'","''")
        save_sql=f"select public.udtl_xp57('save','{value}'::jsonb,true);"
        change_sql=f"select lab.advance('{code}',{rev});"
        uid=one(O,f'select to_json(lab.actor({i}));')
        def begin_tx(p,curator):
            role='lab_curator' if curator else 'authenticated'
            ask(p,f"begin; set local request.jwt.claim.sub='{uid}'; set local role {role};")
        begin_tx(A,correct_first)
        first_result=one(A,change_sql if correct_first else save_sql)
        require(first_result==rev+1 if correct_first else
                first_result['committed']['request']==data['request'],'holder operation')
        begin_tx(B,not correct_first)
        rejected=correct_first and not abort
        actor_pid=waiter if correct_first else holder
        with ThreadPoolExecutor(1) as pool:
            future=pool.submit(ask,B,save_sql if correct_first else change_sql,rejected)
            commit=False
            try:
                obs=poll(f"""select json_build_object('blockers',pg_blocking_pids(b.pid),
                    'holder',a.pid,'waiter',b.pid,'observer',pg_backend_pid(),'actor_pid',l.pid,
                    'actor_key',x.k::text,'xid',a.transactionid::text,'at',clock_timestamp())
                  from (select hashtextextended(lab.actor({i})::text,74) k) x
                  join pg_locks l on l.pid={actor_pid} and l.granted and l.locktype='advisory'
                   and l.mode='ExclusiveLock' and l.objsubid=1
                   and l.classid::bigint=((x.k>>32)&4294967295) and l.objid::bigint=(x.k&4294967295)
                   and l.database=(select oid from pg_database where datname=current_database())
                  join pg_locks a on a.pid={holder} and a.granted and a.locktype='transactionid'
                   and a.mode='ExclusiveLock'
                  join pg_locks b on b.pid={waiter} and not b.granted and b.locktype=a.locktype
                   and b.transactionid=a.transactionid and b.mode='ShareLock'
                  where a.pid=any(pg_blocking_pids(b.pid));""")
                require([obs[k] for k in ('holder','waiter','observer')]==pids
                        and obs['blockers']==[holder] and obs['actor_pid']==actor_pid,'registry lock')
                commit=not abort
            finally:
                ask(A,'commit;' if commit else 'rollback;')
            res=future.result(timeout=16)
        if rejected:
            ask(B,'rollback;')
            require(res.splitlines()[0].split('ERROR:',1)[-1].strip()=='revision_required',res)
        else:
            require(len(res)==1 and (res[0]['committed']['request']==data['request']
                    if correct_first else res[0]==rev+1),'waiter result')
            ask(B,'commit;')
        expected=int(correct_first==abort)
        revision=rev+int(not(correct_first and abort))
        counts=one(O,f"""select json_build_array(
          (select count(*) from udtl_private.entries21 where uid=u),
          (select count(*) from udtl_xp.ratings where account=u and first_ms>0),
          (select count(*) from udtl_xp.receipts where account=u and gtin='{code}'),
          (select count(*) from lab.results where account=u and result->>'code'='{code}'),
          (select rev from lab.pins where pack='{code}'),
          (select count(*) from lab.history where pack='{code}'))
          from (select lab.actor({i}) u) q;""")
        require(counts==[expected]*4+[revision,revision],str(counts))
        print('Decision race',i,obs,'correction first',correct_first,'A rollback',abort,counts,flush=True)
