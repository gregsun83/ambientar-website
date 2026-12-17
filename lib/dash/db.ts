import fs from "node:fs";
import path from "node:path";
// node:sqlite ships with Node 22+/24 (same zero-dependency approach as Tony's local store). Loaded lazily and through require so the bundler leaves it alone.
const { DatabaseSync } = eval("require")("node:sqlite") as typeof import("node:sqlite");
import { apply, emptyState, type Cmd } from "./reducers";
import { seedState } from "./seed";
import type { DashState } from "./types";

// Local persistence for the dashboard: ONE SQLite file (.data/ambientar.db, git-ignored). Every row carries agency_id and workspace.
// workspace "demo" holds the fictional walkthrough data, "real" holds Cecilia's actual client records. They never mix: every read and write is scoped by workspace.
// The Postgres draft in db/postgres-draft/ mirrors this schema (is_demo instead of workspace) for the later hosted phase. It has NOT been applied anywhere.
export type Workspace = "demo" | "real";
export const AGENCY = "ambientar";
const DIR = path.join(process.cwd(), ".data");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY, agency_id TEXT NOT NULL, workspace TEXT NOT NULL, name TEXT NOT NULL, contact TEXT NOT NULL, channel TEXT NOT NULL, stage TEXT NOT NULL,
  brief_type TEXT NOT NULL DEFAULT '', brief_location TEXT NOT NULL DEFAULT '', brief_land TEXT NOT NULL DEFAULT '', brief_area TEXT NOT NULL DEFAULT '', brief_budget TEXT NOT NULL DEFAULT '', brief_start TEXT NOT NULL DEFAULT '',
  follow_up TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', external_thread TEXT, is_demo INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, seq INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS leads_ws ON leads(agency_id, workspace, seq);
