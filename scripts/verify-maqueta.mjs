// Private synthetic "Maqueta de ecoturismo" job: built app (local owner sign-in, SQLite) + the REAL i7 worker and FFmpeg.
// Buffer is replaced by scripts/mock-buffer.mjs inside the test server: nothing is published and no account is contacted.
// Run after: NEXT_DIST_DIR=.next-build npx next build. Flags: --playa (render the beach instead), --keep-db <file>.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { start, tmp } from "./harness.mjs";
import { probe, run } from "../worker/render.mjs";

const TOKEN = "local-test-worker-token-0123456789", port = 3229, CEC = "ambientar.pty@gmail.com";
const landscape = process.argv.includes("--playa") ? "playa" : "selva";
const mockLog = path.join(tmp, "buffer-calls.jsonl"); fs.writeFileSync(mockLog, "");
const dbFile = path.join(tmp, "maqueta.db");
const server = await start(port, { AMBIENTAR_AUTH_MODE: "local", AMBIENTAR_AUTH_DEV_LINKS: "on", AMBIENTAR_DB_FILE: dbFile, AMBIENTAR_WORKER_TOKEN: TOKEN, AMBIENTAR_SITE_URL: "https://ambientar.test", AMBIENTAR_LIVE_PUBLISH: "off", AMBIENTAR_MOCK_LOG: mockLog },
  ["--import", pathToFileURL(path.resolve("scripts/mock-buffer.mjs")).href]);
