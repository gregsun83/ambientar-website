import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db, type Workspace } from "../dash/db";
import { validKey } from "./email-oauth";
import type { SocialConn } from "./oauth";

// Server-side storage for account connections: SQLite table account_connections (see lib/dash/db.ts), one row per provider and workspace.
// Tokens inside are AES-256-GCM encrypted. A demo account exists only in the demo workspace, a real one only in the real workspace.
// LOCAL: .data/ambientar.db (git-ignored). A hosted deployment needs the Postgres version of this table (db/postgres-draft), not applied yet.
const DIR = path.join(process.cwd(), ".data");

export interface StoredConn {
  buffer?: { token: string; org: string; channel: string; name: string; automatic: boolean; channels?: import("./buffer").Channels };
  social?: SocialConn;                       // facebook / instagram / tiktok / youtube
  demo?: boolean;                            // simulated account: nothing real behind it
  gmail?: { refresh: string; at: string; email?: string };       // encrypted refresh token, send-only
  whatsapp?: { name: string; number?: string; at: string };      // credentials stay in server env; only the verified name is kept
}
export interface Db { conns: Record<string, StoredConn> }

export function readDb(ws: Workspace): Db {
  const rows = db().prepare("SELECT provider, data FROM account_connections WHERE workspace=?").all(ws) as { provider: string; data: string }[];
  const conns: Record<string, StoredConn> = {};
  for (const r of rows) { try { conns[r.provider] = JSON.parse(r.data) as StoredConn; } catch { /* skip a corrupted row */ } }
  return { conns };
}
export function mutate<T>(ws: Workspace, fn: (d: Db) => T): T {
  const d = readDb(ws), before = JSON.stringify(d.conns), r = fn(d);
  if (JSON.stringify(d.conns) !== before) {
    const h = db(), now = new Date().toISOString();
    h.exec("BEGIN IMMEDIATE");
    try {
      h.prepare("DELETE FROM account_connections WHERE workspace=?").run(ws);
      const ins = h.prepare("INSERT INTO account_connections(provider, workspace, data, updated_at) VALUES (?,?,?,?)");
      for (const [p, c] of Object.entries(d.conns)) ins.run(p, ws, JSON.stringify(c), now);
      h.exec("COMMIT");
    } catch (e) { h.exec("ROLLBACK"); throw e; }
  }
  return r;
}

/** Encryption key: INTEGRATION_ENC_KEY from the server env. In development only, a throw-away key is generated once and kept next to the data (never in production). */
export function encKey(): string | null {
  const e = process.env.INTEGRATION_ENC_KEY;
  if (validKey(e)) return e;
  if (process.env.NODE_ENV === "production") return null;
  const f = path.join(DIR, "dev.key");
  try { const k = fs.readFileSync(f, "utf8").trim(); if (validKey(k)) return k; } catch { /* create below */ }
  fs.mkdirSync(DIR, { recursive: true }); const k = crypto.randomBytes(32).toString("base64"); fs.writeFileSync(f, k, { mode: 0o600 }); return k;
}
export const siteUrl = () => (process.env.AMBIENTAR_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
export const demoAccountsAllowed = () => process.env.AMBIENTAR_DEMO_ACCOUNTS !== "off";
/** Real sends and real publications stay OFF until the owner turns them on in the server env. */
export const liveSendEnabled = () => process.env.AMBIENTAR_LIVE_SEND === "on";
export const livePublishEnabled = () => process.env.AMBIENTAR_LIVE_PUBLISH === "on";
