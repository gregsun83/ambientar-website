import { NextResponse } from "next/server";
import { env, isProvider, viewOf } from "@/lib/connect/accounts";
import { decryptSecret } from "@/lib/connect/oauth";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";
import { encKey, liveSendEnabled } from "@/lib/connect/store";

export const dynamic = "force-dynamic";
const G = "https://graph.facebook.com/v21.0", IG = "https://graph.instagram.com/v21.0";

// Sends Cecilia's reply through a REAL connected account. Off unless AMBIENTAR_LIVE_SEND=on. Never used for demo accounts.
// Adapted from Tony's Meta adapter (Instagram private reply) and Gmail send-only authorization; the Messenger/WhatsApp/Gmail sends here have not run against a real account yet.
export async function POST(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  const b = (await req.json().catch(() => null)) as { accountId?: string; to?: string; text?: string } | null;
  if (!b || !isProvider(b.accountId) || !b.to || !b.text?.trim()) return NextResponse.json({ ok: false, reason: "bad_request" }, { status: 400 });
  if (!liveSendEnabled()) return NextResponse.json({ ok: false, reason: "live_send_off" }, { status: 409 });
  const conn = (await repo.conns(g.a))[b.accountId];
  if (!conn || conn.demo) return NextResponse.json({ ok: false, reason: "not_connected" }, { status: 409 });
  const v = viewOf(b.accountId, conn), key = encKey() ?? undefined, text = b.text.slice(0, 2000);
  if (v.messages !== "available" && v.messages !== "send_only") return NextResponse.json({ ok: false, reason: "messages_not_authorized" }, { status: 409 });
  const post = async (url: string, headers: Record<string, string>, body: string) => { try { const r = await fetch(url, { method: "POST", headers, body }); return r.ok; } catch { return false; } };
  let ok = false;
  const token = decryptSecret(conn.social?.token, key);
  if (b.accountId === "facebook" && token && conn.social) ok = await post(`${G}/${encodeURIComponent(conn.social.account.id)}/messages`, { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, JSON.stringify({ recipient: { id: b.to }, messaging_type: "RESPONSE", message: { text } }));
  else if (b.accountId === "instagram" && token && conn.social) ok = await post(`${IG}/${encodeURIComponent(conn.social.account.id)}/messages`, { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, JSON.stringify({ recipient: { id: b.to }, message: { text } }));
  else if (b.accountId === "whatsapp") { const e = env(); ok = await post(`${G}/${encodeURIComponent(e.WHATSAPP_PHONE_NUMBER_ID ?? "")}/messages`, { "Content-Type": "application/json", Authorization: `Bearer ${e.WHATSAPP_ACCESS_TOKEN}` }, JSON.stringify({ messaging_product: "whatsapp", to: b.to.replace(/\D/g, ""), type: "text", text: { body: text } })); }
  else if (b.accountId === "gmail" && conn.gmail) {
    const e = env(), refresh = decryptSecret(conn.gmail.refresh, key);
    if (refresh && e.EMAIL_OAUTH_CLIENT_ID && e.EMAIL_OAUTH_CLIENT_SECRET) {
      try {
        const t = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: e.EMAIL_OAUTH_CLIENT_ID, client_secret: e.EMAIL_OAUTH_CLIENT_SECRET, refresh_token: refresh, grant_type: "refresh_token" }).toString() });
        const at = ((await t.json().catch(() => ({}))) as { access_token?: string }).access_token;
        if (at) {
          const mime = `To: ${b.to.replace(/[\r\n]/g, "")}\r\nSubject: =?UTF-8?B?${Buffer.from("Re: su consulta | AMBIENTAR").toString("base64")}?=\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${text}`;
          ok = await post("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", { "Content-Type": "application/json", Authorization: `Bearer ${at}` }, JSON.stringify({ raw: Buffer.from(mime).toString("base64url") }));
        }
      } catch { ok = false; }
    }
  }
  return NextResponse.json({ ok, reason: ok ? undefined : "provider_rejected" }, { status: ok ? 200 : 502 });
}
