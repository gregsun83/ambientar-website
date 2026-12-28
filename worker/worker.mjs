// Ambientar media worker. Run only on the dedicated i7. It polls outbound and renders locally. No port is opened. Settings: %USERPROFILE%\.ambientar-worker.json {"url","token"} or
// AMBIENTAR_WORKER_URL / AMBIENTAR_WORKER_TOKEN. Run: node worker/worker.mjs [--once]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { encoder, probe, renderCarousel, renderVideo, run } from "./render.mjs";
import { stop as stopLlm, writeCopy, draftSlides } from "./llm.mjs";
import { renderSiteStudy } from "./maquetas/ambientar.mjs";
import { MAQUETA_TEMPLATE } from "../lib/maqueta.mjs";

const file = path.join(os.homedir(), ".ambientar-worker.json");
const conf = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
const URL_ = (process.env.AMBIENTAR_WORKER_URL || conf.url || "").replace(/\/$/, ""), TOKEN = process.env.AMBIENTAR_WORKER_TOKEN || conf.token || "";
if (conf.role !== "i7" || conf.host !== os.hostname()) {
  console.error("Ambientar worker is restricted to the configured i7. On the i7 run node worker/setup.mjs --i7.");
  process.exit(2);
}
const NAME = process.env.AMBIENTAR_WORKER_NAME || `${os.hostname()}-ambientar`;
const MEDIA_AUTOMATION = process.env.MEDIA_AUTOMATION_DIR || "E:/PROJECTS/Media_Automation";
const CHUNK = 2_000_000;
if (!URL_ || !TOKEN) { console.error("Missing url/token. See worker/README.md"); process.exit(2); }

async function api(op, args = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(`${URL_}/api/worker`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ op, args: { worker: NAME, ...args } }), signal: AbortSignal.timeout(90_000) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) return j.data;
      throw Object.assign(new Error(`${op}: ${r.status} ${j.error ?? ""}`), { permanent: r.status < 500 });
    } catch (e) {
      if (e.permanent || attempt >= 4) throw e;
      await new Promise((ok) => setTimeout(ok, attempt * 1500));
    }
  }
}

async function download(job, id, dir, i) {
  const m = await api("file_meta", { job, id });
  if (!m?.done) throw Object.assign(new Error("Falta uno de los archivos del pedido."), { final: true });
  const ext = { "image/jpeg": "jpg", "image/png": "png", "video/mp4": "mp4", "video/quicktime": "mov" }[m.mime];
  const out = path.join(dir, `in${i}.${ext}`), fd = fs.openSync(out, "w");
  try { for (let seq = 0; seq < m.chunks; seq++) fs.writeSync(fd, Buffer.from(await api("chunk_get", { job, id, seq }), "base64")); } finally { fs.closeSync(fd); }
  return { path: out, video: m.mime.startsWith("video/") };
}

async function upload(job, file, name, mime, role) {
  const bytes = fs.readFileSync(file), id = crypto.randomUUID();
  await api("file_new", { job, id, name, mime, size: bytes.length });
  for (let seq = 0; seq * CHUNK < bytes.length; seq++) await api("chunk_put", { job, id, seq, data: bytes.subarray(seq * CHUNK, (seq + 1) * CHUNK).toString("base64") });
  await api("file_done", { job, id });
  return { id, name, mime, role, size: bytes.length, url: `/api/media/${id}.${{ "image/jpeg": "jpg", "video/mp4": "mp4" }[mime]}` };
}

/** Enlarge one small photo on the i7 (GPU). If the i7 cannot take it, enlarge locally without AI and say so. */
export async function enhance(photo, dir, i, jobId, log) {
  try {
    const bridge = await import(pathToFileURL(path.join(MEDIA_AUTOMATION, "src/bridge/jobs.mjs")));
    const id = `amb-up-${jobId.slice(0, 8)}-${i}-${Date.now().toString(36)}`;
    bridge.submit({ type: "ai_upscale", inputFiles: [photo], id });
    log(`i7: enviado ${id}`);
    await bridge.wait(id, { timeoutMs: 6 * 60_000, unclaimedMs: 60_000 });
    const done = path.join(bridge.BRIDGE, "finished", "i7", bridge.PROJECT, id);
    const c = JSON.parse(fs.readFileSync(path.join(done, "completion.json"), "utf8"));
    const rel = c.outputs.find((o) => /\.(png|jpe?g)$/i.test(o.rel))?.rel;
    if (!rel) throw new Error("sin imagen de salida");
    const big = path.join(dir, `up${i}.jpg`);
    await run("ffmpeg", ["-y", "-v", "error", "-i", path.join(done, rel), "-vf", "scale='min(2160,iw)':-2", "-q:v", "2", big], dir);
    return { path: big, on: "i7", job: id };
  } catch (e) {
    log(`i7 no disponible para mejorar la foto: ${e.message}`);
    const big = path.join(dir, `up${i}.jpg`);
    await run("ffmpeg", ["-y", "-v", "error", "-i", photo, "-vf", "scale=iw*2:-2:flags=lanczos", "-q:v", "2", big], dir);
    return { path: big, on: "i7" };
  }
}

