"use client";
import { useSyncExternalStore } from "react";
import { seedState } from "./seed";
import type { Appointment, Channel, Conversation, DashState, Lead, Message, Post, PostResult, StageId } from "./types";
import { stageLabel } from "./types";

// Local persistence: one JSON document in localStorage. Nothing leaves the browser in this layer.
const KEY = "ambientar.dashboard.v1";
let state: DashState | null = null;
const listeners = new Set<() => void>();

const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
const nowIso = () => new Date().toISOString();

function load(): DashState {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw) as DashState; if (s?.v === 1 && Array.isArray(s.leads)) return s; }
  } catch { /* corrupted: fall through to a fresh demo */ }
  const s = seedState();
  window.localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}
function emit() { listeners.forEach((l) => l()); }
function commit(next: DashState) {
  state = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* quota: keep in memory */ }
  emit();
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { state = load(); emit(); } };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(cb); window.removeEventListener("storage", onStorage); };
}
const getSnapshot = (): DashState | null => { if (typeof window === "undefined") return null; if (!state) state = load(); return state; };

/** null until the browser has loaded the saved data (avoids a server/client mismatch). */
export function useDash(): DashState | null { return useSyncExternalStore(subscribe, getSnapshot, () => null); }

const upd = (fn: (s: DashState) => DashState) => { const s = getSnapshot(); if (s) commit(fn(s)); };
const log = (l: Lead, text: string): Lead => ({ ...l, updatedAt: nowIso(), activity: [{ at: nowIso(), text }, ...l.activity].slice(0, 60) });

