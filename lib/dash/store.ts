"use client";
import { useSyncExternalStore } from "react";
import type { Cmd } from "./reducers";
import type { Appointment, DashState, Lead, Message, Post, ProjectBrief, StageId, Channel } from "./types";

// Client side of the dashboard data. The SERVER owns the data (SQLite, per workspace); this module keeps a copy, applies the state every command returns,
// and refreshes it every few seconds so a second browser sees changes. Nothing is persisted in the browser any more.
export type Workspace = "demo" | "real";
let state: DashState | null = null;
let workspace: Workspace = "demo";
let meta = { protected: false, email: null as string | null, canDemo: true, canApprove: true };
let started = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const same = (a: DashState | null, b: DashState) => !!a && JSON.stringify(a) === JSON.stringify(b);

function set(ws: Workspace, s: DashState) { if (ws !== workspace || !same(state, s)) { workspace = ws; state = s; emit(); } }
export async function refresh() {
  try {
    const r = await fetch("/api/dashboard/state", { cache: "no-store" });
    if (r.status === 401) { window.location.href = "/entrar"; return; }   // session ended
    if (r.ok) { const j = (await r.json()) as { workspace: Workspace; state: DashState; protected?: boolean; email?: string | null; canDemo?: boolean; canApprove?: boolean }; meta = { protected: !!j.protected, email: j.email ?? null, canDemo: j.canDemo !== false, canApprove: j.canApprove !== false }; set(j.workspace, j.state); }
  } catch { /* offline: keep what we have */ }
}
function start() {
  if (started || typeof window === "undefined") return;
  started = true; void refresh();
  setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 4000);
  window.addEventListener("focus", () => void refresh());
}
function subscribe(cb: () => void) { listeners.add(cb); start(); return () => { listeners.delete(cb); }; }

/** null until the first answer from the server. */
export function useDash(): DashState | null { return useSyncExternalStore(subscribe, () => state, () => null); }
export function useWorkspace(): Workspace { return useSyncExternalStore(subscribe, () => workspace, () => "demo" as Workspace); }

async function send(cmd: Cmd): Promise<string | undefined> {
  try {
    const r = await fetch("/api/dashboard/state", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cmd }) });
    if (!r.ok) return undefined;
    const j = (await r.json()) as { workspace: Workspace; state: DashState; id?: string };
    set(j.workspace, j.state); return j.id;
  } catch { return undefined; }
}
export async function switchWorkspace(ws: Workspace | "default") {
  const r = await fetch("/api/dashboard/state", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspace: ws }) });
  if (r.ok) await refresh();
}
export function useMeta() { return useSyncExternalStore(subscribe, () => meta, () => ({ protected: false, email: null as string | null, canDemo: true, canApprove: true })); }
/** Used by the publish route's response: it already persisted the result on the server. */
export function applyServerState(s: DashState) { set(workspace, s); }

export const actions = {
  setServiceScope: (id: string, scope: string) => send({ t: "setServiceScope", id, scope }),
  addLead: (name: string, contact: string, channel: Channel) => send({ t: "addLead", name, contact, channel }),
  patchLead: (id: string, patch: Partial<Pick<Lead, "notes" | "name" | "contact">>) => send({ t: "patchLead", id, patch }),
  saveBrief: (id: string, brief: ProjectBrief) => send({ t: "saveBrief", id, brief }),
  setStage: (id: string, stage: StageId) => send({ t: "setStage", id, stage }),
  setFollowUp: (id: string, date: string) => send({ t: "setFollowUp", id, date }),
  addAppointment: (id: string, a: Omit<Appointment, "id">) => send({ t: "addAppointment", id, a }),
  removeAppointment: (id: string, apId: string) => send({ t: "removeAppointment", id, apId }),
  markRead: (convId: string) => send({ t: "markRead", convId }),
  reply: (convId: string, text: string, delivery: Message["delivery"]) => send({ t: "reply", convId, text, delivery }),
  savePost: (patch: Partial<Pick<Post, "title" | "caption" | "imageUrl" | "projectId" | "targets" | "scheduledFor">>, id?: string) => send({ t: "savePost", id, patch }),
  deletePost: (id: string) => send({ t: "deletePost", id }),
  requestApproval: (id: string) => send({ t: "requestApproval", id }),
  approve: (id: string) => send({ t: "approve", id }),
  returnToDraft: (id: string) => send({ t: "returnToDraft", id }),
  resetDemo: () => send({ t: "resetDemo" }),
};
