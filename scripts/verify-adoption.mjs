// Usage (after `NEXT_DIST_DIR=.next-build next build`): node scripts/verify-adoption.mjs . Local only: Buffer is mocked inside the test server.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { start, tmp } from "./harness.mjs";
import { panamaDate, postView, suggestCaption } from "../lib/dash/publishing.ts";

let fails = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };

// ---- pure rules
const now = Date.parse("2026-12-17T12:00:00Z");
const post = (status, results = [], extra = {}) => ({ id: "p", title: "t", caption: "c", imageUrl: "", projectId: "", targets: [], scheduledFor: "", status, updatedAt: "", results, ...extra });
const res = (target, good, at, mode = "real") => ({ target, ok: good, mode, at, detail: "d" });
ok(postView(post("borrador"), now).bucket === "borrador" && postView(post("pendiente"), now).bucket === "borrador" && postView(post("aprobado"), now).label === "Aprobada, sin enviar", "drafts, waiting and approved-unsent are drafts");
ok(postView(post("publicado", [res("Instagram (Buffer)", true, "2026-12-18T15:00:00Z")]), now).bucket === "programada", "a Buffer post due later is scheduled");
ok(postView(post("publicado", [res("Instagram (Buffer)", true, "2026-12-16T15:00:00Z")]), now).label === "Enviada, sin confirmar", "once due it is unconfirmed, never published by the clock alone");
ok(postView(post("aprobado", [res("Instagram (Buffer)", false, "2026-12-16T15:00:00Z")]), now).bucket === "problema", "a rejected post is a problem");
ok(postView(post("borrador", [res("Instagram (Buffer)", false, "2026-12-16T15:00:00Z")]), now).bucket === "borrador", "back in draft it is a draft again");
ok(postView(post("aprobado", [res("Reserva Buffer", false, "2026-12-16T15:00:00Z")]), now).label === "Por revisar", "unconfirmed send asks to check Buffer");
ok(panamaDate("2026-12-18", "10:00").toISOString() === "2026-12-18T15:00:00.000Z", "times are read as Panamá time");
const cap = suggestCaption("Vivienda nueva", "Boquete, Chiriquí", 0);
ok(cap.includes("vivienda nueva en Boquete, Chiriquí") && cap.includes("#AMBIENTAR") && cap.includes("#Boquete") && !cap.includes("un vivienda") && suggestCaption("", "", 0).startsWith("Un vistazo a nuestro trabajo.") && suggestCaption("", "", 0) !== suggestCaption("", "", 1), "caption suggestions use her type and place and vary");

// ---- the running app
const mockLog = path.join(tmp, "buffer.jsonl"), dbFile = path.join(tmp, "adopt.db");
fs.writeFileSync(mockLog, "");
const s = await start(3213, { AMBIENTAR_AUTH_MODE: "local", AMBIENTAR_AUTH_DEV_LINKS: "on", AMBIENTAR_DB_FILE: dbFile, AMBIENTAR_MOCK_LOG: mockLog, INTEGRATION_ENC_KEY: Buffer.alloc(32, 7).toString("base64"), AMBIENTAR_SITE_URL: "https://panel.test" }, ["--import", pathToFileURL(path.resolve("scripts/mock-buffer.mjs")).href]);
const HOST = "https://panel.test";
class Br { c = {};
  async f(p, { method = "GET", body, type = "application/json" } = {}) {
    const h = { cookie: Object.entries(this.c).map(([k, v]) => `${k}=${v}`).join("; ") }; if (body !== undefined) h["content-type"] = type; if (method !== "GET") h.origin = s.base;
    const r = await fetch(s.base + p, { method, redirect: "manual", headers: h, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) });
    for (const x of r.headers.getSetCookie?.() ?? []) { const [kv] = x.split(";"); const i = kv.indexOf("="); this.c[kv.slice(0, i)] = kv.slice(i + 1); } return r; }
  async json(p, o) { const r = await this.f(p, o); return { status: r.status, body: await r.json().catch(() => ({})) }; }
  async login(email) { const r = await this.json("/api/auth/request", { method: "POST", body: { email } }); const u = new URL(r.body.devLink); await this.f(u.pathname + u.search); }
  async cmd(cmd) { return this.json("/api/dashboard/state", { method: "POST", body: { cmd } }); }
  async post(id) { return (await this.json("/api/dashboard/state")).body.state.posts.find((x) => x.id === id); } }
