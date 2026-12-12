import { workspaceCommand } from "../auth/supabase";
import { AGENCY_DEMO } from "../auth/config";
import { apply, type Cmd } from "./reducers";
import { seedState } from "./seed";
import type { DashState } from "./types";
import type { StoredConn } from "../connect/store";

// Postgres (Supabase) data driver. Uses the service-role client, so EVERY call takes the agency id derived from the verified session (see access.ts).
// State is loaded and saved through two SECURITY DEFINER functions (db/postgres-draft/0001_ambientar_core.sql): dash_load / dash_save.
// dash_save is atomic and rejects a stale revision, so two browsers editing at once cannot silently overwrite each other: the command is re-applied on the fresh state.
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;

async function load(agency: string): Promise<{ rev: number; initialized: boolean; state: DashState }> {
  return workspaceCommand("load", agency);
}
async function save(agency: string, state: DashState, rev: number): Promise<{ ok: boolean; rev: number }> {
  return workspaceCommand("save", agency, { state, revision: rev });
}
export async function pgLoadState(agency: string): Promise<DashState> {
  const r = await load(agency);
  if (!r.initialized && agency === AGENCY_DEMO) { const s = seedState(); await save(agency, s, r.rev); return s; }   // demo agency starts with the walkthrough data, the real one empty
  return r.state;
}
export async function pgRunCommand(agency: string, cmd: Cmd): Promise<{ state: DashState; id?: string }> {
  for (let i = 0; i < 5; i++) {
    const r = await load(agency);
    const cur = !r.initialized && agency === AGENCY_DEMO ? seedState() : r.state;
    const out = apply(cur, cmd, { now: () => new Date().toISOString(), uid, demo: agency === AGENCY_DEMO });
    const w = await save(agency, out.state, r.rev);
    if (w.ok) return out;
  }
  throw new Error("dash_save: too many concurrent edits");
}
export async function pgReadConns(agency: string): Promise<Record<string, StoredConn>> {
  return workspaceCommand("connections", agency);
}
export async function pgWriteConns(agency: string, before: Record<string, StoredConn>, after: Record<string, StoredConn>) {
  const changes: Record<string, StoredConn | null> = {};
  for (const provider of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[provider]) !== JSON.stringify(after[provider])) {
      changes[provider] = after[provider] ?? null;
    }
  }
  if (Object.keys(changes).length) await workspaceCommand("update_connections", agency, changes);
}
