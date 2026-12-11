// Inbound contract for social platforms: webhook / polling payloads -> ONE normalized event, a de-duplication key, a mapping onto the existing
// `messages` table, and the reply windows that decide whether a reply may even be proposed. PURE: unit-tested in scripts/verify-social.mjs with
// sample payloads shaped like the platforms' documentation. NOTHING is connected: no webhook is subscribed and no API was called.
import type { Platform } from "./platforms";

export interface InboundEvent {
  platform: Platform; kind: "comment" | "message";
  externalId: string; threadId: string | null; handle: string; text: string; receivedAt: string; mediaId: string | null; accountId: string;
}
const MAX_TEXT = 2000, MAX_EVENTS = 50;
const clean = (s: unknown) => (typeof s === "string" ? s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, MAX_TEXT) : "");
const iso = (ms: unknown) => { const n = typeof ms === "number" ? ms : Date.parse(String(ms)); return Number.isFinite(n) ? new Date(n).toISOString() : new Date(0).toISOString(); };
type Obj = Record<string, unknown>;
const o = (x: unknown): Obj => (x && typeof x === "object" ? (x as Obj) : {});
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

/** Meta webhooks (Instagram and Facebook Page): comments and direct messages. Echoes of OUR OWN messages are ignored; empty or malformed items are skipped. */
export function parseMetaWebhook(payload: unknown): InboundEvent[] {
  const p = o(payload), out: InboundEvent[] = [];
  const platform: Platform | null = p.object === "instagram" ? "instagram" : p.object === "page" ? "facebook" : null;
  if (!platform) return out;
  for (const e of arr(p.entry).map(o)) {
    const account = String(e.id ?? "");
    for (const ch of arr(e.changes).map(o)) {
      const v = o(ch.value);
      if (platform === "instagram" && ch.field === "comments" && typeof v.id === "string" && clean(v.text)) {
        out.push({ platform, kind: "comment", externalId: v.id, threadId: typeof o(v.media).id === "string" ? (o(v.media).id as string) : null, handle: clean(o(v.from).username) || String(o(v.from).id ?? "unknown"), text: clean(v.text), receivedAt: iso(e.time ? Number(e.time) * 1000 : undefined), mediaId: typeof o(v.media).id === "string" ? (o(v.media).id as string) : null, accountId: account });
      }
      if (platform === "facebook" && ch.field === "feed" && v.item === "comment" && v.verb === "add" && typeof v.comment_id === "string" && clean(v.message)) {
        if (String(o(v.from).id ?? "") === account) continue;                                                    // our own Page commenting
        out.push({ platform, kind: "comment", externalId: v.comment_id, threadId: typeof v.post_id === "string" ? v.post_id : null, handle: clean(o(v.from).name) || String(o(v.from).id ?? "unknown"), text: clean(v.message), receivedAt: iso(Number(v.created_time) * 1000), mediaId: typeof v.post_id === "string" ? v.post_id : null, accountId: account });
      }
    }
    for (const m of arr(e.messaging).map(o)) {
      const msg = o(m.message);
      if (typeof msg.mid !== "string" || msg.is_echo === true || !clean(msg.text)) continue;                    // echo = a message we sent; no text = attachment-only (not handled)
      const sender = String(o(m.sender).id ?? "");
      if (!sender || sender === account) continue;
      out.push({ platform, kind: "message", externalId: msg.mid, threadId: sender, handle: sender, text: clean(msg.text), receivedAt: iso(m.timestamp), mediaId: null, accountId: account });
    }
  }
  return out.slice(0, MAX_EVENTS);
}

/** YouTube commentThreads.list response (polling): top-level comments on our videos. Our own channel's comments are skipped. */
export function parseYouTubeThreads(json: unknown, ownChannelId: string): InboundEvent[] {
  const out: InboundEvent[] = [];
  for (const it of arr(o(json).items).map(o)) {
    const top = o(o(o(it.snippet).topLevelComment)), sn = o(top.snippet);
    const text = clean(sn.textOriginal ?? sn.textDisplay), id = typeof top.id === "string" ? top.id : "";
    if (!id || !text || o(sn.authorChannelId).value === ownChannelId) continue;
    out.push({ platform: "youtube", kind: "comment", externalId: id, threadId: typeof it.id === "string" ? it.id : null, handle: clean(sn.authorDisplayName) || "unknown", text, receivedAt: iso(sn.publishedAt), mediaId: typeof sn.videoId === "string" ? sn.videoId : null, accountId: ownChannelId });
  }
  return out.slice(0, MAX_EVENTS);
}

/** One key per external message, used with the unique index (agency_id, channel, external_id) so a redelivered webhook never creates a second row. */
export const dedupeKey = (e: InboundEvent) => `${e.platform}:${e.kind}:${e.externalId}`;

// The messages table only allows these channels today (migration 0001). Facebook, YouTube and TikTok events cannot be stored until a migration widens
// it (needs approval); until then they are reported as "not stored" instead of being forced into the wrong channel.
const STORABLE: Partial<Record<Platform, "instagram">> = { instagram: "instagram" };
export function toMessageRow(e: InboundEvent, agency: string): { ok: true; row: Record<string, unknown> } | { ok: false; reason: string } {
  const channel = STORABLE[e.platform];
  if (!channel) return { ok: false, reason: `channel_not_stored:${e.platform}` };
  return { ok: true, row: { agency_id: agency, lead_id: null, channel, direction: "inbound", body: e.text, external_id: e.externalId, handle: e.handle, is_read: false, created_at: e.receivedAt,
    provenance: { origin: `${e.platform}_${e.kind}`, integration: "meta", accountId: e.accountId, threadId: e.threadId, mediaId: e.mediaId } } };
}

/** May a reply to this event even be proposed right now? Windows follow Meta's documented rules; anything unknown is "no". Replies are always drafts for Ambientar's approval. */
export function replyWindow(e: InboundEvent, now = Date.now()): { allowed: boolean; reason: string; expiresAt: string | null } {
  const at = Date.parse(e.receivedAt); if (!Number.isFinite(at) || at <= 0) return { allowed: false, reason: "unknown receive time", expiresAt: null };
  const end = (ms: number) => new Date(at + ms).toISOString();
  if (e.platform === "instagram" && e.kind === "comment") return now - at <= 7 * 86_400_000 ? { allowed: true, reason: "private reply allowed within 7 days of the comment", expiresAt: end(7 * 86_400_000) } : { allowed: false, reason: "the 7-day private reply window has passed", expiresAt: end(7 * 86_400_000) };
  if ((e.platform === "instagram" || e.platform === "facebook") && e.kind === "message") return now - at <= 24 * 3_600_000 ? { allowed: true, reason: "inside the 24-hour messaging window", expiresAt: end(24 * 3_600_000) } : { allowed: false, reason: "outside the 24-hour messaging window: only an approved template or message tag may be sent", expiresAt: end(24 * 3_600_000) };
  if (e.platform === "facebook" && e.kind === "comment") return { allowed: true, reason: "public reply to a Page comment", expiresAt: null };
  if (e.platform === "youtube") return { allowed: true, reason: "public reply to a comment (needs the youtube.force-ssl permission)", expiresAt: null };
  return { allowed: false, reason: "no reply API is available for this platform", expiresAt: null };
}
