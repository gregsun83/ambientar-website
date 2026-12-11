import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { parseMetaWebhook } from "@/lib/connect/inbound";
import { repo } from "@/lib/dash/repo";
import { systemAccess } from "@/lib/dash/access";

// Real inbound messages always go to the REAL workspace, never the demo one.
const enqueue = (e: { key: string; channel: "whatsapp" | "instagram" | "facebook"; thread: string; name: string; text: string; at: string; accountId: string; demo: boolean }) => repo.runCommand(systemAccess(), { t: "ingest", ...e });

export const dynamic = "force-dynamic";

// Meta webhook for Instagram DMs, Facebook Page messages and WhatsApp Cloud API. Verification handshake + signature check follow Tony's tested adapter.
// Inactive until META_VERIFY_TOKEN and META_APP_SECRET are set and Meta is pointed here (production phase: needs a public https address).
function verifySig(raw: string, header: string | null, secret: string) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const want = crypto.createHmac("sha256", secret).update(raw).digest("hex"), got = header.slice(7);
  return got.length === want.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
export function GET(req: Request) {
  const q = new URL(req.url).searchParams, tok = process.env.META_VERIFY_TOKEN;
  return tok && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === tok ? new Response(q.get("hub.challenge") ?? "", { status: 200 }) : new Response("forbidden", { status: 403 });
}
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySig(raw, req.headers.get("x-hub-signature-256"), process.env.META_APP_SECRET ?? "")) return new Response("bad signature", { status: 401 });
  let body: unknown; try { body = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  for (const e of parseMetaWebhook(body)) {   // authenticated by the provider signature above, independent of any user session
    if (e.kind !== "message") continue;   // comments are not conversations in this milestone
    await enqueue({ key: `${e.platform}:${e.externalId}`, channel: e.platform === "instagram" ? "instagram" : "facebook", thread: e.threadId ?? e.handle, name: e.handle, text: e.text, at: e.receivedAt, accountId: e.platform, demo: false });
  }
  // WhatsApp Cloud API payloads
  const wa = body as { object?: string; entry?: { changes?: { value?: { messages?: { id?: string; from?: string; timestamp?: string; text?: { body?: string } }[]; contacts?: { profile?: { name?: string } }[] } }[] }[] };
  if (wa.object === "whatsapp_business_account") for (const en of wa.entry ?? []) for (const ch of en.changes ?? []) for (const m of ch.value?.messages ?? []) {
    if (!m.id || !m.from || !m.text?.body) continue;
    await enqueue({ key: `wa:${m.id}`, channel: "whatsapp", thread: m.from, name: ch.value?.contacts?.[0]?.profile?.name ?? m.from, text: m.text.body.slice(0, 2000), at: new Date(Number(m.timestamp ?? 0) * 1000 || Date.now()).toISOString(), accountId: "whatsapp", demo: false });
  }
  return NextResponse.json({ ok: true });
}
