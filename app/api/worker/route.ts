import { NextResponse } from "next/server";
import { asWorker } from "@/lib/studio/store";

// The local media computer calls this (outbound only). Authorised by its own token; the database checks it again.
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const OPS = new Set(["beat", "claim", "progress", "complete", "fail", "file_new", "chunk_put", "chunk_get", "file_done", "file_meta"]);

export async function POST(req: Request) {
  const token = /^Bearer ([A-Za-z0-9_-]{24,200})$/.exec(req.headers.get("authorization") ?? "")?.[1];
  const b = (await req.json().catch(() => null)) as { op?: string; args?: Record<string, unknown> } | null;
  if (process.env.AMBIENTAR_DASHBOARD !== "on" || !token || !b?.op || !OPS.has(b.op)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try { return NextResponse.json({ data: await asWorker(token, b.op, b.args ?? {}) }, { headers: { "Cache-Control": "no-store" } }); }
  catch (e) {
    const m = e instanceof Error ? e.message : "";
    return NextResponse.json({ error: m }, { status: m === "Access denied" ? 401 : 409 });
  }
}
