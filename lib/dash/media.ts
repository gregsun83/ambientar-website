import { randomUUID } from "node:crypto";
import { dataDriver } from "../auth/config";
import { userClient } from "../auth/supabase";
import { studio } from "../studio/store";
import type { Access } from "./access";

// A publication photo: stored with the studio files and marked public so Instagram/Buffer can fetch it at an unguessable address.
export const MAX_PHOTO_BYTES = 2_000_000;

export async function saveMedia(a: Access, bytes: Buffer): Promise<string> {
  const id = randomUUID();
  try { await studio(a, "file_new", { id, name: "foto.jpg", mime: "image/jpeg", size: bytes.length }); }
  catch (e) {
    // until migration 0004 is applied, keep using the photo table of migration 0003
    if (dataDriver() !== "supabase" || !(e instanceof Error && e.message === "studio_not_installed")) throw e;
    const { error } = await userClient().rpc("ambientar_media_put", { p_agency: a.agency, p_id: id, p_data: bytes.toString("base64") });
    if (error) throw new Error("media_put failed: " + error.code);
    return `/api/media/${id}.jpg`;
  }
  await studio(a, "chunk_put", { id, seq: 0, data: bytes.toString("base64") });
  await studio(a, "file_done", { id });
  await studio(a, "file_publish", { id });
  return `/api/media/${id}.jpg`;
}
