import { NextResponse } from "next/server";
import { findInstagram } from "@/lib/connect/buffer";
import { encryptSecret } from "@/lib/connect/oauth";
import { encKey } from "@/lib/connect/store";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";

export const dynamic = "force-dynamic";
async function access(req: Request) {
  const g = await guard(req);
  if ("res" in g) return g;
  if (!g.a.protected || g.a.ws !== "real") return { res: NextResponse.json({ error: "Abre el espacio real de Ambientar." }, { status: 403 }) };
  return g;
}
export async function GET(req: Request) {
  const g = await access(req); if ("res" in g) return g.res;
  const c = (await repo.conns(g.a)).buffer?.buffer;
  return NextResponse.json({ name: c?.name ?? null, automatic: c?.automatic ?? false });
}
export async function DELETE(req: Request) {
  const g = await access(req); if ("res" in g) return g.res;
  await repo.mutateConns(g.a, c => { delete c.buffer; });
  return NextResponse.json({ name: null });
}
export async function POST(req: Request) {
  const g = await access(req); if ("res" in g) return g.res;
  const body = await req.json().catch(() => null);
  const key = typeof body?.key === "string" ? body.key.trim() : "";
  const secret = encKey();
  if (!secret || !key || key.length > 4096) return NextResponse.json({ error: "No se pudo guardar la clave." }, { status: 400 });
  try {
    const account = await findInstagram(key);
    if (!account) return NextResponse.json({ error: "Buffer no muestra @ambientar_arquitectura como canal activo para esta clave." }, { status: 422 });
    await repo.mutateConns(g.a, c => { c.buffer = { buffer: { ...account, token: encryptSecret(key, secret) } }; });
    return NextResponse.json({ name: account.name, automatic: account.automatic });
  } catch {
    return NextResponse.json({ error: "No se pudo verificar y guardar la conexión. Revisa la clave y los permisos en Buffer." }, { status: 502 });
  }
}