export const actions = {
  patchLead(id: string, patch: Partial<Lead>, note?: string) {
    upd((s) => ({ ...s, leads: s.leads.map((l) => (l.id === id ? (note ? log({ ...l, ...patch }, note) : { ...l, ...patch, updatedAt: nowIso() }) : l)) }));
  },
  saveBrief(id: string, brief: Lead["brief"]) {
    upd((s) => ({ ...s, leads: s.leads.map((l) => (l.id === id ? log({ ...l, brief }, "Datos del proyecto actualizados.") : l)) }));
  },
  setStage(id: string, stage: StageId) {
    upd((s) => ({ ...s, leads: s.leads.map((l) => (l.id === id && l.stage !== stage ? log({ ...l, stage }, `Etapa: ${stageLabel(stage)}.`) : l)) }));
  },
  setFollowUp(id: string, date: string) {
    upd((s) => ({ ...s, leads: s.leads.map((l) => (l.id === id ? log({ ...l, followUp: date }, date ? `Seguimiento asignado para el ${date}.` : "Seguimiento retirado.") : l)) }));
  },
  addAppointment(id: string, a: Omit<Appointment, "id">) {
    upd((s) => ({ ...s, leads: s.leads.map((l) => (l.id === id ? log({ ...l, appointments: [...l.appointments, { ...a, id: uid("ap") }] }, `${a.kind === "visita" ? "Visita al sitio" : "Consulta"} agendada: ${a.at.replace("T", " ")}.`) : l)) }));
  },
  removeAppointment(id: string, apId: string) {
    upd((s) => ({ ...s, leads: s.leads.map((l) => (l.id === id ? log({ ...l, appointments: l.appointments.filter((a) => a.id !== apId) }, "Cita eliminada.") : l)) }));
  },
  markRead(convId: string) { upd((s) => ({ ...s, conversations: s.conversations.map((c) => (c.id === convId && c.unread ? { ...c, unread: false } : c)) })); },
  /** Saves Cecilia's reply in the thread. `delivery` says honestly whether anything was really sent. */
  reply(convId: string, text: string, delivery: Message["delivery"]) {
    upd((s) => {
      const conv = s.conversations.find((c) => c.id === convId); if (!conv) return s;
      const m: Message = { id: uid("m"), from: "cecilia", text, at: nowIso(), delivery };
      return { ...s, conversations: s.conversations.map((c) => (c.id === convId ? { ...c, messages: [...c.messages, m] } : c)),
        leads: s.leads.map((l) => (l.id === conv.leadId ? log(l, delivery === "enviado" ? "Respuesta enviada." : "Respuesta guardada como borrador (no se envió).") : l)) };
    });
  },
  /** An inbound message from a connected channel (or the demo simulator): attaches to the lead of that thread, or creates the lead. */
  ingest(e: { key: string; channel: Channel; thread: string; name: string; text: string; at: string; accountId?: string; demo?: boolean }) {
    upd((s) => {
      if (s.seenInbound.includes(e.key)) return s;
      let lead = s.leads.find((l) => l.externalThread === `${e.channel}:${e.thread}`);
      const leads = [...s.leads]; const conversations = [...s.conversations];
      const msg: Message = { id: uid("m"), from: "cliente", text: e.text, at: e.at, delivery: "recibido" };
      if (!lead) {
        const t = nowIso();
        lead = { id: uid("lead"), name: e.name, contact: e.thread, channel: e.channel, stage: "nuevo", brief: { type: "", location: "", land: "", areaM2: "", budget: "", startDate: "" }, appointments: [], followUp: "", notes: "", createdAt: t, updatedAt: t,
          externalThread: `${e.channel}:${e.thread}`, demo: e.demo, activity: [{ at: t, text: `Consulta recibida por ${e.channel}${e.demo ? " (mensaje de demostración)" : ""}.` }] };
        leads.unshift(lead);
        conversations.unshift({ id: uid("conv"), leadId: lead.id, channel: e.channel, messages: [msg], unread: true, accountId: e.accountId, demo: e.demo });
      } else {
        const i = conversations.findIndex((c) => c.leadId === lead!.id);
        if (i >= 0) conversations[i] = { ...conversations[i], messages: [...conversations[i].messages, msg], unread: true };
      }
      return { ...s, leads, conversations, seenInbound: [...s.seenInbound, e.key].slice(-300) };
    });
  },
  savePost(p: Partial<Post> & { id?: string }): string {
    const id = p.id ?? uid("post");
    upd((s) => {
      const old = s.posts.find((x) => x.id === id);
      // any edit of an approved post withdraws the approval: Cecilia must approve the final text
      const edited = !!old && (old.status === "aprobado" || old.status === "pendiente") && ["caption", "title", "imageUrl", "targets", "scheduledFor"].some((k) => k in p && JSON.stringify((p as Record<string, unknown>)[k]) !== JSON.stringify((old as unknown as Record<string, unknown>)[k]));
      const base: Post = old ?? { id, title: "", caption: "", imageUrl: "", projectId: "", targets: [], scheduledFor: "", status: "borrador", results: [], demo: true, updatedAt: nowIso() };
      const next: Post = { ...base, ...p, id, updatedAt: nowIso(), ...(edited ? { status: "borrador" as const, approvedAt: undefined } : {}) };
      return { ...s, posts: old ? s.posts.map((x) => (x.id === id ? next : x)) : [next, ...s.posts] };
    });
    return id;
  },
  deletePost(id: string) { upd((s) => ({ ...s, posts: s.posts.filter((p) => p.id !== id) })); },
  requestApproval(id: string) { upd((s) => ({ ...s, posts: s.posts.map((p) => (p.id === id && p.status === "borrador" ? { ...p, status: "pendiente", updatedAt: nowIso() } : p)) })); },
  approve(id: string) { upd((s) => ({ ...s, posts: s.posts.map((p) => (p.id === id && p.status === "pendiente" ? { ...p, status: "aprobado", approvedAt: nowIso(), updatedAt: nowIso() } : p)) })); },
  returnToDraft(id: string) { upd((s) => ({ ...s, posts: s.posts.map((p) => (p.id === id ? { ...p, status: "borrador", approvedAt: undefined, updatedAt: nowIso() } : p)) })); },
  recordPublish(id: string, results: PostResult[]) {
    upd((s) => ({ ...s, posts: s.posts.map((p) => (p.id === id ? { ...p, results: [...p.results, ...results], status: results.some((r) => r.ok) ? "publicado" : p.status, updatedAt: nowIso() } : p)) }));
  },
  resetDemo() { commit(seedState()); },
};
export type Actions = typeof actions;
export type { Conversation };
