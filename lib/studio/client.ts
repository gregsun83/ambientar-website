"use client";
import { useCallback, useEffect, useState } from "react";

export interface StudioFile { id: string; name: string; mime: string; size: number; createdAt: string; public: boolean }
export interface OutFile { id: string; url: string; mime: string; name: string; role: "video" | "cover" | "slide"; size: number }
export interface Piece { platform: string; lang: string; hook?: string; caption: string; cta?: string; hashtags?: string[]; title?: string; script?: string; theme?: string; format?: string; date?: string }
export interface Job {
  id: string; kind: "reel" | "carousel" | "captions" | "campaign" | "enhance"; status: "queued" | "running" | "done" | "failed" | "cancelled"; progress: number; message: string; createdAt: string;
  input: { title?: string; project?: string; brief?: string; format?: string; files?: string[]; template?: string; landscape?: "selva" | "playa" };
  output: { files?: OutFile[]; pieces?: Piece[]; engine?: { render?: string; narration?: boolean; note?: string; upscaled?: { on: string }[] } } | null;
}
export interface Inquiry { id: string; name: string; contact: string; message: string; service: string; source: string; createdAt: string }
export interface StudioState { installed: boolean; jobs: Job[]; files: StudioFile[]; inquiries: Inquiry[]; worker: { online: boolean; seenAt: string } | null; error?: string }

export async function studioPost<T = { ok: boolean }>(body: Record<string, unknown>): Promise<T> {
  const r = await fetch("/api/studio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error && j.error.includes(" ") ? j.error : "No se pudo completar. Revisa tu internet e inténtalo de nuevo.");
  return j;
}

/** The studio's jobs, files and computer status. Refreshes by itself while something is being made. */
export function useStudio() {
  const [state, setState] = useState<StudioState | null>(null);
  const reload = useCallback(async () => {
    try {
      const r = await fetch("/api/studio", { cache: "no-store" });
      const j = (await r.json()) as StudioState;
      setState(r.ok ? j : { installed: j.installed !== false, jobs: [], files: [], inquiries: [], worker: null, error: j.error });
    } catch { setState((s) => s ?? { installed: true, jobs: [], files: [], inquiries: [], worker: null, error: "No hay conexión." }); }
  }, []);
  const busy = state?.jobs.some((j) => j.status === "queued" || j.status === "running");
  useEffect(() => {
    void reload();
    const t = setInterval(() => void reload(), busy ? 4000 : 30_000);
    return () => clearInterval(t);
  }, [reload, busy]);
  return { state, reload };
}

const CHUNK = 2_000_000;
const b64 = (blob: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

/** Photos are reduced to 2160 px before leaving the phone; videos go as they are. */
async function prepare(file: File): Promise<{ blob: Blob; mime: string }> {
  if (file.type.startsWith("video/")) return { blob: file, mime: file.type };
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 2160 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return { blob: await new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("canvas"))), "image/jpeg", 0.88)), mime: "image/jpeg" };
  } finally { URL.revokeObjectURL(url); }
}

export async function uploadFile(file: File, onProgress: (fraction: number) => void): Promise<string> {
  const { blob, mime } = await prepare(file);
  if (blob.size > 83_886_080) throw new Error(`${file.name} pesa más de 80 MB. Recorta el video e inténtalo de nuevo.`);
  const { id } = await studioPost<{ id: string }>({ op: "file_new", name: file.name, mime, size: blob.size });
  for (let seq = 0; seq * CHUNK < blob.size; seq++) {
    await studioPost({ op: "chunk_put", id, seq, data: await b64(blob.slice(seq * CHUNK, (seq + 1) * CHUNK)) });
    onProgress(Math.min(1, ((seq + 1) * CHUNK) / blob.size));
  }
  await studioPost({ op: "file_done", id });
  return id;
}
