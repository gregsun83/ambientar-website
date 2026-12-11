import { NextResponse } from "next/server";
import { isPlatform } from "@/lib/connect/platforms";
import { choosePage } from "@/lib/connect/oauth";
import { getWs } from "@/lib/dash/workspace";
import { mutate } from "@/lib/connect/store";

export const dynamic = "force-dynamic";
// Cecilia picked which Facebook Page to use: keep only that Page's (encrypted) token.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const { id } = params;
  if (!isPlatform(id)) return NextResponse.json({ error: "unknown_provider" }, { status: 404 });
  const b = (await req.json().catch(() => ({}))) as { pageId?: string };
  const ok = mutate(getWs(), (db) => { const c = db.conns[id]?.social; const n = c && b.pageId ? choosePage(c, b.pageId) : null; if (!n) return false; db.conns[id] = { ...db.conns[id], social: n }; return true; });
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "invalid_page" }, { status: 400 });
}
