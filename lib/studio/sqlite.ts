// Local twin of db/migrations/0004_ambientar_studio.sql (same operations, same results). Used for local runs and tests.
import { randomUUID } from "node:crypto";
import { db } from "../dash/db";

type Row = Record<string, unknown>;
type P = Record<string, unknown>;
const CHUNK = 2_000_000, QUOTA = 314_572_800;
let ready = false;
function d() {
  const x = db();
  if (!ready) {
    x.exec(`CREATE TABLE IF NOT EXISTS studio_files (id TEXT PRIMARY KEY, agency TEXT, name TEXT, mime TEXT, size INTEGER, chunks INTEGER, public INTEGER, done INTEGER DEFAULT 0, created_at TEXT);
    CREATE TABLE IF NOT EXISTS studio_chunks (file_id TEXT, seq INTEGER, data TEXT, PRIMARY KEY (file_id, seq));
    CREATE TABLE IF NOT EXISTS studio_jobs (id TEXT PRIMARY KEY, agency TEXT, kind TEXT, idem_key TEXT, input TEXT, output TEXT, status TEXT, progress INTEGER, message TEXT, attempts INTEGER, worker TEXT, lease_until INTEGER, created_at TEXT, updated_at TEXT);
    CREATE TABLE IF NOT EXISTS studio_worker (name TEXT PRIMARY KEY, info TEXT, seen_at TEXT);
    CREATE TABLE IF NOT EXISTS inquiries (id TEXT PRIMARY KEY, name TEXT, contact TEXT, message TEXT, service TEXT, source TEXT, done INTEGER DEFAULT 0, created_at TEXT);`);
    ready = true;
  }
  return x;
}
const now = () => new Date().toISOString();
const s = (v: unknown, n: number) => String(v ?? "").slice(0, n);
const get = (sql: string, ...a: (string | number | null)[]) => d().prepare(sql).get(...a) as Row | undefined;
const all = (sql: string, ...a: (string | number | null)[]) => d().prepare(sql).all(...a) as Row[];
const exec = (sql: string, ...a: (string | number | null)[]) => d().prepare(sql).run(...a);
const OK = { ok: true };
const fileJson = (f: Row) => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, chunks: f.chunks, public: !!f.public, done: !!f.done, createdAt: f.created_at });
const jobJson = (j: Row) => ({ id: j.id, kind: j.kind, status: j.status, progress: j.progress, message: j.message, attempts: j.attempts,
  input: JSON.parse(j.input as string), output: j.output ? JSON.parse(j.output as string) : null, createdAt: j.created_at, updatedAt: j.updated_at });

function fileOp(op: string, agency: string, p: P, pub: boolean): unknown {
  if (op === "file_new") {
    const size = Number(p.size), used = Number(get("SELECT coalesce(sum(size),0) n FROM studio_files WHERE agency=?", agency)!.n);
    if (!(size > 0 && size <= 83_886_080)) throw new Error("bad_size");
    if (used + size > QUOTA) throw new Error("studio_quota");
    exec("INSERT INTO studio_files(id,agency,name,mime,size,chunks,public,created_at) VALUES (?,?,?,?,?,?,?,?)", s(p.id, 36), agency, s(p.name, 120), s(p.mime, 40), size, Math.ceil(size / CHUNK), pub ? 1 : 0, now());
    return OK;
  }
  const f = get("SELECT * FROM studio_files WHERE id=? AND agency=?", s(p.id, 36), agency);
  if (!f) return null;
  if (op === "file_meta") return fileJson(f);
  if (op === "chunk_put") {
    if (f.done || !(Number(p.seq) >= 0 && Number(p.seq) < Number(f.chunks)) || String(p.data).length > 2_800_000) throw new Error("bad_chunk");
    exec("INSERT OR REPLACE INTO studio_chunks(file_id,seq,data) VALUES (?,?,?)", f.id as string, Number(p.seq), String(p.data)); return OK;
  }
  if (op === "chunk_get") return (get("SELECT data FROM studio_chunks WHERE file_id=? AND seq=?", f.id as string, Number(p.seq))?.data as string) ?? null;
  if (op === "file_done") {
    if (Number(get("SELECT count(*) n FROM studio_chunks WHERE file_id=?", f.id as string)!.n) !== f.chunks) throw new Error("incomplete_file");
    exec("UPDATE studio_files SET done=1 WHERE id=?", f.id as string); return OK;
  }
  if (op === "file_delete") { exec("DELETE FROM studio_chunks WHERE file_id=?", f.id as string); exec("DELETE FROM studio_files WHERE id=?", f.id as string); return OK; }
  throw new Error("bad_operation");
}
const FILE_OPS = ["file_new", "chunk_put", "chunk_get", "file_done", "file_meta", "file_delete"];

