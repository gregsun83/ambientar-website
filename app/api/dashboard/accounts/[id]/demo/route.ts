import { NextResponse } from "next/server";
import { demoConnFor, isProvider } from "@/lib/connect/accounts";
import { isPlatform } from "@/lib/connect/platforms";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";
import { demoAccountsAllowed, encKey } from "@/lib/connect/store";
import type { PermSet } from "@/lib/connect/oauth";

export const dynamic = "force-dynamic";
// Completes the SIMULATED consent screen. Creates a demo account flagged `demo`; no platform is contacted and no real token exists.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const g = await guard(req); if ("res" in g) return g.res;
  const a = g.a, { id } = params;
  if (!isProvider(id)) return NextResponse.json({ error: "unknown_provider" }, { status: 404 });
  if (a.ws !== "demo") return NextResponse.json({ error: "use_demo_workspace" }, { status: 409 });
  if (!demoAccountsAllowed()) return NextResponse.json({ error: "demo_off" }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { set?: string };
  const set: PermSet = b.set === "messages" ? "messages" : "publish";
  const key = encKey(); if (!key) return NextResponse.json({ error: "no_key" }, { status: 500 });
  const now = new Date().toISOString();
  if (isPlatform(id)) {
    const conn = demoConnFor(id, set, key);
    await repo.mutateConns(a, (c) => { c[id] = { social: conn, demo: true }; });
    return NextResponse.json({ ok: true, code: conn.stage === "choose_page" ? "choose_page" : set === "messages" ? "connected_messages" : "connected" });
  }
  await repo.mutateConns(a, (c) => { c[id] = id === "whatsapp" ? { whatsapp: { name: "AMBIENTAR (WhatsApp demo)", number: "+507 0000-0000", at: now }, demo: true } : { gmail: { refresh: "demo", at: now, email: "demo@ambientar.invalid" }, demo: true }; });
  return NextResponse.json({ ok: true, code: "connected" });
}
