import { NextResponse } from "next/server";
import { isProvider, viewOf } from "@/lib/connect/accounts";
import { isPlatform } from "@/lib/connect/platforms";
import { decryptSecret } from "@/lib/connect/oauth";
import { publishTo } from "@/lib/connect/publishers";
import { encKey, livePublishEnabled, siteUrl } from "@/lib/connect/store";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";
import type { PostResult } from "@/lib/dash/types";

export const dynamic = "force-dynamic";

// Publishes a post that is APPROVED IN THE DATABASE (the browser's claim is not trusted) to its chosen accounts.
// Per target: the account must be connected in this workspace and hold the publishing permission.
// Demo accounts are simulated. Real accounts publish only when AMBIENTAR_LIVE_PUBLISH=on and the image is a public https link.
export async function POST(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  const a = g.a;
  const b = (await req.json().catch(() => null)) as { postId?: string } | null;
  const post = b?.postId ? (await repo.loadState(a)).posts.find((p) => p.id === b.postId) : undefined;
  if (!post) return NextResponse.json({ error: "post_not_found" }, { status: 404 });
  if (post.status !== "aprobado") return NextResponse.json({ error: "not_approved" }, { status: 409 });
  const targets = post.targets.filter(isProvider);
  if (!targets.length) return NextResponse.json({ error: "no_targets" }, { status: 400 });
  const conns = await repo.conns(a), key = encKey() ?? undefined, at = new Date().toISOString(), results: PostResult[] = [];
  const first = post.imageUrl.split(/\s+/)[0];
  const image = first ? (first.startsWith("http") ? first : `${siteUrl()}${first}`) : null;
  for (const t of targets) {
    const conn = conns[t], v = viewOf(t, conn);
    if (!conn || v.state !== "connected") { results.push({ target: t, ok: false, mode: "real", at, detail: "La cuenta no está conectada." }); continue; }
    const mode = conn.demo ? "demo" : "real";
    if (v.publish === "off" || v.publish === "n/a") { results.push({ target: t, ok: false, mode, at, detail: "Esta cuenta no tiene permiso de publicación." }); continue; }
    if (v.media === "video") { results.push({ target: t, ok: false, mode, at, detail: "Esta plataforma solo recibe video; la publicación es una imagen." }); continue; }
    if (conn.demo) { results.push({ target: t, ok: true, mode: "demo", at, detail: `Simulado en ${v.account?.name ?? v.label}. No se publicó nada.` }); continue; }
    if (!livePublishEnabled()) { results.push({ target: t, ok: false, mode: "real", at, detail: "La publicación real está apagada en este servidor (AMBIENTAR_LIVE_PUBLISH). No se publicó nada." }); continue; }
    if (!isPlatform(t) || !conn.social) { results.push({ target: t, ok: false, mode: "real", at, detail: "Cuenta sin publicación." }); continue; }
    if (!image || !image.startsWith("https://")) { results.push({ target: t, ok: false, mode: "real", at, detail: "La plataforma necesita una imagen con enlace público https. No se publicó nada." }); continue; }
    const token = decryptSecret(conn.social.token, key);
    if (!token) { results.push({ target: t, ok: false, mode: "real", at, detail: "No se pudo leer el acceso guardado: vuelve a conectar la cuenta." }); continue; }
    const r = await publishTo(fetch as never, { platform: t, token, accountId: conn.social.account.id, scopes: conn.social.scopes, caption: post.caption, title: post.title, imageUrl: image, privateOnly: false });
    results.push(r.ok ? { target: t, ok: true, mode: "real", at, detail: `Publicado (${r.visibility}${r.verified ? ", verificado" : ", sin verificar"}).`, url: r.url } : { target: t, ok: false, mode: "real", at, detail: `La plataforma no publicó (${r.reason}).` });
  }
  const out = await repo.runCommand(a, { t: "recordPublish", id: post.id, results });
  return NextResponse.json({ results, state: out.state });
}
