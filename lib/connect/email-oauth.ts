// Gmail send-only authorization (OAuth 2.0 authorization-code flow with PKCE) and the encrypted storage of its refresh token.
// PURE helpers (crypto + injected fetch): unit-tested offline in scripts/verify-gmail-oauth.mjs. No credential is ever generated here:
//  - the OAuth client (EMAIL_OAUTH_CLIENT_ID/SECRET) is created by the account owner in Google Cloud and put in server env,
//  - the refresh token only exists after Cecilia signs in to Google himself and approves "send email on your behalf",
//  - the token is stored AES-256-GCM encrypted with a server-only key (INTEGRATION_ENC_KEY), never returned to the browser.
import crypto from "node:crypto";

export const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
export const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const REVOKE_ENDPOINT = "https://oauth2.googleapis.com/revoke";
type Env = Record<string, string | undefined>;
type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
const b64u = (b: Buffer) => b.toString("base64url");

// ------------------------------------------------------------------ server configuration (what is missing, never the values)
export function emailOAuthConfig(env: Env, siteUrl: string) {
  const redirectUri = `${siteUrl.replace(/\/+$/, "")}/api/dashboard/integrations/email/callback`;
  const missing: string[] = [];
  if (!env.EMAIL_OAUTH_CLIENT_ID) missing.push("EMAIL_OAUTH_CLIENT_ID");
  if (!env.EMAIL_OAUTH_CLIENT_SECRET) missing.push("EMAIL_OAUTH_CLIENT_SECRET");
  if (!validKey(env.INTEGRATION_ENC_KEY)) missing.push("INTEGRATION_ENC_KEY");
  return { ready: missing.length === 0, missing, redirectUri };
}
/** A 32-byte key, base64 or base64url. */
export function validKey(k: string | undefined): k is string { return !!k && Buffer.from(k, "base64").length === 32; }

// ------------------------------------------------------------------ encrypted refresh token
export function encryptSecret(plain: string, keyB64: string): string {
  if (!validKey(keyB64)) throw new Error("bad_key");
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", Buffer.from(keyB64, "base64"), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", b64u(iv), b64u(c.getAuthTag()), b64u(ct)].join(".");
}
/** Returns null on any failure (wrong key, tampering, malformed): callers treat that as "not connected". */
export function decryptSecret(blob: string | null | undefined, keyB64: string | undefined): string | null {
  try {
    if (!blob || !validKey(keyB64)) return null;
    const [v, iv, tag, ct] = blob.split(".");
    if (v !== "v1" || !iv || !tag || !ct) return null;
    const d = crypto.createDecipheriv("aes-256-gcm", Buffer.from(keyB64, "base64"), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
  } catch { return null; }
}

// ------------------------------------------------------------------ signed state (binds the flow to this user and agency, expires)
export interface OAuthState { u: string; a: string; n: string; exp: number }
export function signState(s: { user: string; agency: string }, keyB64: string, now = Date.now(), ttlMs = 10 * 60_000): { state: string; nonce: string } {
  const nonce = b64u(crypto.randomBytes(16));
  const payload = b64u(Buffer.from(JSON.stringify({ u: s.user, a: s.agency, n: nonce, exp: now + ttlMs } satisfies OAuthState)));
  return { state: `${payload}.${mac(payload, keyB64)}`, nonce };
}
const mac = (payload: string, keyB64: string) => b64u(crypto.createHmac("sha256", Buffer.from(keyB64, "base64")).update(`gmail-oauth|${payload}`).digest());
export function verifyState(state: string | null | undefined, who: { user: string; agency: string }, keyB64: string, now = Date.now()): { ok: true; nonce: string } | { ok: false; reason: "malformed" | "bad_signature" | "expired" | "wrong_user" } {
  const [payload, sig] = (state ?? "").split(".");
  if (!payload || !sig || !validKey(keyB64)) return { ok: false, reason: "malformed" };
  const want = Buffer.from(mac(payload, keyB64)), got = Buffer.from(sig);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return { ok: false, reason: "bad_signature" };
  let p: OAuthState; try { p = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return { ok: false, reason: "malformed" }; }
  if (!(p.exp > now)) return { ok: false, reason: "expired" };
  if (p.u !== who.user || p.a !== who.agency) return { ok: false, reason: "wrong_user" };
  return { ok: true, nonce: p.n };
}

// ------------------------------------------------------------------ PKCE + authorization URL
export function newPkce() { const verifier = b64u(crypto.randomBytes(48)); return { verifier, challenge: b64u(crypto.createHash("sha256").update(verifier).digest()) }; }
export function buildAuthUrl(o: { clientId: string; redirectUri: string; state: string; challenge: string }): string {
  const q = new URLSearchParams({ client_id: o.clientId, redirect_uri: o.redirectUri, response_type: "code", scope: GMAIL_SEND_SCOPE, access_type: "offline", prompt: "consent",
    include_granted_scopes: "false", state: o.state, code_challenge: o.challenge, code_challenge_method: "S256" });
  return `${AUTH_ENDPOINT}?${q}`;
}

// ------------------------------------------------------------------ code exchange (rejects anything beyond send-only)
export type ExchangeResult = { ok: true; refreshToken: string } | { ok: false; reason: "exchange_failed" | "no_refresh_token" | "scope_too_broad" | "scope_missing" | "network" };
export async function exchangeCode(f: Fetch, o: { clientId: string; clientSecret: string; redirectUri: string; code: string; verifier: string }): Promise<ExchangeResult> {
  let r: Awaited<ReturnType<Fetch>>;
  try {
    r = await f(TOKEN_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: o.clientId, client_secret: o.clientSecret, code: o.code, code_verifier: o.verifier, grant_type: "authorization_code", redirect_uri: o.redirectUri }).toString() });
  } catch { return { ok: false, reason: "network" }; }
  const j = (await r.json().catch(() => ({}))) as { refresh_token?: unknown; scope?: unknown };
  if (!r.ok) return { ok: false, reason: "exchange_failed" };
  const granted = typeof j.scope === "string" ? j.scope.split(/\s+/).filter(Boolean) : [];
  if (!granted.includes(GMAIL_SEND_SCOPE)) return { ok: false, reason: "scope_missing" };
  if (granted.some((s) => s !== GMAIL_SEND_SCOPE)) return { ok: false, reason: "scope_too_broad" };   // the app must never hold read access
  if (typeof j.refresh_token !== "string" || !j.refresh_token) return { ok: false, reason: "no_refresh_token" };
  return { ok: true, refreshToken: j.refresh_token };
}
export async function revokeToken(f: Fetch, token: string): Promise<boolean> {
  try { const r = await f(REVOKE_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }).toString() }); return r.ok; } catch { return false; }
}

/** The env the Gmail provider code reads: a server-env refresh token wins (the original setup); otherwise the one Cecilia authorized in the dashboard. */
export function resolveEmailEnv(env: Env, storedBlob: string | null | undefined): Env {
  if (env.EMAIL_OAUTH_REFRESH_TOKEN) return env;
  const t = decryptSecret(storedBlob, env.INTEGRATION_ENC_KEY);
  return t ? { ...env, EMAIL_OAUTH_REFRESH_TOKEN: t } : env;
}
