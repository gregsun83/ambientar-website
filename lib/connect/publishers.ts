// Official-API publishers for the four platforms. PURE (injected fetch and sleep): unit-tested offline with fake platform responses in scripts/verify-social-publish.mjs.
// Rules that hold for every adapter:
//  - "ok" is returned ONLY when the platform itself returned an identifier. That id (and a link when the platform gives one) is the evidence of publication.
//  - an unaudited TikTok or YouTube app can only post privately: the result says so (visibility "private"), it is never reported as public.
//  - no adapter retries a publish that may already have succeeded: when the outcome is unknown it returns reason "outcome_unknown" with the id it has, and a person checks.
//  - provider error bodies are never passed on (they can contain tokens or ids); only a short fixed reason code.
//  - tokens travel in headers or POST bodies, never in URLs we log.
import type { Platform } from "./platforms";
import { GRAPH_VERSION } from "./oauth";

export type PFetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array }) =>
  Promise<{ ok: boolean; status: number; json: () => Promise<unknown>; headers?: { get(name: string): string | null } }>;
export type Sleep = (ms: number) => Promise<void>;

export interface PublishInput {
  platform: Platform; token: string; accountId: string; scopes: string[];
  caption: string; title?: string;
  /** Short-lived signed link to the finished video (Facebook and Instagram fetch it themselves). */
  videoUrl?: string | null;
  /** AMBIENTAR: public https link to a portfolio photo (Facebook and Instagram fetch it themselves). */
  imageUrl?: string | null;
  /** The video bytes (TikTok and YouTube receive an upload). */
  videoBytes?: Uint8Array | null;
  /** The app is not audited for public posting (TikTok) or the project is unverified (YouTube): the post must be private. */
  privateOnly: boolean;
  /** Continue a publication that was started but not finished (Instagram container id, TikTok publish id). */
  resume?: string | null;
  sleep?: Sleep;
  pollMs?: number; maxPolls?: number;
}
export type Visibility = "public" | "private" | "draft";
export type PublishResult =
  | { ok: true; externalId: string; url: string | null; visibility: Visibility; verified: boolean }
  | { ok: false; reason: PublishFail; retryable: boolean; resume?: string | null };
export type PublishFail = "permission_missing" | "no_video" | "rejected" | "network" | "still_processing" | "outcome_unknown" | "unauthorized" | "rate_limited" | "invalid_media";

const G = `https://graph.facebook.com/${GRAPH_VERSION}`;
const IG = `https://graph.instagram.com/${GRAPH_VERSION}`;
const defaultSleep: Sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const str = (x: unknown) => (typeof x === "string" && x ? x : null);
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
const formBody = (o: Record<string, string>) => new URLSearchParams(o).toString();
const FORM = { "Content-Type": "application/x-www-form-urlencoded" };

async function call(f: PFetch, url: string, init?: Parameters<PFetch>[1]) {
  try {
    const r = await f(url, init);
    return { ok: r.ok, status: r.status, body: ((await r.json().catch(() => ({}))) as Record<string, unknown>) ?? {}, headers: r.headers, net: false };
  } catch { return { ok: false, status: 0, body: {} as Record<string, unknown>, headers: undefined, net: true }; }
}
/** Why a call failed, as a short fixed code. */
function failOf(status: number, net: boolean): { reason: PublishFail; retryable: boolean } {
  if (net || status === 0) return { reason: "network", retryable: true };
  if (status === 401 || status === 403) return { reason: "unauthorized", retryable: false };
  if (status === 429) return { reason: "rate_limited", retryable: true };
  if (status >= 500) return { reason: "network", retryable: true };
  return { reason: "rejected", retryable: false };
}
const abs = (u: string | null, host: string) => (u ? (u.startsWith("http") ? u : `${host}${u}`) : null);

// ------------------------------------------------------------------ Facebook Page: text post or video, through the Page token
export async function publishFacebook(f: PFetch, i: PublishInput): Promise<PublishResult> {
  const hasVideo = !!i.videoUrl, hasImage = !hasVideo && !!i.imageUrl;
  const r = await call(f, `${G}/${encodeURIComponent(i.accountId)}/${hasVideo ? "videos" : hasImage ? "photos" : "feed"}`, { method: "POST", headers: { ...FORM, ...bearer(i.token) },
    body: formBody(hasVideo ? { file_url: i.videoUrl!, description: i.caption } : hasImage ? { url: i.imageUrl!, caption: i.caption } : { message: i.caption }) });
  const id = str(r.body.id) ?? str(r.body.post_id);
  if (!r.ok || !id) { const x = failOf(r.status, r.net); return { ok: false, ...x }; }
  const v = await call(f, `${G}/${encodeURIComponent(id)}?fields=permalink_url`, { headers: bearer(i.token) });
  const link = v.ok ? abs(str(v.body.permalink_url), "https://www.facebook.com") : null;
  return { ok: true, externalId: id, url: link, visibility: "public", verified: v.ok && !!link };
}

