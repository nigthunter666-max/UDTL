"""Owner report client. Requires explicit authorization and one-time capability on stdin.
Never pass a token as argv, environment variable, or URL. No automatic retry.
"""
import argparse, hashlib, json, pathlib, re, sys, urllib.error, urllib.request
URL = "https://vrfhuwssmcwadduwbxpf.supabase.co/functions/v1/udtl-owner-reports"
MAX = 10*1024*1024
HEX = re.compile(r"[0-9a-f]{64}")
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", type=pathlib.Path)
    parser.add_argument("--send-approved-report", action="store_true", required=True)
    args = parser.parse_args()
    secret = json.loads(sys.stdin.readline(4096))
    if set(secret) != {"job_id","capability","sha256","size"}:
        raise ValueError("invalid capability metadata")
    if not UUID.fullmatch(secret["job_id"]) or not HEX.fullmatch(secret["capability"]) or not HEX.fullmatch(secret["sha256"]):
        raise ValueError("invalid capability metadata")
    size = secret["size"]
    if type(size) is not int or size < 0 or size > MAX:
        raise ValueError("invalid approved size")
    if args.file is not None:
        with args.file.open("rb") as f:
            data=f.read(MAX+1)
        mime="video/mp4"
        if not data:
            raise ValueError("empty video")
    else:
        data=b""
        mime="application/octet-stream"
    if len(data)!=size or hashlib.sha256(data).hexdigest()!=secret["sha256"]:
        raise ValueError("file changed or incorrect")
    req=urllib.request.Request(URL+"?id="+secret["job_id"],data=data,headers={"Content-Type":mime,"X-UDTL-Report-Capability":secret["capability"]},method="POST")
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=90) as r:
            response = json.loads(r.read(1024))
            ok = r.status == 200 and response.get("status")=="sent"
            print("sent; confirm server receipt" if ok else "unconfirmed; inspect server receipt; do not retry")
            return 0 if ok else 1
    except Exception:
        print("unconfirmed or rejected; inspect server receipt; do not retry",file=sys.stderr)
        return 2
if __name__=="__main__":
    try:
        sys.exit(main())
    except Exception:
        print("invalid local file/capability or local failure; no retry",file=sys.stderr)
        sys.exit(3)