const calls = () => fs.readFileSync(mockLog, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse);
try {
  const A = new Br(); await A.login("ambientar.pty@gmail.com");
  ok((await A.json("/api/dashboard/state")).body.canApprove === true, "the owner can approve");
  ok((await A.json("/api/dashboard/buffer", { method: "POST", body: { key: "fake-key" } })).body.name === "ambientar_arquitectura", "Buffer connects the expected Instagram account");

  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
  const up = await A.json("/api/dashboard/media", { method: "POST", body: jpg, type: "image/jpeg" }); ok(up.status === 200 && /^\/api\/media\/[0-9a-f-]{36}\.jpg$/.test(up.body.url), "a photo uploads and gets an address");
  const got = await new Br().f(up.body.url); ok(got.status === 200 && Buffer.from(await got.arrayBuffer()).equals(jpg), "the address serves the same photo without a session (Buffer can fetch it)");
  ok((await new Br().json("/api/dashboard/media", { method: "POST", body: jpg, type: "image/jpeg" })).status === 401, "signed out cannot upload");
  ok((await A.json("/api/dashboard/media", { method: "POST", body: Buffer.from("<html>"), type: "image/jpeg" })).status === 415, "a non-photo is refused");
  ok((await A.json("/api/dashboard/media", { method: "POST", body: Buffer.alloc(2_100_000, 0xff), type: "image/jpeg" })).status === 413, "an oversized photo is refused");
  ok((await A.f("/api/media/00000000-0000-0000-0000-000000000000.jpg")).status === 404, "an unknown photo is 404");

  const make = async (caption, scheduledFor) => { const id = (await A.cmd({ t: "savePost", patch: { title: caption, caption, imageUrl: up.body.url, targets: ["Instagram (Buffer)"], scheduledFor } })).body.id; return id; };
  const approve = async (id) => { await A.cmd({ t: "requestApproval", id }); await A.cmd({ t: "approve", id }); };
  const send = (body) => A.json("/api/dashboard/buffer/schedule", { method: "POST", body });

  const later = await make("Programada", "2027-03-01");
  ok((await send({ postId: later, time: "10:00" })).status === 409 && !calls().some((c) => c.body.query?.includes("createPost")), "nothing is sent before approval");
  await approve(later); let r = await send({ postId: later, time: "10:00" }); let c = calls().filter((x) => x.body.query?.includes("createPost")).at(-1).body.variables.input;
  ok(r.body.ok === true && c.mode === "customScheduled" && c.dueAt === "2027-03-01T15:00:00.000Z", "scheduling sends the Panamá time to Buffer");
  ok(postView(await A.post(later)).bucket === "programada", "it shows as scheduled");
  ok(calls().some((x) => x.url.includes("uploads.") && x.body.url === HOST + up.body.url), "Buffer is given the public https address of the uploaded photo");
  ok((await send({ postId: later, time: "10:00" })).status === 409, "it cannot be sent twice");

  const nowId = await make("Ahora", ""); await approve(nowId); r = await send({ postId: nowId, now: true }); c = calls().filter((x) => x.body.query?.includes("createPost")).at(-1).body.variables.input;
  ok(r.body.ok === true && c.mode === "shareNow" && c.dueAt === undefined, "publish now asks Buffer to share immediately, with no date");
  ok(postView(await A.post(nowId), Date.now() + 1000).label === "Enviada, sin confirmar", "it shows as sent, not yet confirmed");
  ok(calls().filter((x) => x.body.query?.includes("createPost")).at(-1).body.variables.input.metadata.instagram.shouldShareToFeed === true, "Instagram posts carry the required feed setting");
  await A.json("/api/dashboard/buffer/status", { method: "POST", body: { postId: nowId } });
  const sentView = postView(await A.post(nowId));
  ok(sentView.label === "Publicada (confirmada)", "it is published only after Buffer says sent");
  r = await A.json("/api/dashboard/buffer/status", { method: "POST", body: { postId: later, cancel: true } });
  ok(r.status === 200 && (await A.post(later)).status === "borrador", "a scheduled post can be cancelled and returns to drafts");

  const bad = await make("RECHAZAR", ""); await approve(bad); r = await send({ postId: bad, now: true });
  ok(r.body.ok === false && postView(await A.post(bad)).bucket === "problema", "a rejection by Buffer shows as a problem, never as published");

  const db = new DatabaseSync(dbFile); db.prepare("INSERT INTO auth_members(email, agency_id, role, created_at) VALUES (?,?,?,?)").run("staff@example.com", "ambientar", "staff", new Date().toISOString());
  const S = new Br(); await S.login("staff@example.com"); const pid = await make("Del equipo", "");
  await S.cmd({ t: "requestApproval", id: pid }); r = await S.cmd({ t: "approve", id: pid });
  ok(r.status === 403 && (await S.json("/api/dashboard/state")).body.canApprove === false && (await A.post(pid)).status === "pendiente", "staff can request but not approve");
} finally { await s.stop(); }
console.log(fails ? "ADOPTION FAILED" : "ADOPTION-OK"); process.exit(fails ? 1 : 0);