// ------------------------------------------------------------------ Instagram Reels: container, wait until processed, publish
export async function publishInstagram(f: PFetch, i: PublishInput): Promise<PublishResult> {
  if (!i.videoUrl && !i.imageUrl && !i.resume) return { ok: false, reason: "no_video", retryable: false };   // Instagram needs media: a photo or a Reel
  const sleep = i.sleep ?? defaultSleep, wait = i.pollMs ?? 4000, max = i.maxPolls ?? 8;
  let container = i.resume ?? null;
  if (!container) {
    const c = await call(f, `${IG}/${encodeURIComponent(i.accountId)}/media`, { method: "POST", headers: { ...FORM, ...bearer(i.token) }, body: formBody(i.videoUrl ? { media_type: "REELS", video_url: i.videoUrl, caption: i.caption, share_to_feed: "true" } : { image_url: i.imageUrl!, caption: i.caption }) });
    container = str(c.body.id);
    if (!c.ok || !container) return { ok: false, ...failOf(c.status, c.net) };
  }
  let status = "";
  for (let n = 0; n < max; n++) {
    const s = await call(f, `${IG}/${encodeURIComponent(container)}?fields=status_code`, { headers: bearer(i.token) });
    status = s.ok ? String(s.body.status_code ?? "") : "";
    if (status === "FINISHED") break;
    if (status === "ERROR" || status === "EXPIRED") return { ok: false, reason: "invalid_media", retryable: false };
    if (n < max - 1) await sleep(wait);
  }
  if (status !== "FINISHED") return { ok: false, reason: "still_processing", retryable: true, resume: container };   // nothing is published yet; the same container is continued later
  const p = await call(f, `${IG}/${encodeURIComponent(i.accountId)}/media_publish`, { method: "POST", headers: { ...FORM, ...bearer(i.token) }, body: formBody({ creation_id: container }) });
  const id = str(p.body.id);
  if (!p.ok || !id) {
    const x = failOf(p.status, p.net);
    // a timeout on the publish call may still have published: never retry blindly
    return x.reason === "network" ? { ok: false, reason: "outcome_unknown", retryable: false, resume: container } : { ok: false, ...x, resume: container };
  }
  const v = await call(f, `${IG}/${encodeURIComponent(id)}?fields=permalink`, { headers: bearer(i.token) });
  const link = v.ok ? str(v.body.permalink) : null;
  return { ok: true, externalId: id, url: link, visibility: "public", verified: v.ok && !!link };
}

