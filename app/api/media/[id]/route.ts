import { createClient } from "@supabase/supabase-js";
import { dataDriver } from "@/lib/auth/config";
import { supabaseEnv } from "@/lib/auth/supabase";
import { asPublic, fileResponse, type FileMeta } from "@/lib/studio/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Public on purpose: Buffer downloads finished pieces and publication photos from here. Only files marked public; the id is a random UUID.
/** Photos stored before the studio existed (migration 0003). */
async function earlierPhoto(id: string) {
  const e = supabaseEnv();
  if (dataDriver() !== "supabase" || !e.url || !e.pub || !e.appKey) return null;
  const { data } = await createClient(e.url, e.pub, { global: { headers: { "x-ambientar-key": e.appKey } }, auth: { persistSession: false } }).rpc("ambientar_media_get", { p_id: id });
  return typeof data === "string" ? new Response(new Uint8Array(Buffer.from(data, "base64")), { headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff" } }) : null;
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const id = params.id.replace(/\.(jpg|png|mp4|mov)$/, "");
  if (process.env.AMBIENTAR_DASHBOARD !== "on" || !/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const m = await asPublic<FileMeta | null>("file_meta", { id }).catch(() => null);
  if (!m?.done) return (await earlierPhoto(id)) ?? new Response("Not found", { status: 404 });
  return fileResponse(req, m, (seq) => asPublic<string | null>("chunk_get", { id, seq }), "public, max-age=31536000, immutable");
}
