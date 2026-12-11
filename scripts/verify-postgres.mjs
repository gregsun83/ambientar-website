// Tests db/postgres-draft/0001_ambientar_core.sql on a LOCAL in-memory Postgres (PGlite). No cloud project, no network, nothing hosted is touched.
// Supabase's auth schema and roles are stubbed here (auth.users, auth.uid(), anon/authenticated/service_role).
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
const db = new PGlite();
let fails = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const as = async (role, sub, fn) => { await db.exec(`select set_config('request.jwt.claim.sub', '${sub ?? ""}', false); set role ${role}`); try { return await fn(); } finally { await db.exec("reset role"); } };
const denies = async (role, sub, sql) => { try { await as(role, sub, () => db.query(sql)); return false; } catch { return true; } };

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated, service_role, anon; grant execute on function auth.uid() to authenticated, service_role, anon;`);
await db.exec(fs.readFileSync(new URL("../db/postgres-draft/0001_ambientar_core.sql", import.meta.url), "utf8"));
ok(true, "migration applies cleanly");

const CEC = "00000000-0000-0000-0000-00000000ce01", OTHER = "00000000-0000-0000-0000-00000000aa02", DEMOONLY = "00000000-0000-0000-0000-00000000dd03";
await db.exec(`insert into auth.users values ('${CEC}','ambientar.pty@gmail.com'),('${OTHER}','someone.else@example.com'),('${DEMOONLY}','demo.only@example.com');
  insert into public.agency_members(agency_id,user_id,role) values ('ambientar','${CEC}','owner'),('ambientar_demo','${CEC}','owner'),('ambientar_demo','${DEMOONLY}','staff');`);

const now = new Date().toISOString();
const state = { v: 1, seenInbound: ["k1"], portfolio: [],
  leads: [{ id: "lead-1", name: "Cliente Real", contact: "x@example.com", channel: "email", stage: "propuesta_prep", brief: { type: "Remodelación", location: "Casco Antiguo", land: "planos", areaM2: "95", budget: "USD 80,000", startDate: "2027-03-01" },
    appointments: [{ id: "ap-1", kind: "visita", at: "2026-12-22T09:30", place: "Casco", note: "" }], followUp: "2026-12-23", notes: "n", createdAt: now, updatedAt: now, activity: [{ at: now, text: "b" }, { at: now, text: "a" }] }],
  conversations: [{ id: "c1", leadId: "lead-1", channel: "email", unread: true, messages: [{ id: "m1", from: "cliente", text: "hola", at: now, delivery: "recibido" }, { id: "m2", from: "cecilia", text: "re", at: now, delivery: "borrador_demo" }] }],
  posts: [{ id: "p1", title: "T", caption: "C", imageUrl: "", projectId: "", targets: ["facebook"], scheduledFor: "", status: "pendiente", updatedAt: now, results: [{ target: "facebook", ok: false, mode: "real", at: now, detail: "d" }] }] };

const save = (agency, st, rev) => as("service_role", null, async () => (await db.query("select public.dash_save($1,$2::jsonb,$3) r", [agency, JSON.stringify(st), rev])).rows[0].r);
const load = (agency) => as("service_role", null, async () => (await db.query("select public.dash_load($1) r", [agency])).rows[0].r);

let r = await save("ambientar", state, 0); ok(r.ok && r.rev === 1, "service role saves state (rev 1)");
const back = (await load("ambientar")); const l = back.state.leads[0];
ok(back.rev === 1 && back.initialized, "load returns revision and initialized");
ok(l.stage === "propuesta_prep" && l.brief.startDate === "2027-03-01" && l.brief.budget === "USD 80,000" && l.followUp === "2026-12-23", "lead fields round-trip");
ok(l.appointments[0].at === "2026-12-22T09:30" && l.appointments[0].kind === "visita", "appointment round-trips with its time");
ok(l.activity.map((a) => a.text).join() === "b,a", "activity order preserved");
ok(back.state.conversations[0].messages.map((m) => m.id).join() === "m1,m2" && back.state.posts[0].status === "pendiente" && back.state.posts[0].results.length === 1 && back.state.seenInbound[0] === "k1", "messages, post, result and seen keys round-trip");
r = await save("ambientar", state, 0); ok(r.ok === false && r.rev === 1, "stale revision is rejected (no silent overwrite)");
r = await save("ambientar", { ...state, leads: [], conversations: [], posts: [] }, 1); ok(r.ok && (await load("ambientar")).state.leads.length === 0, "next revision replaces the agency's rows");
await save("ambientar", state, 2);
r = await save("ambientar_demo", { ...state, leads: [{ ...state.leads[0], id: "demo-1", demo: true, appointments: [] }], conversations: [], posts: [] }, 0); ok(r.ok, "demo agency saved independently");
ok((await load("ambientar")).state.leads.every((x) => x.id === "lead-1"), "saving the demo agency did not touch the real agency");

// ---- Row Level Security with user tokens
const sel = (role, sub, sql) => as(role, sub, async () => (await db.query(sql)).rows);
ok((await sel("authenticated", CEC, "select id from public.leads where agency_id='ambientar'")).length === 1, "Cecilia (member) reads her real lead");
ok((await sel("authenticated", OTHER, "select id from public.leads")).length === 0, "a different email (no membership) reads nothing");
ok((await sel("authenticated", DEMOONLY, "select id from public.leads")).every((x) => x.id === "demo-1"), "a demo-only member sees only the demo agency");
ok((await sel("authenticated", null, "select id from public.leads")).length === 0, "a token without a user reads nothing");
ok(await denies("anon", null, "select * from public.leads"), "anon is denied");
ok(await denies("authenticated", OTHER, `insert into public.leads(id,agency_id,name,channel,stage) values ('x','ambientar','Intruso','email','nuevo')`), "a different email cannot insert into Cecilia's agency");
ok(await denies("authenticated", DEMOONLY, `insert into public.leads(id,agency_id,name,channel,stage) values ('y','ambientar','Intruso','email','nuevo')`), "a demo-only member cannot write to the real agency");
ok(await denies("authenticated", CEC, "select * from public.account_connections"), "account_connections (tokens) unreadable with a user token, even Cecilia's");
ok(await denies("authenticated", CEC, `select public.dash_save('ambientar','{}'::jsonb,0)`), "dash_save not callable with a user token");
ok(await denies("authenticated", CEC, `insert into public.agency_members(agency_id,user_id,role) values ('ambientar','${OTHER}','owner')`), "a user cannot grant membership to anyone");
ok(await denies("authenticated", CEC, `update public.leads set agency_id='ambientar_demo' where id='lead-1'`), "even an owner of both agencies cannot move a record between real and demo");
ok((await sel("service_role", null, "select agency_id from public.leads where id='lead-1'"))[0]?.agency_id === "ambientar", "the lead is still in the real agency");
await db.close(); process.exitCode = fails ? 1 : 0;