async function handle(job) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "amb-job-"));
  const log = (m) => console.log(new Date().toISOString(), job.id.slice(0, 8), m);
  let last = { progress: 1, message: "Empezando" };
  const report = (progress, message) => { last = { progress, message }; return api("progress", { job: job.id, ...last }).catch((e) => log(e.message)); };
  const keepAlive = setInterval(() => report(last.progress, last.message), 60_000);
  try {
    await report(2, "Empezando");
    const input = job.input ?? {};
    if (job.kind === "captions" || job.kind === "campaign") {
      await report(20, "Escribiendo textos en el equipo local");
      const out = await writeCopy(job.kind, input);
      await api("complete", { job: job.id, output: { ...out, engine: { text: "modelo local en i7" } } });
    } else if (job.kind === "reel" && input.template === MAQUETA_TEMPLATE) {
      const r = await renderSiteStudy(dir, input, report, log).catch((e) => {
        log(`maqueta: ${e.message}`);
        throw new Error("No se pudo crear la maqueta. Vuelve a intentarlo.");
      });
      if (fs.statSync(r.video).size > 83_886_080) throw Object.assign(new Error("El video salió demasiado pesado."), { final: true });
      await report(88, "Subiendo el video");
      const files = [await upload(job.id, r.video, "maqueta.mp4", "video/mp4", "video"), await upload(job.id, r.cover, "portada.jpg", "image/jpeg", "cover")];
      await api("complete", { job: job.id, output: { files, engine: { render: "i7, procesador", seconds: r.seconds, size: `${r.width}x${r.height}`, narration: r.narrated, music: r.music, note: r.note } } });
    } else {
      const ids = (Array.isArray(input.files) ? input.files : []).slice(0, 20);
      if (!ids.length) throw Object.assign(new Error("El pedido no tiene fotos ni videos."), { final: true });
      const items = [], upscaled = [];
      for (const [i, id] of ids.entries()) {
        await report(3 + Math.round((5 * i) / ids.length), `Recibiendo archivo ${i + 1} de ${ids.length}`);
        const it = await download(job.id, id, dir, i);
        if (!it.video && (input.enhance || job.kind === "enhance")) {
          const s = (await probe(it.path)).streams[0];
          if (job.kind === "enhance" || Math.max(s.width, s.height) < 1400) {
            await report(8, "Mejorando la resolución de la foto");
            const up = await enhance(it.path, dir, i, job.id, log);
            it.path = up.path; upscaled.push({ on: up.on, job: up.job });
          }
        }
        items.push(it);
      }
      const files = [];
      let engine;
      if (job.kind === "reel") {
        const r = await renderVideo(dir, items, input, report);
        await report(88, "Subiendo el video");
        files.push(await upload(job.id, r.video, "video.mp4", "video/mp4", "video"), await upload(job.id, r.cover, "portada.jpg", "image/jpeg", "cover"));
        engine = { render: `i7, ${r.encoder === "h264_nvenc" ? "tarjeta gráfica" : "procesador"}`, seconds: Math.round(r.seconds), size: `${r.width}x${r.height}`, narration: r.narrated, music: r.music };
      } else {
        const stills = items.filter((i) => !i.video);
        if (!stills.length) throw Object.assign(new Error("Se necesitan fotos para este pedido."), { final: true });
        const options = { ...input };
        if (job.kind === "carousel" && !String(options.slideTexts || "").trim() && String(options.slideBrief || "").trim()) {
          await report(10, "Preparando textos del carrusel");
          options.slideTexts = await draftSlides(options.slideBrief, Math.min(stills.length, 9));
        }
        const slides = job.kind === "carousel" ? (await renderCarousel(dir, stills, options, report)).slides : stills.map((s) => s.path);
        await report(88, "Subiendo las imágenes");
        for (const [i, s] of slides.entries()) files.push(await upload(job.id, s, `imagen-${i + 1}.jpg`, "image/jpeg", "slide"));
        engine = { render: "i7" };
      }
      await api("complete", { job: job.id, output: { files, engine: { ...engine, upscaled } } });
    }
    log("done");
  } catch (e) {
    log(`failed: ${e.message}`);
    const friendly = /^(ffmpeg|ffprobe|python)/.test(e.message) ? "No se pudo procesar uno de los archivos. Prueba con otra foto o video." : e.message;
    await api("fail", { job: job.id, error: friendly, retry: !e.final }).catch((x) => log(x.message));
  } finally {
    clearInterval(keepAlive);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export async function heartbeat() {
  let i7 = null;
  try {
    const bridge = JSON.parse(fs.readFileSync(path.join(MEDIA_AUTOMATION, "config/aistudio.json"), "utf8")).i7.bridge;
    const h = JSON.parse(fs.readFileSync(`${bridge}/handoff/status/workers/i7-main.heartbeat.json`, "utf8"));
    i7 = { online: Date.now() - Date.parse(h.ts) < 120_000, gpuFreeMb: h.resources?.gpu?.freeMb ?? null };
  } catch { i7 = { online: false }; }
  await api("beat", { info: { host: os.hostname(), encoder: await encoder(), freeRamMb: Math.round(os.freemem() / 1048576), i7 } });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const once = process.argv.includes("--once");
  const beat = setInterval(() => heartbeat().catch((e) => console.error(e.message)), 30_000);
  console.log(`Ambientar worker ${NAME} -> ${URL_}`);
  for (;;) {
    try {
      await heartbeat();
      const job = await api("claim");
      if (job) { await handle(job); continue; }
      if (once) break;
    } catch (e) { console.error(new Date().toISOString(), e.message); if (once) { process.exitCode = 1; break; } }
    await new Promise((ok) => setTimeout(ok, 8000));
  }
  clearInterval(beat); stopLlm();
}
