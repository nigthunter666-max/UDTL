"""Only the private Unix socket created by review-gate.sh. No connection string."""
import hashlib, json, os, re, subprocess, sys, time, uuid
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

def require(test, reason):
    if not test:
        raise RuntimeError(reason)

def run(psql, sock, output):
    require(re.fullmatch('/tmp/gtin74[.][A-Za-z0-9]{8}',sock), 'socket path')
    root = Path(sock)
    require(root.resolve()==root and root.stat().st_uid==os.getuid() and
            root.stat().st_mode & 0o077 == 0 and (root/'.s.PGSQL.54741').is_socket(), 'private socket')
    nonce = str(uuid.uuid4())
    def expand(s):
        return s.replace('@REF@','local74').replace('@RUN@',nonce).replace('@DATA@',sock+'/db')
    def sql(name):
        return expand(Path(name+'.inc').read_text())
    def rows(name,n=0):
        return 'select row_to_json(q) from ('+sql(name).strip().rstrip(';').replace('@N@',str(n))+') q;'
    db=[]
    def connect():
        p=subprocess.Popen(['/usr/bin/stdbuf','-oL',psql,'-X','-qAtw','-v','ON_ERROR_STOP=1','-h',sock,'-p','54741','-U','postgres','-d','postgres'],
            env={'PATH':'/usr/bin:/bin','LC_ALL':'C','PGCLIENTENCODING':'UTF8','PGCONNECT_TIMEOUT':'3'},
            stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf8')
        db.append(p)
        return p
    def ask(p,stmt,abort=False):
        tag=uuid.uuid4().hex
        p.stdin.write(('\\set ON_ERROR_STOP off\n' if abort else '')+stmt+'\n\\echo '+tag+' :SQLSTATE\n\\set ON_ERROR_STOP on\n')
        p.stdin.flush()
        out=[]
        for line in p.stdout:
            if line.startswith(tag+' '):
                require(line.strip().split()[1]==('P0001' if abort else '00000'),str(out))
                return '\n'.join(out) if abort else [json.loads(x) for x in out]
            out.append(line.rstrip())
        raise RuntimeError('psql exited: '+str(out[-5:]))
    def one(p,stmt):
        result=ask(p,stmt)
        require(len(result)==1,'expected one row: '+str(result))
        return result[0]
    try:
        A,B,O=[connect() for _ in range(3)]
        pids=[one(p,expand("""select pg_backend_pid() where inet_client_addr() is null and inet_server_addr() is null
          and current_setting('listen_addresses')='' and current_setting('data_directory')='@DATA@'
          and current_setting('server_version_num')='170012' and current_database()='postgres'
          and current_user='postgres' and current_setting('transaction_isolation')='read committed'
          and (select setting::int from pg_settings where name='statement_timeout')=15000
          and lower('Оригинальный')='оригинальный' and to_regnamespace('udtl_gate74') is null
          and exists(select from pg_database where datname=current_database() and datcollate='en_US.UTF-8' and datctype='en_US.UTF-8');""")) for p in db]
        require(len(set(pids))==3,'distinct sessions')
        print('PG 17.12 en_US.UTF-8 A/B/O',pids,flush=True)
        require(hashlib.sha256(Path('legacy.inc').read_bytes()).hexdigest()=='c56b79c885f86fbcaae566b93f89cad1ab2af574c0690e73b001f5caaaaaa54d','legacy DDL')
        body=sql('legacy').split('$function$')[1]
        source=(body.replace('udtl_gate74.actor()','auth.uid()')
                .replace('udtl_gate74.entries21','udtl_private.entries21')
                .replace('udtl_gate74.people21','udtl_private.people21')
                .replace('udtl_gate74.','public.'))
        require(hashlib.sha256(source.encode()).hexdigest()=='1d4a75752247c24a941cfa758665df96363b867c3119bcf8cc932c07372dc96e','original legacy body')
        ask(O,"""begin;
create role anon;
create role authenticated;
create role authenticator;
create role service_role bypassrls;
create schema udtl_gate74 authorization postgres;
revoke all on schema udtl_gate74 from public,anon,authenticated,authenticator,service_role;
"""+sql('legacy')+'\n'+sql('core')+'\ncommit;')
        require(one(O,"""select to_json(count(*)=1) from pg_proc where oid='udtl_gate74.legacy(text,jsonb)'::regprocedure
          and prosecdef and pg_get_userbyid(proowner)='postgres' and proconfig=array['search_path=""']
          and encode(sha256(convert_to(prosrc,'UTF8')),'hex')='5dbcc2da8e2a548440234a97fa36190b3c7241a1983f288683f22fd6b6837026';""") is True,'legacy source')
        acl=ask(O,rows('acl'))
        require(len(acl)==4 and all(x['probe']==x['usage']==(x['rolname']=='authenticated') and
              x['table_access']==x['other_exec']==0 and x['rolbypassrls']==(x['rolname']=='service_role') for x in acl),'ACL')
        require(one(O,"""select to_json(count(*)=12 and bool_and(relrowsecurity and not relforcerowsecurity
           and pg_get_userbyid(relowner)='postgres' and not exists(select from pg_policy where polrelid=c.oid)))
           from pg_class c where relnamespace='udtl_gate74'::regnamespace and relkind='r';""") is True,'RLS')
        require(one(O,"""begin;
set local role authenticated;
select to_json(current_user='authenticated' and udtl_gate74.probe()
  and not has_function_privilege(current_user,'udtl_gate74.legacy(text,jsonb)','execute')
  and not has_table_privilege(current_user,'udtl_gate74.entries21','select,insert,update,delete'));
rollback;""") is True,'fixed probe')
        print('ACL, RLS, legacy and synthetic role OK',acl,flush=True)
        result={}
        for n in range(1,5):
            def action(side):
                return expand(f"select udtl_gate74.run('@REF@','@RUN@',{n},'{side}');")
            def poll(stmt):
                end=time.monotonic()+4
                while time.monotonic()<end:
                    z=ask(O,stmt)
                    if z:
                        require(len(z)==1,'ambiguous lock')
                        return z[0]
                    time.sleep(.04)
                raise RuntimeError('overlap NOT VERIFIED')
            rollback=n%2==0
            with ThreadPoolExecutor(2) as pool:
                fa=pool.submit(ask,A,action('A'),rollback)
                poll(f"""select 1 from pg_locks where locktype='advisory' and granted and pid={pids[0]}
                 and mode='ExclusiveLock' and objsubid=1 and database=(select oid from pg_database where datname=current_database())
                 and classid::bigint=((hashtextextended(udtl_gate74.uid({n})::text,74)>>32)&4294967295)
                 and objid::bigint=(hashtextextended(udtl_gate74.uid({n})::text,74)&4294967295);""")
                fb=pool.submit(one,B,action('B'))
                obs=poll(rows('observer',n))
                require([obs[k] for k in ('holder','waiter','observer')]==pids and obs['blockers']==[pids[0]],'wrong lock')
                a,b=fa.result(timeout=16),fb.result(timeout=16)
            if rollback:
                require(f'intentional_full_rollback case={n} pid={pids[0]} actor_key='+obs['actor_key']+' entered=' in a,'wrong rollback')
            else:
                require(len(a)==1 and a[0]['pid']==pids[0] and a[0]['status']=='created','A')
            require(b['pid']==pids[1] and b['actor_key']==obs['actor_key'] and b['status']==('created' if rollback else 'duplicate'),'B')
            require(b['case']==n and b['side']=='B' and b['pack']==('04600494694202' if n<=2 else '04600494223013'),'B pack')
            if not rollback:
                require(a[0]['case']==n and a[0]['side']=='A' and a[0]['actor_key']==obs['actor_key']
                        and a[0]['pack']!=b['pack'],'A key')
            retry=one(B,action('R'))
            require(retry['status']=='duplicate','retry')
            state=one(O,rows('state',n))
            result[n]=dict(observer=obs,state=state,rollback=a if rollback else '',B=b,R=retry,A=None if rollback else a[0])
            print(json.dumps(result[n]),flush=True)
        import runpy
        runpy.run_path("replica/build.py")["integration"](A,B,O,pids,ask,one,require,poll,expand)
        Path(output).write_text(json.dumps(result))
    finally:
        for p in db:
            if p.poll() is None:
                p.stdin.close()
                try:p.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    p.kill()
                    p.wait()

if __name__=='__main__':
    run(*sys.argv[1:])
