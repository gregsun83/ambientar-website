// One entry point for studio data. Hosted: the three SQL functions of migration 0004. Local: the SQLite twin.
import { createClient } from "@supabase/supabase-js";
import { dataDriver } from "../auth/config";
import { supabaseEnv, userClient } from "../auth/supabase";
import type { Access } from "../dash/access";
import * as local from "./sqlite";

export const CHUNK = 2_000_000;
type P = Record<string, unknown>;

async function rpc<T>(client: ReturnType<typeof userClient>, fn: string, args: P): Promise<T> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(error.code === "PGRST202" ? "studio_not_installed" : error.message);
  return data as T;
}
function anon(extra: Record<string, string> = {}) {
  const e = supabaseEnv();
  if (!e.url || !e.pub || !e.appKey) throw new Error("studio_not_installed");
  return createClient(e.url, e.pub, { global: { headers: { "x-ambientar-key": e.appKey, ...extra } }, auth: { persistSession: false } });
}
export async function studio<T = unknown>(a: Access, op: string, p: P = {}): Promise<T> {
  if (dataDriver() !== "supabase") return local.member(op, a.agency, p) as T;
  return rpc<T>(userClient(), "ambientar_studio", { p_op: op, p_agency: a.agency, p });
}
export async function asWorker<T = unknown>(token: string, op: string, p: P): Promise<T> {
  if (dataDriver() !== "supabase") {
    if (!process.env.AMBIENTAR_WORKER_TOKEN || token !== process.env.AMBIENTAR_WORKER_TOKEN) throw new Error("Access denied");
    return local.worker(op, p) as T;
  }
  return rpc<T>(anon({ "x-ambientar-worker": token }) as ReturnType<typeof userClient>, "ambientar_worker", { p_op: op, p });
}
export async function asPublic<T = unknown>(op: string, p: P = {}): Promise<T> {
  if (dataDriver() !== "supabase") return local.publicOp(op, p) as T;
  return rpc<T>(anon() as ReturnType<typeof userClient>, "ambientar_public", { p_op: op, p });
}

export interface FileMeta { id: string; name: string; mime: string; size: number; chunks: number; public: boolean; done: boolean; createdAt: string }

/** Stream a stored file, honouring one byte range (phones need it to play video). `read` fetches chunk n as base64. */
export function fileResponse(req: Request, m: FileMeta, read: (seq: number) => Promise<string | null>, cache: string): Response {
  let start = 0, end = m.size - 1, status = 200;
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (r && (r[1] || r[2])) {
    start = r[1] ? Number(r[1]) : Math.max(0, m.size - Number(r[2]));
    end = r[1] && r[2] ? Math.min(Number(r[2]), m.size - 1) : m.size - 1;
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${m.size}` } });
    status = 206;
  }
  let at = start;
  const body = new ReadableStream<Uint8Array>({
    async pull(c) {
      if (at > end) return c.close();
      const seq = Math.floor(at / CHUNK), b64 = await read(seq);
      if (!b64) return c.error(new Error("missing chunk"));
      const piece = Buffer.from(b64, "base64").subarray(at - seq * CHUNK, Math.min(CHUNK, end - seq * CHUNK + 1));
      if (!piece.length) return c.error(new Error("short chunk"));
      at += piece.length;
      c.enqueue(new Uint8Array(piece));
    },
  });
  return new Response(body, { status, headers: { "Content-Type": m.mime, "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes", "Cache-Control": cache, "X-Content-Type-Options": "nosniff", ...(status === 206 ? { "Content-Range": `bytes ${start}-${end}/${m.size}` } : {}) } });
}