// ------------------------------------------------------------------ TikTok: creator info, init, upload, status
const TT = "https://open.tiktokapis.com/v2/post/publish";
const ttOk = (b: Record<string, unknown>) => ((b.error as Record<string, unknown> | undefined)?.code ?? "ok") === "ok";
export async function publishTikTok(f: PFetch, i: PublishInput): Promise<PublishResult> {
  const canDirect = i.scopes.includes("video.publish"), canDraft = i.scopes.includes("video.upload");
  if (!canDirect && !canDraft) return { ok: false, reason: "permission_missing", retryable: false };
  const sleep = i.sleep ?? defaultSleep, wait = i.pollMs ?? 4000, max = i.maxPolls ?? 8;
  let publishId = i.resume ?? null;
  let draft = !canDirect;
  if (!publishId) {
    const bytes = i.videoBytes;
    if (!bytes || !bytes.length) return { ok: false, reason: "no_video", retryable: false };
    let privacy = "";
    if (!draft) {
      const ci = await call(f, `${TT}/creator_info/query/`, { method: "POST", headers: { ...bearer(i.token), "Content-Type": "application/json; charset=UTF-8" }, body: "{}" });
      if (!ci.ok || !ttOk(ci.body)) return { ok: false, ...failOf(ci.status, ci.net) };
      const opts = (((ci.body.data as Record<string, unknown> | undefined)?.privacy_level_options as unknown[]) ?? []).map(String);
      privacy = i.privateOnly ? "SELF_ONLY" : opts.includes("PUBLIC_TO_EVERYONE") ? "PUBLIC_TO_EVERYONE" : "";
      if (!privacy || !opts.includes(privacy)) { if (i.privateOnly) draft = true; else return { ok: false, reason: "rejected", retryable: false }; }   // the account cannot take this visibility
    }
    const size = bytes.length;
    const init = await call(f, `${TT}/${draft ? "inbox/video/init/" : "video/init/"}`, { method: "POST", headers: { ...bearer(i.token), "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify({ ...(draft ? {} : { post_info: { title: (i.title || i.caption).slice(0, 2200), privacy_level: privacy } }), source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: size, total_chunk_count: 1 } }) });
    const d = (init.body.data as Record<string, unknown> | undefined) ?? {};
    publishId = str(d.publish_id); const up = str(d.upload_url);
    if (!init.ok || !ttOk(init.body) || !publishId || !up) return { ok: false, ...failOf(init.status, init.net) };
    const put = await call(f, up, { method: "PUT", headers: { "Content-Type": "video/mp4", "Content-Range": `bytes 0-${size - 1}/${size}`, "Content-Length": String(size) }, body: bytes });
    if (!put.ok) return { ok: false, reason: put.net ? "outcome_unknown" : failOf(put.status, put.net).reason, retryable: false, resume: publishId };
  }
  let st = "", postId: string | null = null, why = "";
  for (let n = 0; n < max; n++) {
    const s = await call(f, `${TT}/status/fetch/`, { method: "POST", headers: { ...bearer(i.token), "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify({ publish_id: publishId }) });
    const d = (s.body.data as Record<string, unknown> | undefined) ?? {};
    st = s.ok && ttOk(s.body) ? String(d.status ?? "") : "";
    if (st === "PUBLISH_COMPLETE" || st === "SEND_TO_USER_INBOX") { postId = str(((d.publicaly_available_post_id ?? d.publicly_available_post_id) as unknown[] | undefined)?.[0]); break; }
    if (st === "FAILED") { why = String(d.fail_reason ?? ""); break; }
    if (n < max - 1) await sleep(wait);
  }
  if (st === "FAILED") return { ok: false, reason: /file|format|duration|codec|size/i.test(why) ? "invalid_media" : "rejected", retryable: false };
  if (st !== "PUBLISH_COMPLETE" && st !== "SEND_TO_USER_INBOX") return { ok: false, reason: "still_processing", retryable: true, resume: publishId };
  const isDraft = st === "SEND_TO_USER_INBOX" || draft;
  return { ok: true, externalId: postId ?? publishId!, url: null,   // TikTok gives no link we can build without the account handle: the id is the evidence
    visibility: isDraft ? "draft" : i.privateOnly ? "private" : "public", verified: st === "PUBLISH_COMPLETE" || st === "SEND_TO_USER_INBOX" };
}

// ------------------------------------------------------------------ YouTube: resumable upload, then confirm the video exists
export async function publishYouTube(f: PFetch, i: PublishInput): Promise<PublishResult> {
  if (!i.scopes.some((s) => s.endsWith("/youtube.upload"))) return { ok: false, reason: "permission_missing", retryable: false };
  const bytes = i.videoBytes;
  if (!bytes || !bytes.length) return { ok: false, reason: "no_video", retryable: false };
  const privacy = i.privateOnly ? "private" : "public";
  const start = await call(f, "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", { method: "POST",
    headers: { ...bearer(i.token), "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": String(bytes.length) },
    body: JSON.stringify({ snippet: { title: (i.title || i.caption.split("\n")[0] || "Video").slice(0, 100), description: i.caption.slice(0, 5000), categoryId: "22" }, status: { privacyStatus: privacy, selfDeclaredMadeForKids: false } }) });
  const loc = start.headers?.get("location") ?? start.headers?.get("Location") ?? null;
  if (!start.ok || !loc) return { ok: false, ...failOf(start.status, start.net) };
  const up = await call(f, loc, { method: "PUT", headers: { "Content-Type": "video/mp4", "Content-Length": String(bytes.length) }, body: bytes });
  const id = str(up.body.id);
  if (!id) return up.net || up.status >= 500 ? { ok: false, reason: "outcome_unknown", retryable: false } : { ok: false, ...failOf(up.status, up.net) };   // an interrupted upload may have completed
  const v = await call(f, `https://www.googleapis.com/youtube/v3/videos?part=status&id=${encodeURIComponent(id)}`, { headers: bearer(i.token) });
  const found = ((v.body.items as Record<string, unknown>[] | undefined) ?? []).find((x) => x.id === id);
  const real = String(((found?.status as Record<string, unknown> | undefined)?.privacyStatus) ?? privacy);
  return { ok: true, externalId: id, url: `https://www.youtube.com/watch?v=${id}`, visibility: real === "public" ? "public" : "private", verified: !!found };
}

export function publishTo(f: PFetch, i: PublishInput): Promise<PublishResult> {
  return i.platform === "facebook" ? publishFacebook(f, i) : i.platform === "instagram" ? publishInstagram(f, i) : i.platform === "tiktok" ? publishTikTok(f, i) : publishYouTube(f, i);
}

// ------------------------------------------------------------------ which route a platform can use right now
export type PublishMode = "api" | "api_private_only" | "manual";
/** From the real connection: authorized (or awaiting review) accounts publish through the API; unaudited TikTok and YouTube only privately; anything else is manual. */
export function publishMode(platform: Platform, state: string, scopes: string[], reviewApproved: boolean): PublishMode {
  if (state !== "authorized" && state !== "awaiting_review") return "manual";
  if (platform === "tiktok") return !scopes.includes("video.publish") && !scopes.includes("video.upload") ? "manual" : reviewApproved ? "api" : "api_private_only";
  if (platform === "youtube") return !scopes.some((s) => s.endsWith("/youtube.upload")) ? "manual" : reviewApproved ? "api" : "api_private_only";
  const need = platform === "facebook" ? "pages_manage_posts" : "instagram_business_content_publish";
  return scopes.includes(need) ? "api" : "manual";
}
