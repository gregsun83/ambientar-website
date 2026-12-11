import { NextResponse } from "next/server";
import { isProvider, viewOf } from "@/lib/connect/accounts";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";

export const dynamic = "force-dynamic";
const SAMPLES = [
  { name: "Luis Batista (demo)", text: "Buenas, vi sus proyectos en Instagram. ¿Hacen remodelaciones de casas antiguas en Casco Antiguo?" },
  { name: "Andrea Quirós (demo)", text: "Hola, queremos construir cabañas modulares en Boquete. ¿Cuál es el primer paso?" },
  { name: "Familia Rojas (demo)", text: "Buen día. Tenemos un terreno de 1,200 m² y queremos una casa eficiente. ¿Pueden visitarlo?" },
];
// Demo only: files a clearly-labelled sample message into the DEMO workspace as if it had arrived through a connected DEMO account.
export async function POST(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  const a = g.a;
  if (a.ws !== "demo") return NextResponse.json({ error: "demo_workspace_only" }, { status: 409 });
  const b = (await req.json().catch(() => ({}))) as { accountId?: string };
  if (!isProvider(b.accountId)) return NextResponse.json({ error: "unknown_provider" }, { status: 404 });
  const conn = (await repo.conns(a))[b.accountId], v = viewOf(b.accountId, conn);
  if (!conn?.demo || (v.messages !== "available" && v.messages !== "review")) return NextResponse.json({ error: "demo_messaging_not_connected" }, { status: 409 });
  const n = Math.floor(Math.random() * 1e9), s = SAMPLES[n % SAMPLES.length];
  const channel = b.accountId === "whatsapp" ? "whatsapp" : b.accountId === "instagram" ? "instagram" : "facebook";
  await repo.runCommand(a, { t: "ingest", key: `demo-${Date.now()}-${n}`, channel, thread: `demo-${n % 100000}`, name: s.name, text: s.text, at: new Date().toISOString(), accountId: b.accountId, demo: true });
  return NextResponse.json({ ok: true });
}
