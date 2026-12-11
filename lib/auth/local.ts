import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { db } from "../dash/db";
import { AGENCY_DEMO, AGENCY_REAL, ownerEmail } from "./config";

// Local magic-link provider (mode "local"): same flow as the hosted one (request link -> one-time link -> session), with membership in SQLite.
// The link is NOT emailed: it is printed in the server console (and returned only when AMBIENTAR_AUTH_DEV_LINKS=on, for automated tests).
export const SESSION_COOKIE = "amb_session";
const SESSION_S = 60 * 60 * 12, LINK_S = 15 * 60, MAX_REQ_PER_HOUR = 5;
const DIR = path.join(process.cwd(), ".data");

function secret(): Buffer {
  if (process.env.AMBIENTAR_SESSION_SECRET) return Buffer.from(process.env.AMBIENTAR_SESSION_SECRET);
  if (process.env.NODE_ENV === "production") throw new Error("AMBIENTAR_SESSION_SECRET is required in production");
  const f = path.join(DIR, "session.key");
  try { return Buffer.from(fs.readFileSync(f, "utf8").trim()); } catch { fs.mkdirSync(DIR, { recursive: true }); const k = crypto.randomBytes(32).toString("hex"); fs.writeFileSync(f, k, { mode: 0o600 }); return Buffer.from(k); }
}
const sign = (p: string) => crypto.createHmac("sha256", secret()).update(`amb-session|${p}`).digest("base64url");
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

/** Seeds the approved owner as member of the real and the demo agency (idempotent). Nobody else is ever added automatically. */
export function ensureMembers() {
  const ins = db().prepare("INSERT OR IGNORE INTO auth_members(email, agency_id, role, created_at) VALUES (?,?,?,?)");
  for (const a of [AGENCY_REAL, AGENCY_DEMO]) ins.run(ownerEmail(), a, "owner", new Date().toISOString());
}
export const membershipsOfEmail = (email: string) => { ensureMembers(); return (db().prepare("SELECT agency_id, role FROM auth_members WHERE email=?").all(email) as { agency_id: string; role: string }[]).map((r) => ({ agency: r.agency_id, role: r.role })); };

/** Returns a one-time link token if (and only if) the email is an approved member. Callers must answer identically either way. */
export function requestLink(email: string): { token: string } | null {
  const now = Math.floor(Date.now() / 1000), d = db();
  d.prepare("DELETE FROM auth_requests WHERE at < ?").run(now - 3600);
  const n = (d.prepare("SELECT count(*) n FROM auth_requests WHERE email=?").get(email) as { n: number }).n;
  d.prepare("INSERT INTO auth_requests(email, at) VALUES (?,?)").run(email, now);
  if (n >= MAX_REQ_PER_HOUR || membershipsOfEmail(email).length === 0) return null;
  const token = crypto.randomBytes(32).toString("base64url");
  d.prepare("INSERT INTO auth_links(hash, email, expires_at) VALUES (?,?,?)").run(sha(token), email, now + LINK_S);
  return { token };
}
/** Consumes a link (single use, expires). Returns the email or null. */
export function consumeLink(token: string): string | null {
  const now = Math.floor(Date.now() / 1000), d = db(), h = sha(token);
  const r = d.prepare("SELECT email, expires_at, used_at FROM auth_links WHERE hash=?").get(h) as { email: string; expires_at: number; used_at: number | null } | undefined;
  if (!r || r.used_at || r.expires_at < now) return null;
  d.prepare("UPDATE auth_links SET used_at=? WHERE hash=?").run(now, h);
  return r.email;
}
export function sessionValue(email: string): string {
  const p = Buffer.from(JSON.stringify({ e: email, exp: Date.now() + SESSION_S * 1000 })).toString("base64url");
  return `${p}.${sign(p)}`;
}
export const SESSION_MAX_AGE = SESSION_S;
export function readSession(): { email: string } | null {
  const v = cookies().get(SESSION_COOKIE)?.value; if (!v) return null;
  const [p, sig] = v.split("."); if (!p || !sig) return null;
  const want = sign(p); if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try { const d = JSON.parse(Buffer.from(p, "base64url").toString()) as { e: string; exp: number }; return d.exp > Date.now() && d.e ? { email: d.e } : null; } catch { return null; }
}
