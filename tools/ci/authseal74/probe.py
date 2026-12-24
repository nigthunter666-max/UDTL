"""Second phase only. Reuse the still-running, freshly verified local stack."""
import base64,hashlib,json,re,secrets,subprocess,sys,time,uuid
from http.client import HTTPConnection
from pathlib import Path
import runpy
here=Path(__file__).resolve().parent
base=runpy.run_path(str(here.parent/'local74/smoke.py'))
cmd,check=map(base.get,('cmd','check'))
origin='https://nigthunter666-max.github.io'
foreign='https://invalid.example'
edge='/functions/v1/authority74'
jpeg=base64.b64decode('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAMAAwDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABf/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJuAXCP/2Q==')
stage='preflight'
def step(label):
    global stage
    stage=label
    print('Checking',label,flush=True)
def sql(statement):
    # Same local target, input and error policy as smoke.sql. Never print psql output.
    print('Checking local SQL',flush=True)
    p=subprocess.run(['docker','exec','-i','supabase_db_localgate74','psql','-XqAt',
        '-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-U','postgres','-d','postgres'],
        input=statement.encode(),capture_output=True,timeout=45)
    if p.returncode:
        match=re.search(rb'^(?:ERROR|FATAL):\s+([A-Z0-9]{5}):',p.stderr,re.M)
        code=match[1].decode() if match else 'unknown'
        print('Local SQL failed, SQLSTATE',code,flush=True)
        raise RuntimeError()
    return p.stdout.strip()

