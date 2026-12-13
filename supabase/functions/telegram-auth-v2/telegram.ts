export const MAX_AGE_SECONDS = 300;
const fields = new Set(["id", "auth_date", "first_name", "last_name", "username", "photo_url"]);
const encoder = new TextEncoder();
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export type TelegramUser = {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  auth_date: number;
  replayKey: string;
};

export async function verifyTelegram(
  input: unknown, key: CryptoKey, now: number,
): Promise<TelegramUser | null> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const { hash, ...data } = input as Record<string, unknown>;
  if (typeof hash !== "string" || !/^[0-9a-f]{64}$/.test(hash)) return null;
  if (Object.keys(data).some((name) => !fields.has(name))) return null;
  const { id, auth_date, first_name, last_name, username, photo_url } = data;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0 ||
      typeof auth_date !== "number" || !Number.isSafeInteger(auth_date) ||
      now - auth_date > MAX_AGE_SECONDS || auth_date - now > 30 ||
      typeof first_name !== "string" || !first_name.trim() || first_name.length > 256 ||
      (last_name !== undefined && (typeof last_name !== "string" || last_name.length > 256)) ||
      (username !== undefined && (typeof username !== "string" || username.length > 64)) ||
      (photo_url !== undefined && (typeof photo_url !== "string" || photo_url.length > 2048))) {
    return null;
  }
  const check = Object.keys(data).sort().map((name) => name + "=" + data[name]).join("\n");
  const signature = Uint8Array.from(hash.match(/../g)!, (byte) => parseInt(byte, 16));
  if (!await crypto.subtle.verify("HMAC", key, signature, encoder.encode(check))) return null;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", signature));
  return { id, auth_date, first_name, last_name, username, replayKey: hex(digest) };
}

export async function telegramKey(botToken: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(botToken));
  return crypto.subtle.importKey("raw", digest, { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
}