CREATE TABLE IF NOT EXISTS lead_activities (id INTEGER PRIMARY KEY AUTOINCREMENT, lead_id TEXT NOT NULL, workspace TEXT NOT NULL, at TEXT NOT NULL, text TEXT NOT NULL, seq INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS appointments (id TEXT PRIMARY KEY, lead_id TEXT NOT NULL, workspace TEXT NOT NULL, kind TEXT NOT NULL, at TEXT NOT NULL, place TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, lead_id TEXT NOT NULL, workspace TEXT NOT NULL, channel TEXT NOT NULL, unread INTEGER NOT NULL DEFAULT 0, account_id TEXT, is_demo INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, workspace TEXT NOT NULL, from_who TEXT NOT NULL, text TEXT NOT NULL, at TEXT NOT NULL, delivery TEXT, seq INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY, agency_id TEXT NOT NULL, workspace TEXT NOT NULL, title TEXT NOT NULL, caption TEXT NOT NULL, image_url TEXT NOT NULL DEFAULT '', project_id TEXT NOT NULL DEFAULT '',
  targets TEXT NOT NULL DEFAULT '[]', scheduled_for TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, approved_at TEXT, is_demo INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, seq INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS post_results (id INTEGER PRIMARY KEY AUTOINCREMENT, post_id TEXT NOT NULL, workspace TEXT NOT NULL, target TEXT NOT NULL, ok INTEGER NOT NULL, mode TEXT NOT NULL, at TEXT NOT NULL, detail TEXT NOT NULL, url TEXT);
CREATE TABLE IF NOT EXISTS portfolio_projects (id TEXT PRIMARY KEY, workspace TEXT NOT NULL, name TEXT NOT NULL, summary TEXT NOT NULL, image TEXT NOT NULL, is_demo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS seen_inbound (key TEXT NOT NULL, workspace TEXT NOT NULL, PRIMARY KEY (key, workspace));
CREATE TABLE IF NOT EXISTS workspace_init (workspace TEXT PRIMARY KEY, seeded_at TEXT NOT NULL);
-- Account connections: tokens inside data are AES-256-GCM encrypted. A demo account lives only in the demo workspace.
-- Local owner sign-in (mode "local"): approved members and one-time magic links. The hosted path uses Supabase Auth + agency_members instead.
CREATE TABLE IF NOT EXISTS auth_members (email TEXT NOT NULL, agency_id TEXT NOT NULL, role TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (email, agency_id));
CREATE TABLE IF NOT EXISTS auth_links (hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER);
CREATE TABLE IF NOT EXISTS auth_requests (email TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, workspace TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS account_connections (provider TEXT NOT NULL, workspace TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (provider, workspace));
`;

let _db: InstanceType<typeof DatabaseSync> | null = null;
export function db() {
  if (_db) return _db;
  fs.mkdirSync(DIR, { recursive: true });
  _db = new DatabaseSync(process.env.AMBIENTAR_DB_FILE || path.join(DIR, "ambientar.db"));
  _db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
  _db.exec(SCHEMA);
  return _db;
}
type Row = Record<string, unknown>;
const all = (sql: string, ...a: (string | number | null)[]) => db().prepare(sql).all(...a) as Row[];
const b = (x: unknown) => (x ? 1 : 0);

export function loadState(ws: Workspace): DashState {
  const seeded = db().prepare("SELECT 1 FROM workspace_init WHERE workspace=?").get(ws);
  if (!seeded) {
    // the demo workspace starts with the walkthrough data; the real workspace starts empty
    saveState(ws, ws === "demo" ? seedState() : emptyState());
    db().prepare("INSERT INTO workspace_init(workspace, seeded_at) VALUES (?,?)").run(ws, new Date().toISOString());
  }
  const acts = all("SELECT * FROM lead_activities WHERE workspace=? ORDER BY seq", ws), appts = all("SELECT * FROM appointments WHERE workspace=? ORDER BY at", ws);
  const msgs = all("SELECT * FROM messages WHERE workspace=? ORDER BY seq", ws), res = all("SELECT * FROM post_results WHERE workspace=? ORDER BY id", ws);
  return {
    v: 1,
    leads: all("SELECT * FROM leads WHERE agency_id=? AND workspace=? ORDER BY seq", AGENCY, ws).map((r) => ({
      id: r.id as string, name: r.name as string, contact: r.contact as string, channel: r.channel as never, stage: r.stage as never,
      brief: { type: r.brief_type as string, location: r.brief_location as string, land: r.brief_land as never, areaM2: r.brief_area as string, budget: r.brief_budget as string, startDate: r.brief_start as string },
      appointments: appts.filter((a) => a.lead_id === r.id).map((a) => ({ id: a.id as string, kind: a.kind as never, at: a.at as string, place: a.place as string, note: a.note as string })),
      followUp: r.follow_up as string, notes: r.notes as string, createdAt: r.created_at as string, updatedAt: r.updated_at as string, externalThread: (r.external_thread as string) ?? undefined, demo: r.is_demo ? true : undefined,
      activity: acts.filter((a) => a.lead_id === r.id).map((a) => ({ at: a.at as string, text: a.text as string })),
    })),
    conversations: all("SELECT * FROM conversations WHERE workspace=? ORDER BY seq", ws).map((r) => ({
      id: r.id as string, leadId: r.lead_id as string, channel: r.channel as never, unread: !!r.unread, accountId: (r.account_id as string) ?? undefined, demo: r.is_demo ? true : undefined,
      messages: msgs.filter((m) => m.conversation_id === r.id).map((m) => ({ id: m.id as string, from: m.from_who as never, text: m.text as string, at: m.at as string, delivery: (m.delivery as never) ?? undefined })),
    })),
    posts: all("SELECT * FROM posts WHERE agency_id=? AND workspace=? ORDER BY seq", AGENCY, ws).map((r) => ({
      id: r.id as string, title: r.title as string, caption: r.caption as string, imageUrl: r.image_url as string, projectId: r.project_id as string, targets: JSON.parse(r.targets as string) as string[], scheduledFor: r.scheduled_for as string,
      status: r.status as never, approvedAt: (r.approved_at as string) ?? undefined, demo: r.is_demo ? true : undefined, updatedAt: r.updated_at as string,
      results: res.filter((x) => x.post_id === r.id).map((x) => ({ target: x.target as string, ok: !!x.ok, mode: x.mode as never, at: x.at as string, detail: x.detail as string, url: (x.url as string) ?? null })),
    })),
    portfolio: all("SELECT * FROM portfolio_projects WHERE workspace=?", ws).map((r) => ({ id: r.id as string, name: r.name as string, summary: r.summary as string, image: r.image as string, demo: true as const })),
    seenInbound: all("SELECT key FROM seen_inbound WHERE workspace=?", ws).map((r) => r.key as string),
  };
}

/** Replace the workspace's rows with `s` in one transaction. Only the given workspace is touched. */
export function saveState(ws: Workspace, s: DashState) {
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    for (const t of ["leads", "lead_activities", "appointments", "conversations", "messages", "posts", "post_results", "portfolio_projects", "seen_inbound"]) d.prepare(`DELETE FROM ${t} WHERE workspace=?`).run(ws);
    const iL = d.prepare("INSERT INTO leads(id,agency_id,workspace,name,contact,channel,stage,brief_type,brief_location,brief_land,brief_area,brief_budget,brief_start,follow_up,notes,external_thread,is_demo,created_at,updated_at,seq) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
    const iA = d.prepare("INSERT INTO lead_activities(lead_id,workspace,at,text,seq) VALUES (?,?,?,?,?)"), iAp = d.prepare("INSERT INTO appointments(id,lead_id,workspace,kind,at,place,note) VALUES (?,?,?,?,?,?,?)");
    s.leads.forEach((l, i) => {
      iL.run(l.id, AGENCY, ws, l.name, l.contact, l.channel, l.stage, l.brief.type, l.brief.location, l.brief.land, l.brief.areaM2, l.brief.budget, l.brief.startDate, l.followUp, l.notes, l.externalThread ?? null, b(l.demo), l.createdAt, l.updatedAt, i);
      l.activity.forEach((a, j) => iA.run(l.id, ws, a.at, a.text, j));
      l.appointments.forEach((a) => iAp.run(a.id, l.id, ws, a.kind, a.at, a.place, a.note));
    });
    const iC = d.prepare("INSERT INTO conversations(id,lead_id,workspace,channel,unread,account_id,is_demo,seq) VALUES (?,?,?,?,?,?,?,?)"), iM = d.prepare("INSERT INTO messages(id,conversation_id,workspace,from_who,text,at,delivery,seq) VALUES (?,?,?,?,?,?,?,?)");
    s.conversations.forEach((c, i) => { iC.run(c.id, c.leadId, ws, c.channel, b(c.unread), c.accountId ?? null, b(c.demo), i); c.messages.forEach((m, j) => iM.run(m.id, c.id, ws, m.from, m.text, m.at, m.delivery ?? null, j)); });
    const iP = d.prepare("INSERT INTO posts(id,agency_id,workspace,title,caption,image_url,project_id,targets,scheduled_for,status,approved_at,is_demo,updated_at,seq) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)"), iR = d.prepare("INSERT INTO post_results(post_id,workspace,target,ok,mode,at,detail,url) VALUES (?,?,?,?,?,?,?,?)");
    s.posts.forEach((p, i) => { iP.run(p.id, AGENCY, ws, p.title, p.caption, p.imageUrl, p.projectId, JSON.stringify(p.targets), p.scheduledFor, p.status, p.approvedAt ?? null, b(p.demo), p.updatedAt, i); p.results.forEach((r) => iR.run(p.id, ws, r.target, b(r.ok), r.mode, r.at, r.detail, r.url ?? null)); });
    const iPf = d.prepare("INSERT INTO portfolio_projects(id,workspace,name,summary,image,is_demo) VALUES (?,?,?,?,?,1)");
    s.portfolio.forEach((p) => iPf.run(p.id, ws, p.name, p.summary, p.image));
    const iS = d.prepare("INSERT OR IGNORE INTO seen_inbound(key,workspace) VALUES (?,?)"); s.seenInbound.forEach((k) => iS.run(k, ws));
    d.exec("COMMIT");
  } catch (e) { d.exec("ROLLBACK"); throw e; }
}

const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
/** Apply one command to a workspace (serialized: node:sqlite is synchronous), persist, and return the new state. */
export function runCommand(ws: Workspace, cmd: Cmd): { state: DashState; id?: string } {
  const cur = loadState(ws);
  const out = apply(cur, cmd, { now: () => new Date().toISOString(), uid, demo: ws === "demo" });
  saveState(ws, out.state);
  return out;
}
