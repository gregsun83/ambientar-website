import { NextResponse } from "next/server";
import { bufferQuery } from "@/lib/connect/buffer";
import { decryptSecret } from "@/lib/connect/oauth";
import { encKey } from "@/lib/connect/store";
import { bufferId } from "@/lib/dash/publishing";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";

export const maxDuration = 60;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
type Found = { post: { status: string; sentAt?: string | null; externalLink?: string | null; error?: { message: string } | null; metrics?: { name: string; value: number }[] | null } };

/** { postId } asks Buffer what really happened; { postId, cancel: true } removes a scheduled publication. */
export async function POST(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  if (!g.a.protected || g.a.ws !== "real") return fail("Solo disponible en el espacio real.", 403);
  const body = await req.json().catch(() => null);
  const post = (await repo.loadState(g.a)).posts.find((p) => p.id === body?.postId);
  const id = post && bufferId(post);
  const key = decryptSecret((await repo.conns(g.a)).buffer?.buffer?.token, encKey() ?? undefined);
  if (!post || !id || !key) return fail("No hay nada que comprobar para esta publicación.", 409);

  if (body.cancel === true) {
    if (!g.a.canApprove) return fail("Solo Cecilia puede cancelar.", 403);
    try {
      const r = await bufferQuery<{ deletePost: { __typename: string } }>(key, "mutation($input:DeletePostInput!){deletePost(input:$input){__typename}}", { input: { id } });
      if (r.deletePost.__typename !== "DeletePostSuccess") return fail("Buffer no permitió cancelarla. Revísala en Buffer.", 409);
    } catch { return fail("No pudimos cancelarla. Cancélala directamente en Buffer.", 502); }
    const out = await repo.runCommand(g.a, { t: "cancelBuffer", id: post.id });
    return NextResponse.json({ state: out.state, message: "Cancelada en Buffer. Volvió a Borradores." });
  }

  const query = (extra: string) => bufferQuery<Found>(key, `query($input:PostInput!){post(input:$input){status sentAt externalLink error{message} ${extra}}}`, { input: { id } });
  let found: Found;
  try { found = await query("metrics{name value}").catch(() => query("")); }
  catch { return fail("Buffer no nos dejó comprobarla. Puede que la clave no tenga el permiso de lectura (posts:read).", 502); }
  const p = found.post;
  const sent = p.status === "sent", broken = p.status === "error" || Boolean(p.error);
  if (!sent && !broken) return NextResponse.json({ message: p.status === "scheduled" ? "Sigue programada en Buffer." : `Buffer todavía no la ha publicado (estado: ${p.status}).` });
  const numbers = (p.metrics ?? []).filter((m) => m.value > 0).slice(0, 8).map((m) => `${m.name}: ${m.value}`).join(" · ");
  const detail = broken ? `No se publicó. Buffer dice: ${p.error?.message ?? "error sin detalle"}` : `Confirmada por Buffer.${numbers ? " " + numbers : ""}`;
  const link = p.externalLink && /^https:\/\//.test(p.externalLink) ? p.externalLink : null;
  const out = await repo.runCommand(g.a, { t: "deliveryBuffer", id: post.id, ok: !broken, at: p.sentAt ?? new Date().toISOString(), detail, url: link });
  return NextResponse.json({ state: out.state, message: detail });
}