export function member(op: string, agency: string, p: P): unknown {
  if (FILE_OPS.includes(op)) return fileOp(op, agency, p, false);
  if (op === "file_publish") { exec("UPDATE studio_files SET public=1 WHERE id=? AND agency=? AND done=1", s(p.id, 36), agency); return OK; }
  if (op === "files") return all("SELECT * FROM studio_files WHERE agency=? AND done=1 ORDER BY created_at DESC", agency).map(fileJson);
  if (op === "job_new") {
    const key = s(p.key, 100);
    if (!get("SELECT 1 FROM studio_jobs WHERE agency=? AND idem_key=? AND status IN ('queued','running')", agency, key))
      exec("INSERT INTO studio_jobs(id,agency,kind,idem_key,input,status,progress,message,attempts,created_at,updated_at) VALUES (?,?,?,?,?,'queued',0,'',0,?,?)", s(p.id, 36), agency, s(p.kind, 20), key, JSON.stringify(p.input), now(), now());
    return jobJson(get("SELECT * FROM studio_jobs WHERE agency=? AND idem_key=? ORDER BY created_at DESC LIMIT 1", agency, key)!);
  }
  if (op === "jobs") return all("SELECT * FROM studio_jobs WHERE agency=? ORDER BY created_at DESC LIMIT 60", agency).map(jobJson);
  if (op === "job_retry") {
    exec("UPDATE studio_jobs SET status='queued',progress=0,message='',attempts=0,worker=NULL,lease_until=NULL,updated_at=? WHERE id=? AND agency=? AND status IN ('failed','cancelled') AND NOT EXISTS (SELECT 1 FROM studio_jobs o WHERE o.agency=studio_jobs.agency AND o.idem_key=studio_jobs.idem_key AND o.status IN ('queued','running'))", now(), s(p.id, 36), agency);
    return OK;
  }
  if (op === "job_cancel") { exec("UPDATE studio_jobs SET status='cancelled',lease_until=NULL,updated_at=? WHERE id=? AND agency=? AND status IN ('queued','running')", now(), s(p.id, 36), agency); return OK; }
  if (op === "worker") { const w = get("SELECT * FROM studio_worker ORDER BY seen_at DESC LIMIT 1"); return w ? { name: w.name, info: JSON.parse(w.info as string), seenAt: w.seen_at } : null; }
  if (op === "inquiries" && agency === "ambientar") return all("SELECT * FROM inquiries WHERE done=0 ORDER BY created_at DESC").map((r) => ({ id: r.id, name: r.name, contact: r.contact, message: r.message, service: r.service, source: r.source, createdAt: r.created_at }));
  if (op === "inquiry_done" && agency === "ambientar") { exec("UPDATE inquiries SET done=1 WHERE id=?", s(p.id, 36)); return OK; }
  throw new Error("bad_operation");
}

export function worker(op: string, p: P): unknown {
  if (op === "beat") { exec("INSERT OR REPLACE INTO studio_worker(name,info,seen_at) VALUES (?,?,?)", s(p.worker, 60), JSON.stringify(p.info ?? {}), now()); return OK; }
  if (op === "claim") {
    const t = Date.now();
    exec("UPDATE studio_jobs SET status='failed',message='El equipo se detuvo varias veces con este trabajo.',updated_at=? WHERE status='running' AND lease_until < ? AND attempts >= 3", now(), t);
    const j = get("SELECT id FROM studio_jobs WHERE status='queued' OR (status='running' AND lease_until < ?) ORDER BY created_at LIMIT 1", t);
    if (!j) return null;
    exec("UPDATE studio_jobs SET status='running',attempts=attempts+1,worker=?,lease_until=?,updated_at=? WHERE id=?", s(p.worker, 60), t + 300_000, now(), j.id as string);
    return jobJson(get("SELECT * FROM studio_jobs WHERE id=?", j.id as string)!);
  }
  const j = get("SELECT * FROM studio_jobs WHERE id=? AND worker=? AND status='running'", s(p.job, 36), s(p.worker, 60));
  if (!j) throw new Error("job_not_held");
  const id = j.id as string;
  if (op === "progress") { exec("UPDATE studio_jobs SET progress=?,message=?,lease_until=?,updated_at=? WHERE id=?", Number(p.progress), s(p.message, 200), Date.now() + 300_000, now(), id); return OK; }
  if (op === "complete") { exec("UPDATE studio_jobs SET status='done',progress=100,message='',output=?,lease_until=NULL,updated_at=? WHERE id=?", JSON.stringify(p.output), now(), id); return OK; }
  if (op === "fail") { exec("UPDATE studio_jobs SET status=?,message=?,lease_until=NULL,updated_at=? WHERE id=?", p.retry && Number(j.attempts) < 3 ? "queued" : "failed", s(p.error, 300), now(), id); return OK; }
  if (FILE_OPS.includes(op) && op !== "file_delete") return fileOp(op, j.agency as string, p, true);
  throw new Error("bad_operation");
}

export function publicOp(op: string, p: P): unknown {
  if (op === "file_meta" || op === "chunk_get") {
    const f = get("SELECT agency FROM studio_files WHERE id=? AND public=1 AND done=1", s(p.id, 36));
    return f ? fileOp(op, f.agency as string, p, false) : null;
  }
  if (op === "inquiry") {
    if (Number(get("SELECT count(*) n FROM inquiries WHERE created_at > ?", new Date(Date.now() - 3600_000).toISOString())!.n) >= 20) throw new Error("busy");
    exec("INSERT INTO inquiries(id,name,contact,message,service,source,created_at) VALUES (?,?,?,?,?,?,?)", randomUUID(), s(p.name, 120), s(p.contact, 160), s(p.message, 1500), s(p.service, 120), s(p.source, 80), now());
    return OK;
  }
  if (op === "inquiry_ready") return OK;
  throw new Error("bad_operation");
}
