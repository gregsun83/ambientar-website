// Official OAuth 2.0 authorization for the four social platforms (Facebook Pages, Instagram professional accounts, TikTok, YouTube).
// PURE helpers (crypto + injected fetch), unit-tested offline in scripts/verify-social-oauth.mjs. This file never creates a credential:
//  - the platform developer apps (client id / secret) are created by their owner in each platform console and put in SERVER env,
//  - tokens only exist after Cecilia signs in on the platform's own screen and approves the permissions,
//  - tokens are stored AES-256-GCM encrypted (INTEGRATION_ENC_KEY) and never returned to the browser.
// Endpoints and parameters follow each platform's current documentation (checked 2026-11-19; re-check before the first live connection):
//   Meta Facebook Login manual flow + long-lived tokens, Instagram Business Login, TikTok Login Kit for Web, Google OAuth 2.0 web server.
import crypto from "node:crypto";
import { encryptSecret, decryptSecret, validKey, newPkce } from "./email-oauth";
import type { Platform } from "./platforms";

export { encryptSecret, decryptSecret, validKey, newPkce };
export const GRAPH_VERSION = "v27.0";
type Env = Record<string, string | undefined>;
type Init = { method?: string; headers?: Record<string, string>; body?: string };
export type Fetch = (url: string, init?: Init) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
const b64u = (b: Buffer) => b.toString("base64url");
const asStr = (x: unknown) => (typeof x === "string" && x ? x : null);
const asNum = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : typeof x === "string" && /^\d+$/.test(x) ? Number(x) : null);

// ------------------------------------------------------------------ what we ask for, and why (the smallest set that works today)
export interface SocialDef {
  label: string;
  /** Server env keys holding the developer-app credentials (names only; values never leave the server). */
  clientEnv: [string, string];
  /** Permissions requested on the platform's own consent screen. Messaging and comment access are NOT requested: they need a separate, later authorization. */
  scopes: string[];
  /** The connection is only useful if these were granted. */
  required: string[];
  /** Why each permission is requested (shown to Cecilia). */
  why: Record<string, string>;
  pkce: boolean;
  /** AMBIENTAR: extra permissions for the unified inbox. Requested ONLY when Cecilia presses "Activar mensajes" (a second, separate authorization). */
  messagingScopes: string[];
  /** The inbox is only usable when all of these were granted. */
  messagingRequired: string[];
}
export const SOCIAL: Record<Platform, SocialDef> = {
  facebook: { label: "Facebook Page", clientEnv: ["META_APP_ID", "META_APP_SECRET"], pkce: false,
    messagingScopes: ["pages_messaging"], messagingRequired: ["pages_messaging"],
    scopes: ["pages_show_list", "pages_manage_posts", "pages_read_engagement"], required: ["pages_show_list", "pages_manage_posts"],
    why: { pages_show_list: "See which Pages Ambientar manages so Cecilia can pick the business Page", pages_manage_posts: "Publish approved posts and videos to that Page", pages_read_engagement: "Confirm a published post and read its link", pages_messaging: "Read and answer Messenger conversations of the Page in the inbox" } },
  instagram: { label: "Instagram", clientEnv: ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET"], pkce: false,
    messagingScopes: ["instagram_business_manage_messages", "instagram_business_manage_comments"], messagingRequired: ["instagram_business_manage_messages"],
    scopes: ["instagram_business_basic", "instagram_business_content_publish"], required: ["instagram_business_basic", "instagram_business_content_publish"],
    why: { instagram_business_basic: "Show which professional account was connected", instagram_business_content_publish: "Publish approved posts to that account", instagram_business_manage_messages: "Read and answer direct messages in the inbox", instagram_business_manage_comments: "Read comments on published posts" } },
  tiktok: { label: "TikTok", clientEnv: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"], pkce: false, messagingScopes: [], messagingRequired: [],
    scopes: ["user.info.basic", "video.upload", "video.publish"], required: ["user.info.basic"],
    why: { "user.info.basic": "Show which TikTok account was connected", "video.upload": "Send an approved video to Ambientar's TikTok drafts", "video.publish": "Post an approved video directly (private until TikTok audits the app)" } },
  youtube: { label: "YouTube", clientEnv: ["YOUTUBE_OAUTH_CLIENT_ID", "YOUTUBE_OAUTH_CLIENT_SECRET"], pkce: true, messagingScopes: [], messagingRequired: [],
    scopes: ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"], required: ["https://www.googleapis.com/auth/youtube.upload"],
    why: { "https://www.googleapis.com/auth/youtube.upload": "Upload approved videos to Ambientar's channel (private until Google audits the app)", "https://www.googleapis.com/auth/youtube.readonly": "Show which channel was connected and confirm an uploaded video exists" } },
};
const ALLOWED_EXTRA: Record<Platform, string[]> = { facebook: ["public_profile", "email"], instagram: [], tiktok: [], youtube: [] };

