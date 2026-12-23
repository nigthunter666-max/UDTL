// CI only. No service key, no caller-supplied host, path, account or revision.
const base = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_ANON_KEY");
const deny = () => Response.json({error:"denied"}, {status:403});
Deno.serve(async req => {
  if (base !== "http://kong:8000" || !key || req.method !== "POST") return deny();
  try {
    const {request} = await req.json();
    const authorization = req.headers.get("authorization");
    if (!authorization || typeof request !== "string" || !/^[a-f0-9]{32}$/.test(request)) return deny();
    const headers = {authorization, apikey:key, "content-type":"application/json"};
    const user = await fetch(base+"/auth/v1/user", {headers,redirect:"error"});
    if (!user.ok) return deny();
    const actor = (await user.json()).id;
    const r = await fetch(base+"/rest/v1/rpc/local74_record", {
      method:"POST",headers,redirect:"error",body:JSON.stringify({req:request})
    });
    if (!r.ok) return deny();
    const receipt = await r.json();
    if (!actor || receipt?.actor !== actor || receipt?.request !== request) return deny();
    return Response.json(receipt,{headers:{"Cache-Control":"no-store"}});
  } catch { return deny(); }
});
