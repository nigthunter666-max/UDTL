import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { MAX_AGE_SECONDS, telegramKey, verifyTelegram } from "./telegram.ts";

const origin = "https://nigthunter666-max.github.io";
const url = Deno.env.get("SUPABASE_URL") ?? "";
const adminKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const publicKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const key = botToken ? await telegramKey(botToken) : null;
const sdkOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = url && adminKey ? createClient(url, adminKey, sdkOptions) : null;
const cors = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Vary": "Origin",
};
function json(code: number, data: object) {
  return Response.json(data, { status: code, headers: { ...cors, "Cache-Control": "no-store" } });
}

async function parseBody(req: Request) {
  if (!req.body) throw new Error("Missing body");
  const buffer = new Uint8Array(8192);
  const reader = req.body.getReader();
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > buffer.length) {
        await reader.cancel();
        throw new Error("Body too large");
      }
      buffer.set(value, length);
      length += value.length;
    }
  } finally { reader.releaseLock(); }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, length)));
}

Deno.serve(async (req) => {
  if (req.headers.get("origin") !== origin) return json(403, { error: "ORIGIN" });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: "METHOD" });
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return json(415, { error: "CONTENT_TYPE" });
  }
  if (!key || !admin || !publicKey) return json(503, { error: "CONFIG" });

  let body: unknown;
  try { body = await parseBody(req); } catch { return json(400, { error: "BODY" }); }
  const now = Math.floor(Date.now() / 1000);
  let stage = "signature";
  try {
    const tg = await verifyTelegram(body, key, now);
    if (!tg) return json(401, { error: "TELEGRAM_INVALID" });

    stage = "replay";
    // Keep the nonce past the acceptance window to allow for transient clock differences.
    const expiry = new Date((tg.auth_date + MAX_AGE_SECONDS + 120) * 1000).toISOString();
    const { error: nonceError } = await admin.from("telegram_login_attempts")
      .insert({ signature: tg.replayKey, expires_at: expiry });
    if (nonceError?.code === "23505") return json(409, { error: "TELEGRAM_USED" });
    if (nonceError) throw nonceError;
    // Small alpha: clean up expired nonces on successful verification. Never delete live nonces.
    const { error: cleanupError } = await admin.from("telegram_login_attempts")
      .delete().lt("expires_at", new Date(now * 1000).toISOString());
    if (cleanupError) console.warn("UDTL: replay cleanup failed");

    stage = "account";
    const email = "telegram-" + tg.id + "@udtl.invalid";
    const args = {
      p_telegram_id: tg.id,
      p_display_name: [tg.first_name, tg.last_name].filter(Boolean).join(" "),
      p_telegram_username: tg.username ?? null,
    };
    let account = await admin.rpc("udtl_link_telegram_v2", args);
    if (account.error) throw account.error;
    if (!account.data) {
      // If another request creates the Auth user in parallel, the next RPC can find it.
      await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { telegram_id: tg.id } });
      account = await admin.rpc("udtl_link_telegram_v2", args);
      if (account.error) throw account.error;
    }
    const userId = account.data;
    if (typeof userId !== "string") throw new Error("No linked account");

    stage = "session";
    const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (linkError || link?.user?.id !== userId || !link.properties?.hashed_token) {
      throw new Error("No session link");
    }
    const client = createClient(url, publicKey, sdkOptions);
    const { data: auth, error: authError } = await client.auth.verifyOtp({
      token_hash: link.properties.hashed_token,
      type: "email",
    });
    if (authError || !auth.session || auth.user?.id !== userId) throw new Error("No matching session");

    return json(200, {
      access_token: auth.session.access_token,
      refresh_token: auth.session.refresh_token,
    });
  } catch {
    // No personal payloads, raw errors, session tokens or bot credentials in logs.
    console.error("UDTL: Telegram login failed at " + stage);
    return json(500, { error: "AUTH_FAILED" });
  }
});
