// Usage: node scripts/verify-auth.mjs [baseUrl] [dbFile]
// Run against a server started with AMBIENTAR_AUTH_MODE=local AMBIENTAR_AUTH_DEV_LINKS=on META_APP_ID/META_APP_SECRET set to dummy values and its own AMBIENTAR_DB_FILE.
// Checks the production access rules locally: signed-out, different email, forged/modified cookies, OAuth state binding, webhook independence. Uses only fictional data.
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
const base = process.argv[2] ?? "http://localhost:3201", dbFile = process.argv[3] ?? ".data/test-auth.db";
const CEC = "ambientar.pty@gmail.com", DEMO_ONLY = "demo.only@example.com", OWNER2 = "second.owner@example.com", STRANGER = "stranger@example.com";
class Br { constructor() { this.c = {}; }
  async f(path, { method = "GET", body, origin = true, headers = {} } = {}) {
    const h = { cookie: Object.entries(this.c).map(([k, v]) => `${k}=${v}`).join("; "), ...headers }; if (body !== undefined) h["content-type"] = "application/json"; if (origin && method !== "GET") h.origin = base;
    const r = await fetch(base + path, { method, redirect: "manual", headers: h, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
    for (const s of r.headers.getSetCookie?.() ?? []) { const [kv] = s.split(";"); const i = kv.indexOf("="); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v) this.c[k] = v; else delete this.c[k]; }
    return r; }
  async json(path, o) { const r = await this.f(path, o); return { status: r.status, body: await r.json().catch(() => ({})), loc: r.headers.get("location") }; }
  async login(email) { const r = await this.json("/api/auth/request", { method: "POST", body: { email } }); if (!r.body.devLink) return null; const u = new URL(r.body.devLink); const c = await this.f(u.pathname + u.search); return c.status === 303 && c.headers.get("location").endsWith("/dashboard") ? true : false; }
  async cmd(cmd) { return this.json("/api/dashboard/state", { method: "POST", body: { cmd } }); } }
let fails = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const db = new DatabaseSync(dbFile); const addMember = (email, agency) => db.prepare("INSERT OR IGNORE INTO auth_members(email, agency_id, role, created_at) VALUES (?,?,?,?)").run(email, agency, "owner", new Date().toISOString());

// ---------------- signed out
const S = new Br();
for (const [m, p, b] of [["GET", "/api/dashboard/state"], ["POST", "/api/dashboard/state", { cmd: { t: "addLead", name: "x", contact: "", channel: "web" } }], ["PUT", "/api/dashboard/state", { workspace: "real" }], ["GET", "/api/dashboard/accounts"], ["POST", "/api/dashboard/publish", { postId: "p" }], ["POST", "/api/dashboard/inbox/simulate", { accountId: "facebook" }], ["POST", "/api/dashboard/inbox/send", { accountId: "facebook", to: "1", text: "x" }], ["POST", "/api/dashboard/accounts/facebook/demo", {}], ["POST", "/api/dashboard/accounts/facebook/disconnect", {}], ["POST", "/api/dashboard/accounts/facebook/page", { pageId: "x" }]]) {
  const r = await S.json(p, { method: m, body: b }); ok(r.status === 401, `signed out: ${m} ${p} -> 401 (${r.status})`);
}
for (const p of ["/dashboard", "/dashboard/bandeja", "/dashboard/clientes", "/dashboard/social", "/dashboard/cuentas", "/dashboard/cuentas/demo/facebook"]) { const r = await S.f(p); ok([302, 303, 307, 308].includes(r.status) && r.headers.get("location")?.includes("/entrar"), `signed out: page ${p} redirects to /entrar (${r.status})`); }
for (const p of ["/api/dashboard/accounts/facebook/start", "/api/dashboard/accounts/facebook/start?demo=1", "/api/dashboard/accounts/facebook/callback?code=x&state=y"]) { const r = await S.f(p); ok(r.status === 303 && r.headers.get("location")?.endsWith("/entrar"), `signed out: connect route ${p.split("?")[0]}${p.includes("demo") ? " (demo)" : ""} sends to /entrar, starts nothing`); }
ok((await S.f("/entrar")).status === 200, "sign-in page is public");

// ---------------- different email / bad links
const X = new Br();
const rx = await X.json("/api/auth/request", { method: "POST", body: { email: STRANGER } }); const rc = await new Br().json("/api/auth/request", { method: "POST", body: { email: "someone@example.com" } });
ok(rx.status === 200 && !rx.body.devLink && rx.body.message === rc.body.message, "an unapproved email gets the same answer and no link");
ok((await X.f("/auth/confirm?token=not-a-real-token")).headers.get("location")?.includes("error=link"), "a made-up link is rejected");
ok((await X.json("/api/auth/request", { method: "POST", body: { email: CEC }, origin: false })).status === 403, "link request without a same-origin Origin is refused");

// ---------------- Cecilia
const A = new Br(); ok((await A.login(CEC)) === true, "Cecilia (approved email) signs in with a one-time link");
const link = (await new Br().json("/api/auth/request", { method: "POST", body: { email: CEC } })).body.devLink; const u = new URL(link);
const used = new Br(); const first = await used.f(u.pathname + u.search), second = await new Br().f(u.pathname + u.search);
ok(first.headers.get("location")?.endsWith("/dashboard") && second.headers.get("location")?.includes("error=link"), "a link works once only");
let st = await A.json("/api/dashboard/state"); ok(st.status === 200 && st.body.workspace === "real" && st.body.email === CEC && st.body.protected === true, "her session lands on the REAL workspace, derived by the server");
const created = await A.cmd({ t: "addLead", name: "Cliente de prueba (ficticio)", contact: "prueba@example.com", channel: "email" }); const id = created.body.id; ok(created.status === 200 && !!id, "she saves a lead");
await A.cmd({ t: "saveBrief", id, brief: { type: "Remodelación", location: "Casco Antiguo", land: "planos", areaM2: "95", budget: "USD 80,000", startDate: "2027-03-01" } });
await A.cmd({ t: "addAppointment", id, a: { kind: "visita", at: "2026-12-22T09:30", place: "Casco", note: "" } });
await A.cmd({ t: "setFollowUp", id, date: "2026-12-23" });
const p = await A.cmd({ t: "savePost", patch: { title: "Borrador (ficticio)", caption: "Texto", targets: [] } }); const postId = p.body.id;
const reload = (await new Br().login(CEC)) && null; const A2 = new Br(); await A2.login(CEC);
const l = (await A2.json("/api/dashboard/state")).body.state.leads.find((x) => x.id === id);
ok(l?.brief.location === "Casco Antiguo" && l.appointments.length === 1 && l.followUp === "2026-12-23", "a second sign-in (another browser) reloads the lead, visit and follow-up");
ok((await A.json("/api/dashboard/state", { method: "PUT", body: { workspace: "real" } })).status === 403, "the client cannot select the real workspace (PUT real -> 403)");
const wcookie = new Br(); wcookie.c = { ...A.c, amb_ws: "real" }; ok((await wcookie.json("/api/dashboard/state")).body.state.leads.some((x) => x.id === id), "a cookie saying amb_ws=real changes nothing for Cecilia (real is her default anyway)");
const dv = await A.json("/api/dashboard/state", { method: "PUT", body: { workspace: "demo" } }); const demoState = (await A.json("/api/dashboard/state")).body;
ok(dv.status === 200 && demoState.workspace === "demo" && !demoState.state.leads.some((x) => x.id === id), "she can view the demo workspace, which holds none of her real records");
await A.json("/api/dashboard/state", { method: "PUT", body: { workspace: "default" } }); ok((await A.json("/api/dashboard/state")).body.workspace === "real", "and return to the real workspace");

// ---------------- forged / modified sessions
const F = new Br(); F.c = { amb_session: A.c.amb_session.slice(0, -3) + "xyz" }; ok((await F.json("/api/dashboard/state")).status === 401, "a tampered session cookie is rejected");
const payload = Buffer.from(JSON.stringify({ e: STRANGER, exp: Date.now() + 1e6 })).toString("base64url"); const F2 = new Br(); F2.c = { amb_session: payload + "." + A.c.amb_session.split(".")[1] }; ok((await F2.json("/api/dashboard/state")).status === 401, "a session for another email with a copied signature is rejected");
const F3 = new Br(); F3.c = { amb_session: payload + "." + crypto.randomBytes(32).toString("base64url") }; ok((await F3.json("/api/dashboard/state")).status === 401, "an invented session is rejected");
ok((await A.json("/api/dashboard/state", { method: "POST", body: { cmd: { t: "setStage", id, stage: "perdido" } }, origin: false })).status === 403, "a write without a same-origin Origin header is refused (CSRF)");

// ---------------- demo-only member: different identity, same server
addMember(DEMO_ONLY, "ambientar_demo"); addMember(OWNER2, "ambientar");
const D = new Br(); ok((await D.login(DEMO_ONLY)) === true, "a demo-only member can sign in");
let ds = (await D.json("/api/dashboard/state")).body; ok(ds.workspace === "demo" && !ds.state.leads.some((x) => x.id === id), "demo-only member lands in demo and cannot see Cecilia's lead");
D.c.amb_ws = "real"; ds = (await D.json("/api/dashboard/state")).body; ok(ds.workspace === "demo" && !ds.state.leads.some((x) => x.id === id), "modifying the workspace cookie to 'real' does not expose her records");
ok((await D.json("/api/dashboard/state", { method: "PUT", body: { workspace: "real" } })).status === 403, "demo-only member cannot select real (403)");
const hit = await D.cmd({ t: "setStage", id, stage: "perdido" }); ok((await A.json("/api/dashboard/state")).body.state.leads.find((x) => x.id === id).stage !== "perdido", "a command aimed at her lead id from the demo workspace changes nothing");
ok((await D.json("/api/dashboard/publish", { method: "POST", body: { postId } })).status === 404, "demo-only member cannot publish her post (not found in their workspace)");
let r = await D.f("/api/dashboard/accounts/facebook/start"); ok(r.headers.get("location")?.includes("use_real_workspace"), "demo-only member cannot start a REAL account connection");
ok(!(await new Br().json("/api/dashboard/accounts")).body.accounts, "signed-out user cannot list accounts");

// ---------------- OAuth binding (dummy app credentials on the test server: nothing is sent to Meta)
const st1 = await A.f("/api/dashboard/accounts/facebook/start?set=publish"); const loc = st1.headers.get("location") ?? ""; ok(st1.status === 303 && loc.startsWith("https://www.facebook.com/"), "Cecilia starts a real connection: redirect to the provider's consent URL");
const state = new URL(loc).searchParams.get("state"), nonceCookie = A.c["amb_oauth_facebook"];
const B = new Br(); await B.login(OWNER2); B.c.amb_oauth_facebook = nonceCookie;   // another approved real-workspace user presents Cecilia's state AND her nonce cookie
r = await B.f(`/api/dashboard/accounts/facebook/callback?code=abc&state=${encodeURIComponent(state)}`); ok(r.headers.get("location")?.includes("facebook:invalid_state"), "another user cannot finish Cecilia's connection (state is bound to the user who started it)");
r = await S.f(`/api/dashboard/accounts/facebook/callback?code=abc&state=${encodeURIComponent(state)}`); ok(r.headers.get("location")?.endsWith("/entrar"), "signed out, the callback does nothing");
const none = (await B.json("/api/dashboard/accounts")).body.accounts.find((x) => x.id === "facebook"); ok(none.mode === "none", "no connection was stored by the other user");
r = await A.f(`/api/dashboard/accounts/facebook/callback?code=abc&state=${encodeURIComponent(state)}`); ok(!r.headers.get("location")?.includes("connected"), "even the right user is refused when the provider exchange fails (no fake connection)");

// ---------------- webhook independent of sessions
const body = JSON.stringify({ object: "instagram", entry: [{ id: "IG1", messaging: [{ sender: { id: "U9" }, timestamp: 1700000000000, message: { mid: "m_auth_1", text: "Hola desde IG (prueba)" } }] }] });
r = await S.f("/api/webhooks/meta", { method: "POST", body, headers: { "x-hub-signature-256": "sha256=" + crypto.createHmac("sha256", "fake-secret").update(body).digest("hex") }, origin: false }); ok(r.status === 200, "signed webhook is accepted with no session");
r = await S.f("/api/webhooks/meta", { method: "POST", body, headers: { "x-hub-signature-256": "sha256=00" }, origin: false }); ok(r.status === 401, "badly signed webhook is rejected");
ok((await A.json("/api/dashboard/state")).body.state.leads.some((x) => x.externalThread === "instagram:U9"), "the webhook message appears in Cecilia's REAL workspace");
ok(!(await D.json("/api/dashboard/state")).body.state.leads.some((x) => x.externalThread === "instagram:U9"), "and not in the demo workspace");

// ---------------- logout
await A.json("/api/auth/logout", { method: "POST", body: {} }); ok((await A.json("/api/dashboard/state")).status === 401, "after sign-out the session no longer works");
process.exitCode = fails ? 1 : 0;
