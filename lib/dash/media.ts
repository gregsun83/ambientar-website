import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { dataDriver } from "../auth/config";
import { supabaseEnv, userClient } from "../auth/supabase";
import { db } from "./db";
import type { Access } from "./access";

// Photos Cecilia uploads for publications. Instagram/Buffer must fetch them without signing in, so each one is public at an unguessable address.
// Local: SQLite. Hosted: db/migrations/0003_ambientar_media.sql (must be applied before upload works in production).
export const MAX_PHOTO_BYTES = 2_000_000;
const ID = /^[0-9a-f-]{36}$/;

export async function saveMedia(a: Access, bytes: Buffer): Promise<string> {
  const id = randomUUID();
  if (dataDriver() === "supabase") {
    const { error } = await userClient().rpc("ambientar_media_put", { p_agency: a.agency, p_id: id, p_data: bytes.toString("base64") });
    if (error) throw new Error("media_put failed: " + error.code);
  } else db().prepare("INSERT INTO media(id, workspace, data, created_at) VALUES (?,?,?,?)").run(id, a.ws, bytes, new Date().toISOString());
  return `/api/media/${id}.jpg`;
}

export async function readMedia(file: string): Promise<Buffer | null> {
  const id = file.replace(/\.jpg$/, "");
  if (!ID.test(id)) return null;
  if (dataDriver() === "supabase") {
    const e = supabaseEnv();
    if (!e.url || !e.pub || !e.appKey) return null;
    const anon = createClient(e.url, e.pub, { global: { headers: { "x-ambientar-key": e.appKey } }, auth: { persistSession: false } });
    const { data } = await anon.rpc("ambientar_media_get", { p_id: id });
    return typeof data === "string" ? Buffer.from(data, "base64") : null;
  }
  const row = db().prepare("SELECT data FROM media WHERE id=?").get(id) as { data?: Uint8Array } | undefined;
  return row?.data ? Buffer.from(row.data) : null;
}
