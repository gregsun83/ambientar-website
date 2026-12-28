import { randomUUID, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { guard } from "@/lib/dash/guard";
import { cleanMaqueta, MAQUETA_TEMPLATE } from "@/lib/maqueta.mjs";
import { fileResponse, studio, type FileMeta } from "@/lib/studio/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const NO_STORE = { "Cache-Control": "no-store" };
const KINDS = new Set(["reel", "carousel", "captions", "campaign", "enhance"]);
const MIMES = new Set(["image/jpeg", "image/png", "video/mp4", "video/quicktime"]);
const UUID = /^[0-9a-f-]{36}$/;

const fail = (e: unknown) => {
  const m = e instanceof Error ? e.message : "";
  const installed = !m.includes("studio_not_installed");
  const error = !installed ? "El estudio todavía no está activado en el sitio. Avísale a Greg."
    : m.includes("studio_quota") ? "El espacio de archivos está lleno. Borra archivos que ya no uses." : "No se pudo completar. Inténtalo de nuevo.";
  return NextResponse.json({ error, installed }, { status: 503, headers: NO_STORE });
};

// GET ?file=<id> streams one of the workspace's files to its member. Plain GET returns jobs, files, inquiries and the state of the media computer.
export async function GET(req: Request) {
  const g = await guard(); if ("res" in g) return g.res;
  const id = new URL(req.url).searchParams.get("file");
  try {
    if (id) {
      const m = UUID.test(id) ? await studio<FileMeta | null>(g.a, "file_meta", { id }) : null;
      if (!m?.done) return new Response("Not found", { status: 404 });
      return fileResponse(req, m, (seq) => studio<string | null>(g.a, "chunk_get", { id, seq }), "private, max-age=3600");
    }
    const [jobs, files, worker, inquiries] = await Promise.all([
      studio(g.a, "jobs"), studio(g.a, "files"), studio<{ seenAt: string; info: unknown } | null>(g.a, "worker"),
      g.a.agency === "ambientar" ? studio(g.a, "inquiries") : Promise.resolve([]),
    ]);
    return NextResponse.json({ installed: true, jobs, files, inquiries, worker: worker ? { online: Date.now() - Date.parse(worker.seenAt) < 90_000, seenAt: worker.seenAt, info: worker.info } : null }, { headers: NO_STORE });
  } catch (e) { return fail(e); }
}

export async function POST(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const op = String(b.op ?? ""), id = String(b.id ?? "");
  try {
    if (op === "file_new") {
      if (!MIMES.has(String(b.mime)) || !(Number(b.size) > 0 && Number(b.size) <= 83_886_080)) return NextResponse.json({ error: "Solo fotos (JPG, PNG) y videos (MP4, MOV) de hasta 80 MB." }, { status: 400 });
      const fileId = randomUUID();
      await studio(g.a, "file_new", { id: fileId, name: b.name, mime: b.mime, size: Number(b.size) });
      return NextResponse.json({ id: fileId });
    }
    if (op === "job_new") {
      let input = (b.input ?? {}) as Record<string, unknown>;
      // the maqueta needs no uploads, so only its known, checked fields are stored
      if (input.template === MAQUETA_TEMPLATE) {
        if (b.kind !== "reel") return NextResponse.json({ error: "No se pudo crear el pedido." }, { status: 400 });
        try { input = { ...cleanMaqueta(input), project: String(input.project ?? "").slice(0, 120), title: `Maqueta de ecoturismo · ${input.landscape === "playa" ? "Playa" : "Selva"}` }; }
        catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
      }
      const text = JSON.stringify(input);
      if (!KINDS.has(String(b.kind)) || text.length > 8000) return NextResponse.json({ error: "No se pudo crear el pedido." }, { status: 400 });
      const key = createHash("sha256").update(String(b.kind) + text).digest("hex");
      return NextResponse.json({ job: await studio(g.a, "job_new", { id: randomUUID(), kind: b.kind, key, input }) });
    }
    if (!["chunk_put", "file_done", "file_delete", "file_publish", "job_retry", "job_cancel", "inquiry_done"].includes(op) || !UUID.test(id)) return NextResponse.json({ error: "bad_request" }, { status: 400 });
    if (op === "file_publish" && !g.a.canApprove) return NextResponse.json({ error: "owner_approval_required" }, { status: 403 });
    await studio(g.a, op, { id, seq: b.seq, data: b.data });
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e); }
}
