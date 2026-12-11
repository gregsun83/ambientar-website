import { NextResponse } from "next/server";
import { isPlatform } from "@/lib/connect/platforms";
import { choosePage } from "@/lib/connect/oauth";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";

export const dynamic = "force-dynamic";
// Cecilia picked which Facebook Page to use: keep only that Page's (encrypted) token.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const g = await guard(req); if ("res" in g) return g.res;
  const { id } = params;
  if (!isPlatform(id)) return NextResponse.json({ error: "unknown_provider" }, { status: 404 });
  const b = (await req.json().catch(() => ({}))) as { pageId?: string };
  const ok = await repo.mutateConns(g.a, (conns) => { const c = conns[id]?.social; const n = c && b.pageId ? choosePage(c, b.pageId) : null; if (!n) return false; conns[id] = { ...conns[id], social: n }; return true; });
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "invalid_page" }, { status: 400 });
}
