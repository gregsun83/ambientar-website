import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { validKey } from "./email-oauth";
import type { SocialConn } from "./oauth";

// Server-side storage for account connections and the inbound message queue.
// LOCAL DEVELOPMENT: one JSON file under ./.data (git-ignored). Tokens inside it are AES-256-GCM encrypted.
// PRODUCTION needs a real database instead (file systems on serverless hosts are not persistent): that is a separate decision, see docs/ACCOUNT_CONNECTIONS.md.
const DIR = path.join(process.cwd(), ".data");
const FILE = path.join(DIR, "connections.json");

export interface StoredConn {
  social?: SocialConn;                       // facebook / instagram / tiktok / youtube
  demo?: boolean;                            // simulated account: nothing real behind it
  gmail?: { refresh: string; at: string; email?: string };       // encrypted refresh token, send-only
  whatsapp?: { name: string; number?: string; at: string };      // credentials stay in server env; only the verified name is kept
}
export interface QueuedInbound { key: string; channel: "whatsapp" | "instagram" | "facebook" | "email"; thread: string; name: string; text: string; at: string; accountId: string; demo: boolean }
export interface Db { conns: Record<string, StoredConn>; inbox: QueuedInbound[] }

function ensure() { fs.mkdirSync(DIR, { recursive: true }); }
export function readDb(): Db {
  try { const d = JSON.parse(fs.readFileSync(FILE, "utf8")) as Db; return { conns: d.conns ?? {}, inbox: d.inbox ?? [] }; } catch { return { conns: {}, inbox: [] }; }
}
export function writeDb(db: Db) { ensure(); const tmp = FILE + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 }); fs.renameSync(tmp, FILE); }
export function mutate<T>(fn: (db: Db) => T): T { const db = readDb(); const r = fn(db); writeDb(db); return r; }

/** Encryption key: INTEGRATION_ENC_KEY from the server env. In development only, a throw-away key is generated once and kept next to the data (never in production). */
export function encKey(): string | null {
  const e = process.env.INTEGRATION_ENC_KEY;
  if (validKey(e)) return e;
  if (process.env.NODE_ENV === "production") return null;
  const f = path.join(DIR, "dev.key");
  try { const k = fs.readFileSync(f, "utf8").trim(); if (validKey(k)) return k; } catch { /* create below */ }
  ensure(); const k = crypto.randomBytes(32).toString("base64"); fs.writeFileSync(f, k, { mode: 0o600 }); return k;
}
export const siteUrl = () => (process.env.AMBIENTAR_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
export const demoAccountsAllowed = () => process.env.AMBIENTAR_DEMO_ACCOUNTS !== "off";
/** Real sends and real publications stay OFF until the owner turns them on in the server env. */
export const liveSendEnabled = () => process.env.AMBIENTAR_LIVE_SEND === "on";
export const livePublishEnabled = () => process.env.AMBIENTAR_LIVE_PUBLISH === "on";
export const enqueue = (e: QueuedInbound) => mutate((db) => { if (!db.inbox.some((x) => x.key === e.key)) db.inbox = [...db.inbox, e].slice(-200); });