export function socialConfig(platform: Platform, env: Env, siteUrl: string) {
  const d = SOCIAL[platform];
  const missing = d.clientEnv.filter((k) => !env[k]);
  if (!validKey(env.INTEGRATION_ENC_KEY)) missing.push("INTEGRATION_ENC_KEY");
  const reviewApproved = (env.SOCIAL_REVIEW_APPROVED ?? "").split(",").map((x) => x.trim().toLowerCase()).includes(platform);
  return { ready: missing.length === 0, missing, redirectUri: `${siteUrl.replace(/\/+$/, "")}/api/dashboard/social/${platform}/callback`, reviewApproved };
}

// ------------------------------------------------------------------ signed state: bound to the platform, the user and the agency; expires
const mac = (platform: Platform, payload: string, key: string) => b64u(crypto.createHmac("sha256", Buffer.from(key, "base64")).update(`social-oauth|${platform}|${payload}`).digest());
export type PermSet = "publish" | "messages";
export function signSocialState(platform: Platform, who: { user: string; agency: string }, key: string, now = Date.now(), ttlMs = 10 * 60_000, set: PermSet = "publish"): { state: string; nonce: string } {
  const nonce = b64u(crypto.randomBytes(16));
  const payload = b64u(Buffer.from(JSON.stringify({ p: platform, u: who.user, a: who.agency, n: nonce, s: set, exp: now + ttlMs })));
  return { state: `${payload}.${mac(platform, payload, key)}`, nonce };
}
export function verifySocialState(platform: Platform, state: string | null | undefined, who: { user: string; agency: string }, key: string, now = Date.now()):
  { ok: true; nonce: string; set: PermSet } | { ok: false; reason: "malformed" | "bad_signature" | "expired" | "wrong_user" | "wrong_platform" } {
  const [payload, sig] = (state ?? "").split(".");
  if (!payload || !sig || !validKey(key)) return { ok: false, reason: "malformed" };
  const want = Buffer.from(mac(platform, payload, key)), got = Buffer.from(sig);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return { ok: false, reason: "bad_signature" };   // also catches a state minted for another platform
  let p: { p: string; u: string; a: string; n: string; s?: string; exp: number };
  try { p = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return { ok: false, reason: "malformed" }; }
  if (p.p !== platform) return { ok: false, reason: "wrong_platform" };
  if (!(p.exp > now)) return { ok: false, reason: "expired" };
  if (p.u !== who.user || p.a !== who.agency) return { ok: false, reason: "wrong_user" };
  return { ok: true, nonce: p.n, set: p.s === "messages" ? "messages" : "publish" };
}