def sha(b):return hashlib.sha256(b).hexdigest()
def run(cli,net):
    check(Path(cli).resolve()==Path.cwd().parent/'supabase' and net.startswith('only74-'))
    check(not Path('supabase/.temp/project-ref').exists() and not Path('supabase/migrations').exists())
    step('local CLI status')
    status=json.loads(cmd(cli,'status','--network-id',net,'-o','json'))
    check(status['API_URL']=='http://127.0.0.1:54321')
    anon,admin=status['ANON_KEY'],status['SERVICE_ROLE_KEY']
    check(anon and admin and anon!=admin)
    step('disposable authority fixture DDL')
    sql((here/'authority.sql').read_text())
    step('direct RPC privilege fence')
    check(sql("""select count(*) from pg_proc p cross join pg_roles r where p.proname='fixture_gate74'
     and r.rolname in ('anon','authenticated','authenticator') and has_function_privilege(r.oid,p.oid,'execute')""")==b'0')
    def http(method,path,tok=None,data=None,allowed=(200,),site=origin,pic=None):
        check(path.startswith('/') and not path.startswith('//'))
        # Static labels only. Never emit URL, body, headers, user IDs or exception text.
        target={edge:'authority',edge+'/seal':'seal','/storage/v1/bucket':'bucket',
                '/auth/v1/admin/users':'admin-create','/auth/v1/token?grant_type=password':'login',
                '/auth/v1/logout?scope=local':'logout','/rest/v1/rpc/fixture_gate74':'role-fence'}.get(path,'object')
        print('Local HTTP',method,target,flush=True)
        headers={'Origin':site}
        if tok:headers.update(apikey=admin if tok==admin else anon,Authorization='Bearer '+tok)
        if method=='OPTIONS':
            headers.update({'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,apikey,content-type'})
        elif path.startswith('/storage/v1/object/') and method=='POST':
            headers['Content-Type']='image/jpeg'
            headers['x-upsert']='false'
        elif pic:
            boundary=secrets.token_hex(14)
            headers['Content-Type']='multipart/form-data; boundary='+boundary
            data=(f'--{boundary}\r\nContent-Disposition: form-data; name="entry"\r\n\r\n'+json.dumps(data)+
                  f'\r\n--{boundary}\r\nContent-Disposition: form-data; name="photo"; filename="fixture.jpg"\r\nContent-Type: image/jpeg\r\n\r\n').encode()+pic+f'\r\n--{boundary}--\r\n'.encode()
        elif data is not None:
            headers['Content-Type']='application/json'
            if not isinstance(data,bytes):data=json.dumps(data).encode()
        c=HTTPConnection('127.0.0.1',54321,timeout=30)
        try:
            c.request(method,path,data,headers)
            r=c.getresponse()
            print('HTTP class',str(r.status//100)+'xx',flush=True)
            raw=r.read()
            if r.status not in allowed:
                print('Unexpected status',r.status,flush=True)
                raise RuntimeError()
            return raw,r
        finally:c.close()
    def post(path,tok,data,allowed=(200,),pic=None):
        return json.loads(http('POST',path,tok,data,allowed,pic=pic)[0])
    def login(info):
        step('password grant')
        res=post('/auth/v1/token?grant_type=password',anon,info)
        step('session subject, role and expiry')
        tok=res['access_token']
        claims=json.loads(base64.urlsafe_b64decode(tok.split('.')[1]+'==='))
        check(claims['role']=='authenticated' and claims['exp']>time.time())
        return tok,str(uuid.UUID(claims['sub'])),str(uuid.UUID(claims['session_id']))
    def user(n):
        info=dict(email=secrets.token_hex(14)+'@example.invalid',password=secrets.token_urlsafe(26)+'1bA!')
        step('synthetic admin creation')
        post('/auth/v1/admin/users',admin,dict(info,email_confirm=True),(200,201))
        t,u,s=login(info)
        step('link and session enrollment')
        sql(f"insert into authority74.links(actor,telegram,kind) values('{u}',{n},'writer');insert into authority74.access(sid,actor,epoch) values('{s}','{u}',1)")
        return t,u,info
    step('private bucket creation')
    post('/storage/v1/bucket',admin,{'name':'seal74','id':'seal74','public':False},(200,201))
    print('Synthetic actor A',flush=True)
    a,u,info=user(401)
    print('Synthetic actor B',flush=True)
    b,v,_=user(402)
    step('distinct synthetic subjects')
    check(u!=v)
    def count():return sql("select count(*) from storage.objects where bucket_id='seal74'")
    def records():return sql("select count(*) from authority74.results")
    def state_snapshot():
        # Compare complete disposable fixture state, never emit data or IDs.
        return sql("""select jsonb_build_array(
          (select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) from authority74.links t),
          (select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) from authority74.access t),
          (select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) from authority74.pin t),
          (select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) from authority74.leases t),
          (select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) from authority74.results t),
          (select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) from authority74.reviews t),
          (select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) from storage.objects t where bucket_id='seal74')
        )::text""")
    step('actual default Kong CORS and malformed requests, no observed fixture writes')
    before=state_snapshot()
    default_cors=True
    for site in [origin,foreign]:
        _,r=http('OPTIONS',edge+'/seal',site=site,allowed=(200,204,403))
        h=r.getheader('Access-Control-Allow-Origin')
        print('Gateway OPTIONS',site==origin,r.status,'exact' if h==origin else 'wildcard' if h=='*' else 'none' if not h else 'other',flush=True)
        methods=r.getheader('Access-Control-Allow-Methods','')
        headers=r.getheader('Access-Control-Allow-Headers','').lower()
        default_cors &= r.status==200 and h=='*' and 'POST' in methods
        default_cors &= all(k in headers for k in ('authorization','apikey','content-type'))
    for data,site,expected in [(b'{',origin,400),(b' '*16385,origin,413),({'protocol':2},origin,426),({},foreign,403)]:
        raw,r=http('POST',edge+'/seal',a,data,(expected,),site)
        h=r.getheader('Access-Control-Allow-Origin')
        print('Gateway POST',site==origin,r.status,'exact' if h==origin else 'wildcard' if h=='*' else 'none' if not h else 'other',flush=True)
        default_cors &= h=='*'
        if site==foreign:check(raw==b'')
        check(state_snapshot()==before)
    check(records()==count()==b'0')
    step('GoTrue getUser and strict seal in-worker CORS self-test')
    def cap(t):return post(edge,t,dict(op='capabilities',protocol=1))['capability']
    ca=cap(a)
    # Even the correct account and capability may not invoke the internal function.
    subject=json.loads(base64.urlsafe_b64decode(a.split('.')[1]+'==='))
    internal=dict(u=u,s=subject['session_id'],expiry=subject['exp'],action='auth',
                  capability=ca,x=None,fp=None,photo=None,obj=None)
    for tok in (anon,a,b):
        http('POST','/rest/v1/rpc/fixture_gate74',tok,internal,(401,403,404))
    http('POST','/storage/v1/object/seal74/'+u+'/'+secrets.token_hex(16)+'/'+sha(jpeg)+'.jpg',
         a,jpeg,(400,401,403,404))
    cb=cap(b)
    check(ca!=cb)
    http('POST',edge,anon,dict(op='capabilities',protocol=1),(401,))
    def change(body):return dict(request=secrets.token_hex(16),pack='04600494223013',version=1,revision=1,expected=None,bodyVersion=0,grade='B',body=body)
    def env(op,x,cap=ca):return dict(op=op,protocol=1,change=x,capability=cap)
    legacy=change('  История 🍒\u00a0')
    seal=env('cancel',legacy)
    step('real JWT/capability foreign-origin mutation attempts')
    before=state_snapshot()
    for path,payload,pic in [(edge+'/seal',seal,None),(edge,env('put',change('Foreign origin fixture')),jpeg)]:
        raw,r=http('POST',path,a,payload,(403,),site=foreign,pic=pic)
        check(raw==b'' and state_snapshot()==before)
        default_cors &= r.getheader('Access-Control-Allow-Origin')=='*'
    http('POST',edge+'/seal',anon,seal,(401,))
    check(state_snapshot()==before)
    print('PASS default gateway foreign POST denied, fixture state unchanged',flush=True)
    http('POST',edge+'/seal',b,seal,(403,))
    proof=post(edge+'/seal',a,seal,(409,))
    check(proof['reason']=='cancelled' and proof['actor']==u and records()==b'1')
    check(post(edge,a,env('receipt',legacy),(409,))==proof)
    check(count()==b'0')
    step('JPEG commit, discard reply, no duplicate upload, persisted digest')
    x=change('Тест 🍒\nе\u0308')
    put=env('put',x)
    http('POST',edge,a,put,pic=jpeg) # discard body before caller acknowledgement
    check(records()==b'2' and count()==b'1')
    r=post(edge,a,env('receipt',x),pic=jpeg)
    fp=sha(json.dumps([1,u,x['request'],x['pack'],1,1,None,0,'B',x['body'],sha(jpeg)],ensure_ascii=False,separators=(',',':')).encode())
    check(r['fingerprint']==fp and r['actor']==u and r['state']=='confirmed' and r['committed']['first']>0)
    key=u+'/'+x['request']+'/'+fp+'.jpg'
    read='/storage/v1/object/authenticated/seal74/'+key
    def identity():
        return sql("""select r.entry,o.id,o.version,o.created_at from authority74.reviews r join storage.objects o on o.id=r.photo
          join authority74.results t on t.object_id=o.id and t.actor=r.actor where o.owner_id=r.actor::text and o.bucket_id='seal74'""")
    saved=identity()
    check(saved.startswith(str(uuid.UUID(r['committed']['entry'])).encode()) and len(saved.splitlines())==1)
    check(post(edge,a,put,pic=jpeg)==r)
    check(post(edge,a,put,(409,),jpeg+b'x')=={'error':'request_conflict'})
    http('POST',edge,b,put,(403,),pic=jpeg)
    http('POST',edge,b,env('receipt',x,cb),(404,),pic=jpeg)
    denied=(400,401,403,404)
    http('GET',read,b,None,denied)
    http('GET','/storage/v1/object/public/seal74/'+key,anon,None,denied)
    for who in [a,b]:http('DELETE','/storage/v1/object/seal74',who,{'prefixes':[key]},(200,204,400,403,404))
    check(http('GET',read,a)[0]==jpeg and count()==b'1' and saved==identity())
    step('binding revoked, historical receipt and isolated stale-object compensation')
    # Local-only interposition between successful reservation and final decision.
    sql("""create function authority74.rotate() returns trigger language plpgsql set search_path='' as $$
      begin update authority74.pin set approved=false,revision=2;return new;end$$;
      create trigger rotate after insert on authority74.leases for each row execute function authority74.rotate();
      create policy test_hold_cleanup on storage.objects as restrictive for delete to authenticated
        using(bucket_id<>'seal74');""")
    stale=env('put',change('Проверка'))
    http('POST',edge,a,stale,(503,),pic=jpeg)
    check(count()==b'2' and records()==b'3')
    sql("drop policy test_hold_cleanup on storage.objects")
    refused=post(edge,a,dict(stale,op='receipt'),(409,),jpeg)
    check(refused['reason']=='stale_map' and count()==b'2')
    check(post(edge,a,stale,(409,),jpeg)==refused)
    check(post(edge,a,put,pic=jpeg)==r)
    http('POST',edge,a,env('put',change('Отозвано')),(503,),pic=jpeg)
    check(sql("select count(*) from authority74.leases")==b'2')
    check(sql("select count(*) from authority74.results where proof->>'terminal'='stale_map' and object_id is not null")==b'1')
    check(records()==b'3' and count()==b'1' and saved==identity() and http('GET',read,a)[0]==jpeg)
    step('blocked role, link ABA, logout, explicit new session enrollment')
    sql('update authority74.links set telegram=999 where telegram=401;update authority74.links set telegram=401 where telegram=999')
    sql("update authority74.links set kind='blocked' where telegram=402;update authority74.access set epoch=2 where actor='"+v+"'")
    for t in (a,b):http('POST',edge,t,dict(op='capabilities',protocol=1),(401,403,503))
    http('GET',read,a,None,denied)
    http('POST','/auth/v1/logout?scope=local',a,None,(200,204))
    a2,u2,sid=login(info)
    check(u2==u)
    http('POST',edge,a2,dict(op='capabilities',protocol=1),(401,403,503))
    sql(f"insert into authority74.access(sid,actor,epoch) values('{sid}','{u}',3)")
    ca2=cap(a2)
    check(ca2!=ca and post(edge,a2,env('receipt',x,ca2),pic=jpeg)==r)
    check(post(edge+'/seal',a2,env('cancel',legacy,ca2),(409,))==proof)
    check(http('GET',read,a2)[0]==jpeg and records()==b'3' and count()==b'1' and saved==identity())
    http('POST','/auth/v1/logout?scope=local',a2,None,(200,204))
    http('POST',edge,a2,env('receipt',x,ca2),(401,403,503),pic=jpeg)
    http('GET',read,a2,None,denied)
    check(records()==b'3' and count()==b'1' and saved==identity())
    print('PASS authority fixture, stale compensation, immutable original and replay',flush=True)
    print('STRICT_GATEWAY_UNSUPPORTED' if default_cors else 'STRICT_GATEWAY_UNEXPECTED',flush=True)
if __name__=='__main__':
    try:run(*sys.argv[1:])
    except Exception as exc:
        label={AttributeError:'attribute',TypeError:'type',KeyError:'field',ValueError:'value',
               json.JSONDecodeError:'json',subprocess.TimeoutExpired:'timeout',subprocess.CalledProcessError:'process',
               RuntimeError:'check'}.get(type(exc),'other')
        print('FAIL at '+stage+' ('+label+', details suppressed)',file=sys.stderr,flush=True)
        sys.exit(1)
