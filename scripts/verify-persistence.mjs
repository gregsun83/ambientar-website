// Usage: node scripts/verify-persistence.mjs write|read|cleanup [baseUrl]
// Uses DEMO data only. "write" = browser A edits the seeded demo lead; restart the server; "read" = browser B (separate cookie jar) checks the edit survived,
// and that the REAL workspace (a different dataset) can neither read nor change that lead. "cleanup" resets the demo workspace.
// NOTE: there is no login yet, so a "session" is only a cookie jar choosing a workspace. This proves dataset isolation, NOT per-user authorization.
const [, , phase = "write", base = "http://localhost:3100"] = process.argv;
const LEAD = "lead-demo-1";
class Browser { constructor() { this.c = {}; }
  async f(path, init = {}) { const r = await fetch(base + path, { ...init, headers: { "content-type": "application/json", cookie: Object.entries(this.c).map(([k, v]) => `${k}=${v}`).join("; ") } , ...(init.body ? { body: init.body } : {}), method: init.method });
    for (const s of r.headers.getSetCookie?.() ?? []) { const [kv] = s.split(";"); const i = kv.indexOf("="); this.c[kv.slice(0, i)] = kv.slice(i + 1); } return r; }
  async cmd(cmd) { return (await this.f("/api/dashboard/state", { method: "POST", body: JSON.stringify({ cmd }) })).json(); }
  async state() { return (await (await this.f("/api/dashboard/state")).json()); }
  async ws(w) { await this.f("/api/dashboard/state", { method: "PUT", body: JSON.stringify({ workspace: w }) }); return this.state(); } }
let fails = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };

if (phase === "write") {
  const A = new Browser(); await A.ws("demo"); await A.cmd({ t: "resetDemo" });
  let s = (await A.state()).state; ok(s.leads.some((l) => l.id === LEAD) && s.leads.every((l) => l.demo), "demo workspace seeded with demo leads only");
  await A.cmd({ t: "saveBrief", id: LEAD, brief: { type: "Vivienda nueva", location: "Boquete, Chiriquí", land: "terreno", areaM2: "180", budget: "USD 250,000", startDate: "2027-02-01" } });
  await A.cmd({ t: "addAppointment", id: LEAD, a: { kind: "visita", at: "2026-12-18T10:00", place: "Boquete", note: "" } });
  await A.cmd({ t: "setFollowUp", id: LEAD, date: "2026-12-20" });
  s = (await A.cmd({ t: "setStage", id: LEAD, stage: "propuesta_prep" })).state;
  ok(s.leads.find((l) => l.id === LEAD)?.stage === "propuesta_prep", "stage advanced to Propuesta en preparación");
  const p = await A.cmd({ t: "savePost", patch: { title: "Borrador demo", caption: "Texto demo", targets: [] } }); await A.cmd({ t: "requestApproval", id: p.id });
  ok((await A.state()).state.posts.find((x) => x.id === p.id)?.status === "pendiente", "demo post marked pending approval");
  ok((await A.cmd({ t: "ingest", key: "x", channel: "web", thread: "t", name: "n", text: "t", at: "2026-01-01" })).error === "bad_command", "browser cannot send ingest");
  const pub = await A.f("/api/dashboard/publish", { method: "POST", body: JSON.stringify({ postId: p.id }) }); ok(pub.status === 409, "publish refused for a post that is not approved (checked in the database)");
  console.log("WROTE");
} else if (phase === "read") {
  const B = new Browser();   // fresh cookie jar: no cookie => default workspace (demo)
  const s = (await B.state()).state, l = s.leads.find((x) => x.id === LEAD);
  ok(!!l, "after restart, second session sees the demo lead");
  ok(l?.brief.type === "Vivienda nueva" && l.brief.location === "Boquete, Chiriquí" && l.brief.land === "terreno" && l.brief.areaM2 === "180" && l.brief.budget === "USD 250,000" && l.brief.startDate === "2027-02-01", "project details persisted");
  ok(l?.appointments.length === 1 && l.appointments[0].kind === "visita" && l.appointments[0].at === "2026-12-18T10:00", "site visit persisted");
  ok(l?.followUp === "2026-12-20" && l?.stage === "propuesta_prep", "follow-up and stage persisted");
  ok(s.posts.some((p) => p.title === "Borrador demo" && p.status === "pendiente"), "post draft and approval state persisted");
  const C = new Browser(); const real = (await C.ws("real")).state;
  ok(!real.leads.some((x) => x.id === LEAD) && real.leads.every((x) => !x.demo) && real.posts.length === 0, "real workspace cannot read the demo lead or post");
  const before = JSON.stringify(real); const after = (await C.cmd({ t: "setStage", id: LEAD, stage: "perdido" })).state; await C.cmd({ t: "saveBrief", id: LEAD, brief: { type: "X", location: "X", land: "", areaM2: "", budget: "", startDate: "" } });
  ok(JSON.stringify(after) === before, "a command aimed at the demo lead from the real workspace changes nothing");
  const again = (await new Browser().state()).state.leads.find((x) => x.id === LEAD); ok(again?.stage === "propuesta_prep" && again.brief.type === "Vivienda nueva", "demo lead untouched after that attempt");
  const rr = await C.f("/api/dashboard/state", { method: "POST", body: JSON.stringify({ cmd: { t: "resetDemo" } }) }); ok(rr.status === 409, "resetDemo refused from the real workspace");
} else { const A = new Browser(); await A.ws("demo"); await A.cmd({ t: "resetDemo" }); console.log("demo reset"); }
process.exitCode = fails ? 1 : 0;
