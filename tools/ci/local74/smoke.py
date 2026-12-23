"""Disposable local CLI stack only. Never log API bodies, credentials or exception text."""
import base64
import http.client
import json
from pathlib import Path
import secrets
import subprocess
import sys
import time
import uuid

stage = 'preflight'
expected = dict(db='postgres:17.6.1.075', kong='kong:2.8.1', rest='postgrest:v14.3',
                auth='gotrue:v2.186.0', storage='storage-api:v1.35.3', edge_runtime='edge-runtime:v1.70.0')


def check(ok):
    if not ok:
        raise RuntimeError('hold')


def step(label):
    global stage
    stage = label
    print('Checking', label, flush=True)


def cmd(*args, data=None):
    return subprocess.run(args, input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          check=True, timeout=45).stdout.strip()


def sql(statement):
    return cmd('docker', 'exec', '-i', 'supabase_db_localgate74', 'psql', '-XqAt',
               '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres', data=statement.encode())


def run(cli, net):
    check(sys.flags.optimize == 0 and Path('supabase/config.toml').is_file())
    check(not Path('supabase/migrations').exists() and not Path('supabase/.temp/project-ref').exists())
    check(net.startswith('only74-') and Path(cli).resolve() == Path.cwd().parent / 'supabase')
    # Refuse any unexpected services or externally published endpoints before obtaining local keys.
    names = cmd('docker', 'ps', '--format', '{{.Names}}').decode().splitlines()
    check(set(names) == {'supabase_'+k+'_localgate74' for k in expected})
    ports = set()
    for k, image in expected.items():
        step('local container '+k)
        name = 'supabase_'+k+'_localgate74'
        meta = json.loads(cmd('docker','inspect','--format',
            '{{json .NetworkSettings}}',name))
        check(set(meta['Networks']) == {net})
        for bindings in meta['Ports'].values():
            for endpoint in bindings or []:
                check(endpoint['HostIp']=='127.0.0.1')
                ports.add(int(endpoint['HostPort']))
        actual = cmd('docker','inspect','--format','{{.Config.Image}}',name).decode()
        check(actual=='public.ecr.aws/supabase/'+image)
        iid = cmd('docker','inspect','--format','{{.Image}}',name).decode()
        check(iid.startswith('sha256:') and len(iid)==71)
        print('Pinned',image,iid,flush=True)
    check({54321,54322}.issubset(ports) and ports.issubset({54321,54322,8083}))
    step('local status and disposable DDL')
    status = json.loads(cmd(cli,'status','--network-id',net,'-o','json'))
    check(status['API_URL']=='http://127.0.0.1:54321')
    anon, admin = status['ANON_KEY'], status['SERVICE_ROLE_KEY']
    check(anon and admin and anon!=admin)
    sql(Path(__file__).with_name('fixture.sql').read_text())
    check(sql("select relrowsecurity from pg_class where oid='storage.objects'::regclass;")==b't')

    def api(method, path, token, payload=None, allowed=(200,)):
        check(path.startswith('/') and not path.startswith('//'))
        con=http.client.HTTPConnection('127.0.0.1',54321,timeout=65)
        headers={'apikey':admin if token==admin else anon,'authorization':'Bearer '+token,
                 'content-type':'application/json'}
        if path=='/functions/v1/publish-rating':
            # Literal used only for this handler's Origin check. No browser or request to Pages.
            headers['origin']='https://nigthunter666-max.github.io'
        if isinstance(payload,bytes):
            headers['content-type']='application/octet-stream'
            headers['x-upsert']='false'
        elif payload is not None:
            payload=json.dumps(payload).encode()
        try:
            con.request(method,path,payload,headers)
            r=con.getresponse()
            buf=r.read()
            if r.status not in allowed:
                print('Unexpected local HTTP status',r.status,flush=True)
                raise RuntimeError()
            return r.status,buf
        finally:
            con.close()

    def post(path,token,payload,allowed=(200,)):
        return json.loads(api('POST',path,token,payload,allowed)[1])

    def login(info):
        r=post('/auth/v1/token?grant_type=password',anon,info)
        jwt=r['access_token']
        claims=json.loads(base64.urlsafe_b64decode(jwt.split('.')[1]+'==='))
        check(claims['sub']==r['user']['id'] and claims['role']=='authenticated')
        check(uuid.UUID(claims['session_id']) and 90<=claims['exp']-time.time()<=160)
        return jwt,claims['sub'],claims['exp']

    def account():
        info=dict(email=secrets.token_hex(12)+'@example.invalid',password=secrets.token_urlsafe(26)+'2aA!')
        item=post('/auth/v1/admin/users',admin,dict(info,email_confirm=True),(200,201))
        token,uid,exp=login(info)
        check(item['id']==uid)
        return token,uid,exp,info

    step('local private bucket and two admin-confirmed synthetic users')
    bucket='/storage/v1/bucket'
    post(bucket,admin,{'id':'private74','name':'private74','public':False},(200,201))
    check(json.loads(api('GET',bucket+'/private74',admin)[1])['public'] is False)
    a,aid,_,info=account()
    b,bid,expiry,_=account()
    check(aid!=bid and a!=b)
    step('unmodified publisher74 review_off with authenticated JWT')
    api('POST','/functions/v1/publish-rating',anon,{'op':'capabilities','protocol':1},(401,))
    for t in [a,b]:
        code,raw=api('POST','/functions/v1/publish-rating',t,{'op':'capabilities','protocol':1},(409,))
        check(json.loads(raw)=={'error':'review_off'})
    step('private Storage ownership, duplicate and RLS')
    req=secrets.token_hex(16)
    key=aid+'/'+req
    path='/storage/v1/object/private74/'+key
    read='/storage/v1/object/authenticated/private74/'+key
    remove='/storage/v1/object/private74'
    denied=(400,401,403,404)
    content=secrets.token_bytes(87)
    api('POST',path,b,content,denied)
    api('POST',path,a,content,(200,201))
    api('POST',path,a,b'other',(400,409))
    check(api('GET',read,a)[1]==content)
    api('GET',read,b,None,denied)
    api('GET','/storage/v1/object/public/private74/'+key,anon,None,denied)
    api('DELETE',remove,b,{'prefixes':[key]},(200,204,400,403,404))
    check(api('GET',read,a)[1]==content)
    check(sql("select count(*) from storage.objects where bucket_id='private74'")==b'1')
    step('separate fixture Edge, same key replay, foreign actor and physical row')
    def receipt(token,allowed=(200,)):
        return api('POST','/functions/v1/boundary',token,{'request':req},allowed)[1]
    prior=json.loads(receipt(a))
    check(prior['actor']==aid and prior['request']==req and uuid.UUID(prior['object_id']))
    check(json.loads(receipt(a))==prior)
    receipt(b,(403,))
    receipt(anon,(403,))
    check(sql("""select count(*) from local74.receipts r join storage.objects o
      on o.id=r.object_id and o.owner_id=r.actor::text and o.name=r.actor::text||'/'||r.request
      where o.bucket_id='private74'""")==b'1')
    step('local session logout and blocked replay with old token')
    api('POST','/auth/v1/logout?scope=local',a,None,(200,204))
    receipt(a,(401,403))
    api('GET',read,a,None,denied)
    step('real token expiry without forging claims')
    delay=max(0,expiry-time.time()+8)
    check(delay<175)
    time.sleep(delay)
    check(time.time()>expiry)
    receipt(b,(401,403))
    api('GET','/auth/v1/user',b,None,(401,403))
    api('POST','/functions/v1/publish-rating',b,{'op':'capabilities','protocol':1},(401,))
    step('fresh session, private delete, durable original receipt')
    a2,subject,_=login(info)
    check(a2!=a and subject==aid and json.loads(receipt(a2))==prior)
    api('DELETE',remove,a2,{'prefixes':[key]},(200,204))
    check(sql("select count(*) from storage.objects where bucket_id='private74'")==b'0')
    check(sql("select count(*) from local74.receipts")==b'1')
    check(json.loads(receipt(a2))==prior)
    print('PASS loopback Auth 2 actors; Edge OFF; fixture receipt 1; objects 1 -> 0; logout and expiry',flush=True)


if __name__=='__main__':
    try:
        run(*sys.argv[1:])
    except Exception:
        print('FAIL at '+stage+' (sensitive details suppressed)',file=sys.stderr)
        sys.exit(1)
