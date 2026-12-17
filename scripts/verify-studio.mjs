// End to end on this machine: built app (SQLite) + the REAL worker, real FFmpeg, real local model, real i7 queue. No social provider is contacted.
// Run after: NEXT_DIST_DIR=.next-build npx next build. Flags: --no-llm --no-i7. Keeps outputs in the folder it prints.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { start, tmp } from "./harness.mjs";
import { probe, run } from "../worker/render.mjs";

const TOKEN = "local-test-worker-token-0123456789";
const port = 3227;
const server = await start(port, { AMBIENTAR_AUTH_MODE: "open", AMBIENTAR_DB_FILE: path.join(tmp, "studio.db"), AMBIENTAR_WORKER_TOKEN: TOKEN });
const base = server.base;
let fails = 0;
const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) fails++; };
const api = async (body, expect = 200) => {
  const r = await fetch(`${base}/api/studio`, { method: "POST", headers: { "Content-Type": "application/json", origin: base }, body: JSON.stringify(body) });
  if (r.status !== expect) throw new Error(`${body.op} -> ${r.status} ${await r.text()}`);
  return r.json();
};
const state = () => fetch(`${base}/api/studio`).then((r) => r.json());
const CHUNK = 2_000_000;
async function send(file, mime) {
  const bytes = fs.readFileSync(file);
  const { id } = await api({ op: "file_new", name: path.basename(file), mime, size: bytes.length });
  for (let seq = 0; seq * CHUNK < bytes.length; seq++) await api({ op: "chunk_put", id, seq, data: bytes.subarray(seq * CHUNK, (seq + 1) * CHUNK).toString("base64") });
  await api({ op: "file_done", id });
  return id;
}
const workerOnce = () => new Promise((done) => {
  const c = spawn(process.execPath, ["worker/worker.mjs", "--once"], { env: { ...process.env, AMBIENTAR_WORKER_URL: base, AMBIENTAR_WORKER_TOKEN: TOKEN }, stdio: "inherit" });
  c.on("exit", done);
});
const jobOf = async (id) => (await state()).jobs.find((j) => j.id === id);