// ------------------------------------------------------------------ authorization URL
export const scopesFor = (platform: Platform, set: PermSet): string[] => (set === "messages" ? [...SOCIAL[platform].scopes, ...SOCIAL[platform].messagingScopes] : SOCIAL[platform].scopes);
export function buildSocialAuthUrl(platform: Platform, o: { clientId: string; redirectUri: string; state: string; challenge?: string; set?: PermSet }): string {
  const scopes = scopesFor(platform, o.set ?? "publish");
  if (platform === "youtube") {
    const q = new URLSearchParams({ client_id: o.clientId, redirect_uri: o.redirectUri, response_type: "code", scope: scopes.join(" "), access_type: "offline", prompt: "consent", include_granted_scopes: "false", state: o.state });
    if (o.challenge) { q.set("code_challenge", o.challenge); q.set("code_challenge_method", "S256"); }
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  }
  if (platform === "tiktok") return `https://www.tiktok.com/v2/auth/authorize/?${new URLSearchParams({ client_key: o.clientId, scope: scopes.join(","), response_type: "code", redirect_uri: o.redirectUri, state: o.state })}`;
  if (platform === "facebook") return `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${new URLSearchParams({ client_id: o.clientId, redirect_uri: o.redirectUri, state: o.state, scope: scopes.join(","), response_type: "code" })}`;
  return `https://www.instagram.com/oauth/authorize?${new URLSearchParams({ client_id: o.clientId, redirect_uri: o.redirectUri, response_type: "code", scope: scopes.join(","), state: o.state, force_reauth: "true" })}`;
}

// ------------------------------------------------------------------ network helper: never echoes provider bodies
async function call(f: Fetch, url: string, init?: Init): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  try { const r = await f(url, init); return { ok: r.ok, status: r.status, body: ((await r.json().catch(() => ({}))) as Record<string, unknown>) ?? {} }; }
  catch { return { ok: false, status: 0, body: {} }; }
}
const form = (o: Record<string, string>) => ({ method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o).toString() });
const inSeconds = (now: number, s: number | null) => (s && s > 0 ? new Date(now + s * 1000).toISOString() : null);

export interface Grant {
  accessToken: string;
  refreshToken?: string;
  expiresAt: string | null;
  refreshExpiresAt?: string | null;
  scopes: string[];
  account: { id: string; name: string; handle?: string };
  /** Facebook only: the long-lived user token (kept to revoke the app later) and the Pages this person manages (each with its own token). */
  userToken?: string;
  pages?: { id: string; name: string; token: string }[];
}
export type GrantResult = { ok: true; grant: Grant } | { ok: false; reason: "exchange_failed" | "network" | "no_refresh_token" | "scope_missing" | "scope_too_broad" | "no_account" | "no_pages" };
const sameSet = (granted: string[], p: Platform) => {
  const d = SOCIAL[p];
  const missing = d.required.filter((s) => !granted.includes(s));
  const extra = granted.filter((s) => !d.scopes.includes(s) && !d.messagingScopes.includes(s) && !ALLOWED_EXTRA[p].includes(s));
  return { missing, extra };
};

type Creds = { clientId: string; clientSecret: string; redirectUri: string };