const base = server.base;
let fails = 0;
const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"} ${m}`); if (!c) fails++; };
const jar = {};
const call = async (url, body, method = body ? "POST" : "GET") => {
  const r = await fetch(base + url, { method, redirect: "manual", headers: { cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; "), origin: base, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  for (const s of r.headers.getSetCookie?.() ?? []) { const [kv] = s.split(";"), i = kv.indexOf("="); jar[kv.slice(0, i)] = kv.slice(i + 1); }
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const cmd = (c) => call("/api/dashboard/state", { cmd: c });
const bufferCalls = () => fs.readFileSync(mockLog, "utf8").split("\n").filter(Boolean).map(JSON.parse);
const created = () => bufferCalls().filter((c) => c.body.query?.includes("createPost"));
const workerOnce = () => new Promise((done) => {
  // MEDIA_AUTOMATION_DIR points nowhere so the test never touches the shared queue on another computer
  const c = spawn(process.execPath, ["worker/worker.mjs", "--once"], { env: { ...process.env, AMBIENTAR_WORKER_URL: base, AMBIENTAR_WORKER_TOKEN: TOKEN, AMBIENTAR_WORKER_NAME: "verify-maqueta", MEDIA_AUTOMATION_DIR: path.join(tmp, "no-queue") }, stdio: "inherit" });
  c.on("exit", done);
});

try {
  const cfg = JSON.parse(fs.readFileSync(`worker/maquetas/${landscape}.json`, "utf8"));
  const input = { template: "ambientar-aip-v1", landscape, narrate: true, captions: cfg.captions, script: cfg.script.map((s) => s[2]), project: "Prueba sintética" };
  ok((await call("/api/studio", { op: "job_new", kind: "reel", input })).status === 401, "signed out, nobody can request a maqueta");
  const link = new URL((await call("/api/auth/request", { email: CEC })).body.devLink);
  await call(link.pathname + link.search);
  ok((await call("/api/dashboard/state")).body.workspace === "real", "signed in as the owner (local test identity)");
  ok((await call("/api/studio", { op: "job_new", kind: "reel", input: { ...input, landscape: "../../x" } })).status === 400, "another landscape is refused by the server");
  ok((await call("/api/studio", { op: "job_new", kind: "carousel", input })).status === 400, "the template is only a video");
  const long = await call("/api/studio", { op: "job_new", kind: "reel", input: { ...input, captions: input.captions.map((p, i) => (i ? p : ["x".repeat(60), "y"])) } });
  ok(long.status === 400 && /escena 1/.test(long.body.error), `too-long on-screen text is refused: ${long.body.error}`);

  const job = (await call("/api/studio", { op: "job_new", kind: "reel", input: { ...input, files: ["ignored"], path: "C:/nope" } })).body.job;
  ok(job?.status === "queued" && !("path" in job.input) && !("files" in job.input), "the queued job keeps only the checked fields");
  const t0 = Date.now();
  await workerOnce();
  const done = (await call("/api/studio")).body.jobs.find((j) => j.id === job.id);
  ok(done?.status === "done", `the real worker rendered ${landscape} in ${Math.round((Date.now() - t0) / 1000)}s (${done?.status} ${done?.message})`);
  const video = done.output.files.find((f) => f.role === "video"), cover = done.output.files.find((f) => f.role === "cover");
  ok(done.output.engine.narration === true && !done.output.engine.note, `narrated with the i7 Piper voice (note: "${done.output.engine.note}")`);
  const local = path.join(tmp, "maqueta.mp4");
  fs.writeFileSync(local, Buffer.from(await (await fetch(base + video.url)).arrayBuffer()));
  fs.writeFileSync(path.join(tmp, "portada.jpg"), Buffer.from(await (await fetch(base + cover.url)).arrayBuffer()));
  const p = await probe(local), v = p.streams.find((s) => s.codec_type === "video"), a = p.streams.find((s) => s.codec_type === "audio");
  ok(v.width === 1080 && v.height === 1920 && v.codec_name === "h264" && a?.codec_name === "aac" && Math.abs(Number(p.format.duration) - 42) < 0.2 && video.size < 83_886_080,
    `${v.width}x${v.height} ${v.codec_name}+${a?.codec_name} ${Number(p.format.duration).toFixed(2)}s ${(video.size / 1e6).toFixed(1)}MB, cover ${(cover.size / 1e3).toFixed(0)}KB`);
  await run("ffmpeg", ["-y", "-v", "error", "-i", local, "-vf", "fps=12/42,scale=360:-2,tile=6x2", "-frames:v", "1", path.join(tmp, "frames.jpg")]);

  // the same link the "Guardar borrador privado" button stores
  const media = `${video.url}?portada=${cover.url.split("/").pop().replace(/\.jpg$/, "")}`;
  const id = (await cmd({ t: "savePost", patch: { title: done.input.title, caption: "Maqueta conceptual (prueba privada)", imageUrl: media, targets: ["Instagram (Buffer)"] } })).body.id;
  const draft = () => call("/api/dashboard/state").then((r) => r.body.state.posts.find((x) => x.id === id));
  let d = await draft();
  ok(d?.status === "borrador" && d.imageUrl === media, "saved as a draft holding the video and its cover");
  ok((await fetch(`${base}/api/media/${cover.url.split("/").pop()}`)).headers.get("content-type") === "image/jpeg", "the draft's cover loads");
  ok((await call("/api/dashboard/buffer", { key: "test-key-not-real" })).status === 200, "mock Buffer connected (test only)");
  const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  await cmd({ t: "savePost", id, patch: { scheduledFor: tomorrow } });
  const early = await call("/api/dashboard/buffer/schedule", { postId: id, time: "10:00" });
  ok(early.status === 409 && !created().length, "scheduling before approval is refused and nothing is sent");
  await cmd({ t: "requestApproval", id });
  ok((await call("/api/dashboard/buffer/schedule", { postId: id, time: "10:00" })).status === 409 && !created().length, "waiting for approval is still not enough");
  await cmd({ t: "approve", id });
  ok((await draft())?.status === "aprobado", "the owner approved it");
  ok(!created().length, "approving alone sends nothing");
  const sent = await call("/api/dashboard/buffer/schedule", { postId: id, time: "10:00" });
  const [post] = created(), i = post?.body.variables.input;
  ok(sent.status === 200 && sent.body.ok === true && created().length === 1, `scheduled after approval (mock): ${sent.body.message}`);
  ok(i?.mode === "customScheduled" && i.metadata.instagram.type === "reel" && i.assets[0].video.id === "asset-1" && i.assets[0].video.metadata.thumbnailOffset === 1200,
    "the request to Buffer is a future Instagram reel with the cover frame");
  const up = bufferCalls().find((c) => c.url.startsWith("https://uploads."));
  ok(up?.body.url.startsWith("https://ambientar.test/api/media/") && up.body.metadata.filename.endsWith(".mp4"), "Buffer is given the video link and a .mp4 file name");
  ok(bufferCalls().every((c) => c.body.variables?.input?.mode !== "shareNow"), "nothing was asked to publish now; every Buffer call stayed inside the mock");
  if (process.argv.includes("--keep-db")) fs.copyFileSync(dbFile, process.argv[process.argv.indexOf("--keep-db") + 1]);
} catch (e) { console.log("FAIL", e.stack); console.log(server.log().slice(-2000)); fails++; }
await server.stop();
console.log("OUTPUT_DIR", tmp);
if (!fails) console.log("MAQUETA-OK");
process.exitCode = fails ? 1 : 0;