try {
  // demonstration assets: the site's own brand images and a generated clip
  const src = fs.readdirSync("public/assets", { recursive: true }).map((f) => path.join("public/assets", f)).filter((f) => /\.(jpe?g|png)$/i.test(f) && fs.statSync(f).size > 20_000 && fs.statSync(f).size < 4_000_000).slice(0, 3);
  ok(src.length === 3, `demo photos: ${src.join(", ")}`);
  const clip = path.join(tmp, "clip.mp4");
  await run("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=3", "-pix_fmt", "yuv420p", clip]);
  const small = path.join(tmp, "small.jpg");
  await run("ffmpeg", ["-y", "-v", "error", "-i", src[0], "-vf", "scale=640:-2", "-frames:v", "1", small]);
  const ids = [];
  for (const f of src) ids.push(await send(f, /png$/i.test(f) ? "image/png" : "image/jpeg"));
  const clipId = await send(clip, "video/mp4"), smallId = await send(small, "image/jpeg");

  const reelInput = { files: [ids[0], ids[1], clipId, ids[2]], format: "9:16", title: "Casa que respira (demostración)", cta: "Escríbenos para una consulta", narration: "Diseñamos con la luz y el viento. Cada terreno pide algo distinto.", music: true, conceptual: true };
  const reel = (await api({ op: "job_new", kind: "reel", input: reelInput })).job;
  const again = (await api({ op: "job_new", kind: "reel", input: reelInput })).job;
  ok(reel.id === again.id, "H: the same request twice creates one job");
  const w0 = (await state()).worker;
  ok(!w0?.online && reel.status === "queued", "E: with no worker the job waits, honestly");
  await workerOnce();
  const r = await jobOf(reel.id);
  ok(r?.status === "done", `D/A: the real worker finished the video (${r?.status} ${r?.message})`);
  if (r?.status === "done") {
    const v = r.output.files.find((f) => f.role === "video");
    const bytes = Buffer.from(await (await fetch(base + v.url)).arrayBuffer()), local = path.join(tmp, "reel.mp4");
    fs.writeFileSync(local, bytes);
    const p = await probe(local), vs = p.streams.find((s) => s.codec_type === "video"), as = p.streams.find((s) => s.codec_type === "audio");
    ok(vs.width === 1080 && vs.height === 1920 && vs.codec_name === "h264" && !!as && Number(p.format.duration) > 8, `ffprobe: ${vs.width}x${vs.height} ${vs.codec_name} + ${as?.codec_name} ${Number(p.format.duration).toFixed(1)}s ${(bytes.length / 1e6).toFixed(1)}MB (${r.output.engine.render})`);
    const range = await fetch(base + v.url, { headers: { range: "bytes=1999990-2000009" } });
    ok(bytes.length < 2_000_010 || (range.status === 206 && Buffer.from(await range.arrayBuffer()).equals(bytes.subarray(1999990, 2000010))), "byte ranges work across chunks (phone playback)");
    await run("ffmpeg", ["-y", "-v", "error", "-i", local, "-vf", `fps=6/${p.format.duration},scale=270:-2,tile=6x1`, "-frames:v", "1", path.join(tmp, "reel-frames.jpg")]);
  }

  const car = (await api({ op: "job_new", kind: "carousel", input: { files: ids, format: "4:5", title: "Antes y después (demostración)", beforeAfter: true, conceptual: true } })).job;
  await workerOnce();
  const c = await jobOf(car.id);
  ok(c?.status === "done" && c.output.files.length === 4, `B: carousel of 4 slides (${c?.status} ${c?.message})`);
  if (c?.status === "done") {
    for (const [i, f] of c.output.files.entries()) fs.writeFileSync(path.join(tmp, `slide${i}.jpg`), Buffer.from(await (await fetch(base + f.url)).arrayBuffer()));
    const s = (await probe(path.join(tmp, "slide0.jpg"))).streams[0];
    ok(s.width === 1080 && s.height === 1350, `ffprobe slide: ${s.width}x${s.height}`);
  }

  if (!process.argv.includes("--no-i7")) {
    const up = (await api({ op: "job_new", kind: "enhance", input: { files: [smallId] } })).job;
    await workerOnce();
    const u = await jobOf(up.id);
    ok(u?.status === "done", `photo enhancement finished (${u?.status} ${u?.message})`);
    console.log("ENHANCED_ON", JSON.stringify(u?.output?.engine?.upscaled));
  }
  if (!process.argv.includes("--no-llm")) {
    const t = (await api({ op: "job_new", kind: "captions", input: { brief: "Remodelación de una cocina con ventilación cruzada y madera certificada. Es una propuesta de diseño, aún no construida.", type: "Remodelación", place: "Boquete", platforms: ["instagram", "tiktok"], lang: "both" } })).job;
    await workerOnce();
    const j = await jobOf(t.id);
    ok(j?.status === "done" && j.output.pieces.length === 4, `C: editable captions from the local model (${j?.status} ${j?.message})`);
    if (j?.output) fs.writeFileSync(path.join(tmp, "captions.json"), JSON.stringify(j.output, null, 1));
  }
  const bad = (await api({ op: "job_new", kind: "reel", input: { files: ["00000000-0000-0000-0000-000000000000"] } })).job;
  await workerOnce();
  const b = await jobOf(bad.id);
  ok(b?.status === "failed" && /Falta/.test(b.message), `G: a broken request fails with a plain message (${b?.message})`);
  await api({ op: "job_retry", id: bad.id });
  ok((await jobOf(bad.id)).status === "queued", "G: retry puts it back once");
  await api({ op: "job_cancel", id: bad.id });
  const site = (body, origin = base) => fetch(`${base}/api/inquiry`, { method: "POST", headers: { "Content-Type": "application/json", origin }, body: JSON.stringify(body) });
  ok((await (await fetch(`${base}/api/inquiry`)).json()).ready === true, "the website form knows it can store requests");
  ok((await site({ name: "Ana (ejemplo)", contact: "ana@example.com" })).status === 400, "J: a request without consent is refused");
  ok((await site({ name: "Ana (ejemplo)", contact: "ana@example.com", consent: "yes", service: "Diseño y desarrollo" })).status === 200 && (await (await fetch(`${base}/api/studio`, { headers: { cookie: "amb_ws=real" } })).json()).inquiries.length === 1, "J: a website request reaches the dashboard");
  ok((await site({ name: "x", contact: "y", consent: "yes" }, "https://elsewhere.test")).status === 403, "another site cannot post requests");
  const denied = await fetch(`${base}/api/worker`, { method: "POST", headers: { Authorization: "Bearer wrong-token-wrong-token-wrong", "Content-Type": "application/json" }, body: JSON.stringify({ op: "claim", args: {} }) });
  ok(denied.status === 401, "a wrong worker token is refused");
} catch (e) { console.log("FAIL", e.message); console.log(server.log().slice(-2000)); fails++; }
await server.stop();
console.log("OUTPUT_DIR", tmp);
if (!fails) console.log("STUDIO-OK");
process.exitCode = fails ? 1 : 0;