// ------------------------------------------------------------------ code exchange per platform (validates the grant before anything is stored)
export async function exchangeSocialCode(platform: Platform, f: Fetch, o: Creds & { code: string; verifier?: string; now?: number }): Promise<GrantResult> {
  const now = o.now ?? Date.now();
  if (platform === "youtube") {
    const r = await call(f, "https://oauth2.googleapis.com/token", form({ client_id: o.clientId, client_secret: o.clientSecret, code: o.code, code_verifier: o.verifier ?? "", grant_type: "authorization_code", redirect_uri: o.redirectUri }));
    if (r.status === 0) return { ok: false, reason: "network" };
    if (!r.ok) return { ok: false, reason: "exchange_failed" };
    const scopes = (asStr(r.body.scope) ?? "").split(/\s+/).filter(Boolean);
    const { missing, extra } = sameSet(scopes, "youtube");
    if (missing.length) return { ok: false, reason: "scope_missing" };
    if (extra.length) return { ok: false, reason: "scope_too_broad" };
    const access = asStr(r.body.access_token), refresh = asStr(r.body.refresh_token);
    if (!access) return { ok: false, reason: "exchange_failed" };
    if (!refresh) return { ok: false, reason: "no_refresh_token" };
    const ch = await call(f, "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: `Bearer ${access}` } });
    const item = ((ch.body.items as Record<string, unknown>[] | undefined) ?? [])[0];
    const sn = (item?.snippet as Record<string, unknown> | undefined) ?? {};
    const id = asStr(item?.id);
    if (!ch.ok || !id) return { ok: false, reason: "no_account" };   // a Google account without a YouTube channel cannot publish
    return { ok: true, grant: { accessToken: access, refreshToken: refresh, expiresAt: inSeconds(now, asNum(r.body.expires_in)), refreshExpiresAt: null, scopes, account: { id, name: asStr(sn.title) ?? "YouTube channel", handle: asStr(sn.customUrl) ?? undefined } } };
  }
  if (platform === "tiktok") {
    const r = await call(f, "https://open.tiktokapis.com/v2/oauth/token/", form({ client_key: o.clientId, client_secret: o.clientSecret, code: o.code, grant_type: "authorization_code", redirect_uri: o.redirectUri }));
    if (r.status === 0) return { ok: false, reason: "network" };
    if (!r.ok || asStr(r.body.error)) return { ok: false, reason: "exchange_failed" };
    const scopes = (asStr(r.body.scope) ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    const { missing, extra } = sameSet(scopes, "tiktok");
    if (missing.length) return { ok: false, reason: "scope_missing" };
    if (extra.length) return { ok: false, reason: "scope_too_broad" };
    const access = asStr(r.body.access_token), refresh = asStr(r.body.refresh_token), openId = asStr(r.body.open_id);
    if (!access || !openId) return { ok: false, reason: "exchange_failed" };
    if (!refresh) return { ok: false, reason: "no_refresh_token" };
    const u = await call(f, "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", { headers: { Authorization: `Bearer ${access}` } });
    const name = asStr(((u.body.data as Record<string, unknown> | undefined)?.user as Record<string, unknown> | undefined)?.display_name);
    return { ok: true, grant: { accessToken: access, refreshToken: refresh, expiresAt: inSeconds(now, asNum(r.body.expires_in)), refreshExpiresAt: inSeconds(now, asNum(r.body.refresh_expires_in)), scopes, account: { id: openId, name: name ?? "TikTok account" } } };
  }
  if (platform === "instagram") {
    const r = await call(f, "https://api.instagram.com/oauth/access_token", form({ client_id: o.clientId, client_secret: o.clientSecret, grant_type: "authorization_code", redirect_uri: o.redirectUri, code: o.code.replace(/#_$/, "") }));
    if (r.status === 0) return { ok: false, reason: "network" };
    const row = ((r.body.data as Record<string, unknown>[] | undefined) ?? [r.body])[0] ?? {};
    const short = asStr(row.access_token);
    if (!r.ok || !short) return { ok: false, reason: "exchange_failed" };
    const scopes = (typeof row.permissions === "string" ? row.permissions.split(",") : Array.isArray(row.permissions) ? (row.permissions as unknown[]).map(String) : []).map((x) => x.trim()).filter(Boolean);
    const { missing, extra } = sameSet(scopes, "instagram");
    if (missing.length) return { ok: false, reason: "scope_missing" };
    if (extra.length) return { ok: false, reason: "scope_too_broad" };
    const long = await call(f, `https://graph.instagram.com/access_token?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: o.clientSecret, access_token: short })}`);
    const token = asStr(long.body.access_token);
    if (!long.ok || !token) return { ok: false, reason: "exchange_failed" };
    const me = await call(f, `https://graph.instagram.com/${GRAPH_VERSION}/me?${new URLSearchParams({ fields: "user_id,username,account_type", access_token: token })}`);
    const id = asStr(me.body.user_id) ?? asStr(me.body.id) ?? (asNum(row.user_id) !== null ? String(row.user_id) : null);
    const type = asStr(me.body.account_type);
    if (!me.ok || !id) return { ok: false, reason: "no_account" };
    if (type && !["BUSINESS", "MEDIA_CREATOR"].includes(type.toUpperCase())) return { ok: false, reason: "no_account" };   // personal accounts cannot publish through the API
    return { ok: true, grant: { accessToken: token, expiresAt: inSeconds(now, asNum(long.body.expires_in)), scopes, account: { id, name: asStr(me.body.username) ? `@${me.body.username}` : "Instagram account", handle: asStr(me.body.username) ?? undefined } } };
  }
  // facebook: code -> short-lived user token -> long-lived user token -> the Pages this person manages (each Page has its own token)
  const g = `https://graph.facebook.com/${GRAPH_VERSION}`;
  const r = await call(f, `${g}/oauth/access_token?${new URLSearchParams({ client_id: o.clientId, redirect_uri: o.redirectUri, client_secret: o.clientSecret, code: o.code })}`);
  if (r.status === 0) return { ok: false, reason: "network" };
  const short = asStr(r.body.access_token);
  if (!r.ok || !short) return { ok: false, reason: "exchange_failed" };
  const l = await call(f, `${g}/oauth/access_token?${new URLSearchParams({ grant_type: "fb_exchange_token", client_id: o.clientId, client_secret: o.clientSecret, fb_exchange_token: short })}`);
  const user = asStr(l.body.access_token);
  if (!l.ok || !user) return { ok: false, reason: "exchange_failed" };
  const perms = await call(f, `${g}/me/permissions?${new URLSearchParams({ access_token: user })}`);
  const scopes = ((perms.body.data as Record<string, unknown>[] | undefined) ?? []).filter((p) => p.status === "granted").map((p) => String(p.permission));
  const { missing, extra } = sameSet(scopes, "facebook");
  if (!perms.ok || missing.length) return { ok: false, reason: "scope_missing" };
  if (extra.length) return { ok: false, reason: "scope_too_broad" };
  const acc = await call(f, `${g}/me/accounts?${new URLSearchParams({ fields: "id,name,access_token", limit: "50", access_token: user })}`);
  const pages = ((acc.body.data as Record<string, unknown>[] | undefined) ?? []).flatMap((p) => (asStr(p.id) && asStr(p.access_token) ? [{ id: String(p.id), name: asStr(p.name) ?? "Page", token: String(p.access_token) }] : []));
  if (!acc.ok || !pages.length) return { ok: false, reason: "no_pages" };
  const first = pages[0];
  return { ok: true, grant: { accessToken: first.token, expiresAt: null, scopes, account: { id: first.id, name: first.name }, userToken: user, pages } };   // a Page token obtained this way does not expire; the user token expires in about 60 days
}

// ------------------------------------------------------------------ refresh (called on demand and by the daily job)
export type RefreshResult = { ok: true; accessToken: string; refreshToken?: string; expiresAt: string | null; refreshExpiresAt?: string | null } | { ok: false; reason: "reauthorize" | "network" | "not_refreshable" };
export async function refreshSocial(platform: Platform, f: Fetch, o: { clientId: string; clientSecret: string; refreshToken?: string; accessToken?: string; now?: number }): Promise<RefreshResult> {
  const now = o.now ?? Date.now();
  if (platform === "youtube" || platform === "tiktok") {
    if (!o.refreshToken) return { ok: false, reason: "reauthorize" };
    const yt = platform === "youtube";
    const r = await call(f, yt ? "https://oauth2.googleapis.com/token" : "https://open.tiktokapis.com/v2/oauth/token/",
      form(yt ? { client_id: o.clientId, client_secret: o.clientSecret, refresh_token: o.refreshToken, grant_type: "refresh_token" } : { client_key: o.clientId, client_secret: o.clientSecret, grant_type: "refresh_token", refresh_token: o.refreshToken }));
    if (r.status === 0) return { ok: false, reason: "network" };
    const access = asStr(r.body.access_token);
    if (!r.ok || !access) return { ok: false, reason: "reauthorize" };   // revoked, expired or refused: the owner must connect again
    return { ok: true, accessToken: access, refreshToken: asStr(r.body.refresh_token) ?? o.refreshToken,   // TikTok rotates the refresh token on every refresh
      expiresAt: inSeconds(now, asNum(r.body.expires_in)), refreshExpiresAt: yt ? null : inSeconds(now, asNum(r.body.refresh_expires_in)) };
  }
  if (platform === "instagram") {
    if (!o.accessToken) return { ok: false, reason: "reauthorize" };
    const r = await call(f, `https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: o.accessToken })}`);
    if (r.status === 0) return { ok: false, reason: "network" };
    const access = asStr(r.body.access_token);
    if (!r.ok || !access) return { ok: false, reason: "reauthorize" };
    return { ok: true, accessToken: access, expiresAt: inSeconds(now, asNum(r.body.expires_in)) };
  }
  return { ok: false, reason: "not_refreshable" };   // Facebook Page tokens do not expire; a new login is the only renewal
}

// ------------------------------------------------------------------ revoke (best effort; local deletion happens regardless)
export async function revokeSocial(platform: Platform, f: Fetch, o: { clientId?: string; clientSecret?: string; accessToken?: string; refreshToken?: string; userToken?: string; accountId?: string }): Promise<{ revoked: boolean; manual: boolean }> {
  try {
    if (platform === "youtube") { const t = o.refreshToken ?? o.accessToken; if (!t) return { revoked: false, manual: false }; const r = await f("https://oauth2.googleapis.com/revoke", form({ token: t })); return { revoked: r.ok, manual: false }; }
    if (platform === "tiktok") { if (!o.accessToken || !o.clientId || !o.clientSecret) return { revoked: false, manual: false }; const r = await f("https://open.tiktokapis.com/v2/oauth/revoke/", form({ client_key: o.clientId, client_secret: o.clientSecret, token: o.accessToken })); return { revoked: r.ok, manual: false }; }
    if (platform === "facebook") { if (!o.userToken) return { revoked: false, manual: true }; const r = await f(`https://graph.facebook.com/${GRAPH_VERSION}/me/permissions?${new URLSearchParams({ access_token: o.userToken })}`, { method: "DELETE" }); return { revoked: r.ok, manual: !r.ok }; }
    return { revoked: false, manual: true };   // Instagram offers no revoke call: the owner removes the app under Instagram > Apps and websites
  } catch { return { revoked: false, manual: platform === "instagram" || platform === "facebook" }; }
}

// ------------------------------------------------------------------ the stored record and the state shown to Cecilia
export interface SocialConn {
  v: 1; platform: Platform;
  stage: "authorized" | "choose_page";
  /** AES-GCM blobs. Facebook: the chosen Page token. */
  token: string; refresh?: string; userToken?: string;
  expiresAt: string | null; refreshExpiresAt?: string | null;
  scopes: string[]; missingScopes: string[];
  account: { id: string; name: string; handle?: string };
  by: string; at: string; refreshedAt?: string;
  pages?: { id: string; name: string; token: string }[];   // choose_page only: each token encrypted
}
export type SocialState = "setup_required" | "not_connected" | "choose_page" | "authorized" | "awaiting_review" | "expired" | "disconnected";

const DAY = 86_400_000;
/** Refreshable tokens stay authorized while the refresh token lives. Without one, the access token's own expiry decides. */
export function isExpired(c: SocialConn, now: number): boolean {
  const refreshable = !!c.refresh;
  const until = refreshable ? c.refreshExpiresAt : c.expiresAt;
  if (until && Date.parse(until) <= now) return true;
  if (c.platform === "instagram" && c.expiresAt && Date.parse(c.expiresAt) <= now) return true;   // an expired Instagram token cannot be refreshed
  return false;
}
export function connectionState(o: { configured: boolean; conn: SocialConn | null; disconnectedAt?: string | null; reviewApproved: boolean; now?: number }): { state: SocialState; daysLeft: number | null; expiringSoon: boolean } {
  const now = o.now ?? Date.now();
  const c = o.conn;
  if (!c) return { state: !o.configured ? "setup_required" : o.disconnectedAt ? "disconnected" : "not_connected", daysLeft: null, expiringSoon: false };
  if (c.stage === "choose_page") return { state: "choose_page", daysLeft: null, expiringSoon: false };
  const until = c.refresh ? c.refreshExpiresAt : c.expiresAt;
  const daysLeft = until ? Math.max(0, Math.ceil((Date.parse(until) - now) / DAY)) : null;
  if (isExpired(c, now)) return { state: "expired", daysLeft: 0, expiringSoon: false };
  return { state: o.reviewApproved ? "authorized" : "awaiting_review", daysLeft, expiringSoon: daysLeft !== null && daysLeft <= 7 };
}
/** True when the access token should be refreshed before use. */
export function needsRefresh(c: SocialConn, now: number): boolean {
  if (c.platform === "facebook" || c.stage !== "authorized") return false;
  if (!c.expiresAt) return false;
  const left = Date.parse(c.expiresAt) - now;
  if (c.platform === "instagram") return left <= 7 * DAY && left > 0 && now - Date.parse(c.refreshedAt ?? c.at) >= DAY;   // Meta: refresh only a token at least 24 h old and not yet expired
  return left <= 5 * 60_000;
}

/** What Cecilia can DO with an account, tracked separately: publishing and messaging come from different permission sets. */
export function capabilities(platform: Platform, scopes: string[]): { publish: boolean; messages: boolean } {
  const d = SOCIAL[platform];
  return { publish: d.required.every((s) => scopes.includes(s)), messages: d.messagingRequired.length > 0 && d.messagingRequired.every((s) => scopes.includes(s)) };
}
/** What the browser may see: never a token. */
export function publicView(c: SocialConn | null) {
  if (!c) return null;
  return { stage: c.stage, account: c.account, scopes: c.scopes, missingScopes: c.missingScopes, expiresAt: c.refresh ? (c.refreshExpiresAt ?? null) : c.expiresAt, connectedAt: c.at, connectedBy: c.by,
    pages: c.stage === "choose_page" ? (c.pages ?? []).map((p) => ({ id: p.id, name: p.name })) : undefined };
}

/** Build the stored record from a grant (encrypting every token). Facebook with several Pages waits for Cecilia to choose one. */
export function connFromGrant(platform: Platform, g: Grant, key: string, who: string, now = Date.now()): SocialConn {
  const enc = (s: string) => encryptSecret(s, key);
  const missing = SOCIAL[platform].scopes.filter((s) => !g.scopes.includes(s));
  const multi = platform === "facebook" && (g.pages?.length ?? 0) > 1;
  return { v: 1, platform, stage: multi ? "choose_page" : "authorized", token: enc(g.accessToken), refresh: g.refreshToken ? enc(g.refreshToken) : undefined, userToken: g.userToken ? enc(g.userToken) : undefined,
    expiresAt: g.expiresAt, refreshExpiresAt: g.refreshExpiresAt ?? null, scopes: g.scopes, missingScopes: missing,
    account: multi ? { id: "", name: "" } : g.account, by: who, at: new Date(now).toISOString(), pages: multi ? g.pages!.map((p) => ({ id: p.id, name: p.name, token: enc(p.token) })) : undefined };
}
/** Cecilia picked a Page: keep only that Page's (encrypted) token. */
export function choosePage(c: SocialConn, pageId: string): SocialConn | null {
  if (c.platform !== "facebook" || c.stage !== "choose_page") return null;
  const p = (c.pages ?? []).find((x) => x.id === pageId);
  return p ? { ...c, stage: "authorized", token: p.token, account: { id: p.id, name: p.name }, pages: undefined } : null;
}
