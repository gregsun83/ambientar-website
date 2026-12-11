import { NextResponse } from "next/server";
import { isProvider, viewOf } from "@/lib/connect/accounts";
import { isPlatform } from "@/lib/connect/platforms";
import { decryptSecret } from "@/lib/connect/oauth";
import { publishTo } from "@/lib/connect/publishers";
import { encKey, livePublishEnabled, readDb, siteUrl } from "@/lib/connect/store";

export const dynamic = "force-dynamic";
type R = { target: string; ok: boolean; mode: "demo" | "real"; at: string; detail: string; url?: string | null };

// Publishes an APPROVED post to the chosen accounts. Per target: the account must be connected and hold the publishing permission.
// Demo accounts are simulated (nothing leaves this server). Real accounts publish only when AMBIENTAR_LIVE_PUBLISH=on and the image is a public https link.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { caption?: string; title?: string; imageUrl?: string; targets?: unknown; approved?: boolean } | null;
  if (!b || typeof b.caption !== "string" || !b.caption.trim()) return NextResponse.json({ error: "caption_required" }, { status: 400 });
  if (b.approved !== true) return NextResponse.json({ error: "not_approved" }, { status: 409 });
  const targets = Array.isArray(b.targets) ? b.targets.filter(isProvider) : [];
  if (!targets.length) return NextResponse.json({ error: "no_targets" }, { status: 400 });
  const db = readDb(), key = encKey() ?? undefined, at = new Date().toISOString(), results: R[] = [];
  const image = b.imageUrl ? (b.imageUrl.startsWith("http") ? b.imageUrl : `${siteUrl()}${b.imageUrl}`) : null;
  for (const t of targets) {
    const conn = db.conns[t], v = viewOf(t, conn);
    if (!conn || v.state !== "connected") { results.push({ target: t, ok: false, mode: "real", at, detail: "La cuenta no está conectada." }); continue; }
    if (v.publish === "off" || v.publish === "n/a") { results.push({ target: t, ok: false, mode: conn.demo ? "demo" : "real", at, detail: "Esta cuenta no tiene permiso de publicación." }); continue; }
    if (v.media === "video") { results.push({ target: t, ok: false, mode: conn.demo ? "demo" : "real", at, detail: "Esta plataforma solo recibe video; la publicación es una imagen." }); continue; }
    if (conn.demo) { results.push({ target: t, ok: true, mode: "demo", at, detail: `Simulado en ${v.account?.name ?? v.label}. No se publicó nada.` }); continue; }
    if (!livePublishEnabled()) { results.push({ target: t, ok: false, mode: "real", at, detail: "La publicación real está apagada en este servidor (AMBIENTAR_LIVE_PUBLISH). No se publicó nada." }); continue; }
    if (!isPlatform(t) || !conn.social) { results.push({ target: t, ok: false, mode: "real", at, detail: "Cuenta sin publicación." }); continue; }
    if (!image || !image.startsWith("https://")) { results.push({ target: t, ok: false, mode: "real", at, detail: "La plataforma necesita una imagen con enlace público https. No se publicó nada." }); continue; }
    const token = decryptSecret(conn.social.token, key);
    if (!token) { results.push({ target: t, ok: false, mode: "real", at, detail: "No se pudo leer el acceso guardado: vuelve a conectar la cuenta." }); continue; }
    const r = await publishTo(fetch as never, { platform: t, token, accountId: conn.social.account.id, scopes: conn.social.scopes, caption: b.caption, title: b.title, imageUrl: image, privateOnly: false });
    results.push(r.ok ? { target: t, ok: true, mode: "real", at, detail: `Publicado (${r.visibility}${r.verified ? ", verificado" : ", sin verificar"}).`, url: r.url } : { target: t, ok: false, mode: "real", at, detail: `La plataforma no publicó (${r.reason}).` });
  }
  return NextResponse.json({ results });
}
