"""Only run on disposable CI DB; synthetic credentials and fixtures."""
import base64, hashlib, hmac, json, os, subprocess, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

F = "e" * 64
HASH = hashlib.sha256(b"").hexdigest()
ENV = {"PATH": os.environ["PATH"], "PGPASSWORD": "local-only-synthetic", "PGCONNECT_TIMEOUT": "5"}
ARGS = ["psql", "-XqAt", "-h", "127.0.0.1", "-p", "55432", "-U", "postgres", "-d", "udtl_owner_reports_test", "-v", "ON_ERROR_STOP=1"]
def sql(statement, fail_contains=None):
    p = subprocess.run(ARGS, input=statement, text=True, env=ENV, capture_output=True, timeout=10)
    if fail_contains:
        assert p.returncode and fail_contains in p.stderr, "expected SQL denial"
        return
    assert p.returncode == 0, "disposable SQL statement failed: " + p.stderr.splitlines()[-1]
    return p.stdout.strip()
assert sql("select current_database()='udtl_owner_reports_test' and current_user='postgres' and exists(select from udtl_xp.cover_owner where account='10000000-0000-4000-8000-000000000001');") == 't'
def issue(name):
    job, cap = sql(f"select * from udtl_ops.issue_report('{name}','{HASH}',0,'application/octet-stream','fixture caption');").split("|")
    return {"p_id":job, "p_cap":cap, "p_edge":F}
def sign(role):
    def enc(raw): return base64.urlsafe_b64encode(raw).decode().rstrip("=")
    a = enc(b'{"typ":"JWT","alg":"HS256"}')
    b = enc(json.dumps({"role":role,"exp":int(time.time())+600}).encode())
    c = enc(hmac.new(b"local-only-synthetic-jwt-key-32-chars", (a+"."+b).encode(), hashlib.sha256).digest())
    return a+"."+b+"."+c
def request(path, body=None, role=None, profile=None):
    hdr = {"Content-Type":"application/json"}
    if role: hdr["Authorization"] = "Bearer "+sign(role)
    if profile: hdr["Content-Profile"] = profile
    req = urllib.request.Request("http://127.0.0.1:55300/"+path, data=json.dumps(body).encode() if body is not None else None, headers=hdr)
    try:
        with urllib.request.urlopen(req,timeout=5) as res:
            return res.status, json.loads(res.read())
    except urllib.error.HTTPError as e:
        return e.code, None
def rpc(name,data,role=None,profile=None):
    return request("rpc/"+name,data,role,profile)
for _ in range(30):
    try:
        if request("")[0] == 200: break
    except (urllib.error.URLError, TimeoutError): pass
    time.sleep(1)
else: raise AssertionError("local PostgREST unavailable")

sql("update udtl_ops.owner_reports set created_at=now()-interval '1 hour';")
job = issue("fixture-http-cas")
assert rpc("udtl_report_lookup",job)==(200,{"sha":HASH,"size":0,"mime":"application/octet-stream"})
assert rpc("udtl_report_lookup",{**job,"p_edge":"0"*64})==(200,None)
for role in ["authenticated","service_role"]:
    assert rpc("udtl_report_lookup",job,role)[0] in (401,403,404)
    assert rpc("udtl_report_claim",{**job,"p_hash":HASH,"p_size":0,"p_mime":"application/octet-stream"},role)[0] in (401,403,404)
    assert rpc("udtl_report_finish",{"p_id":job["p_id"],"p_receipt":"0"*64,"p_state":"sent","p_message":"1","p_edge":F},role)[0] in (401,403,404)
assert rpc("lookup_report",job,profile="udtl_ops")[0] in (404,406)
assert rpc("issue_report",{"p_event":"blocked","p_hash":HASH,"p_size":0,"p_mime":"application/octet-stream","p_caption":"blocked"},profile="udtl_ops")[0] in (404,406)
assert request("owner_reports")[0] in (401,403,404)
assert request("telegram_accounts")[0] in (401,403,404)
sql(f"select * from udtl_ops.issue_report('fixture-http-cas','{HASH}',0,'application/octet-stream','duplicate');", "event already registered")
sql("delete from udtl_ops.report_edge_config;")
assert rpc("udtl_report_lookup",job)==(200,None)
sql("insert into udtl_ops.report_edge_config values(true,extensions.digest(convert_to(repeat('f',64),'UTF8'),'sha256'));")
assert rpc("udtl_report_lookup",job)==(200,None)
assert rpc("udtl_report_lookup",{**job,"p_edge":"f"*64})[0]==200
sql("update udtl_ops.report_edge_config set edge_sha=extensions.digest(convert_to(repeat('e',64),'UTF8'),'sha256');")
claim_args={**job,"p_hash":HASH,"p_size":0,"p_mime":"application/octet-stream"}
# Two independent HTTP requests race through separate database pool connections.
# Force overlap at CAS with a short row lock acquired before requests.
lock = subprocess.Popen(ARGS, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=ENV)
lock.stdin.write(f"begin; select 1 from udtl_ops.owner_reports where id='{job['p_id']}' for update;\n")
lock.stdin.flush()
assert lock.stdout.readline().strip()=="1"
try:
    with ThreadPoolExecutor(max_workers=2) as pool:
        a=pool.submit(rpc,"udtl_report_claim",claim_args)
        b=pool.submit(rpc,"udtl_report_claim",claim_args)
        time.sleep(0.25)
        lock.stdin.write("commit;\n")
        lock.stdin.flush()
        replies=[a.result(),b.result()]
finally:
    lock.stdin.close()
    lock.wait(timeout=5)
assert all(code==200 for code,_ in replies)
winners=[v for _,v in replies if v is not None]
assert len(winners)==1 and winners[0]["chat"]=="111111111"
receipt=winners[0]["receipt"]
finish={"p_id":job["p_id"],"p_receipt":receipt,"p_state":"sent","p_message":"99","p_edge":F}
sql(f"update udtl_ops.owner_reports set updated_at=now()-interval '11 min' where id='{job['p_id']}';")
assert rpc("udtl_report_finish",finish)==(200,False)
sql("select udtl_ops.cleanup_reports();")
assert sql(f"select state='uncertain' and receipt_sha is null and caption='' from udtl_ops.owner_reports where id='{job['p_id']}';")=="t"
for i in range(1,5):
    nxt=issue(f"fixture-rate-{i}")
    sql(f"update udtl_ops.owner_reports set expires_at=now()-interval '1 second' where id='{nxt['p_id']}'; select udtl_ops.cleanup_reports();")
sql(f"select * from udtl_ops.issue_report('fixture-rate-over','{HASH}',0,'application/octet-stream','over');", "report rate limit")
print("PASS local PostgREST HTTP role/profile denials, factor missing/rotated, concurrent CAS one winner, duplicate/rate cap, expired sending receipt")
