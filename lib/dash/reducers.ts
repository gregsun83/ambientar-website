// Pure command reducers: the ONLY place dashboard data changes. The server applies them (authoritative) and persists the result.
import { seedState } from "./seed";
import type { Appointment, Channel, DashState, Lead, Message, Post, PostResult, ProjectBrief, StageId } from "./types";
import { stageLabel } from "./types";

import { currentScope, latestScopeEntry, scopeEntry, serviceScopes } from "./scope";

const bufferReserved = (p: Post) => p.results.some(r => r.target === "Reserva Buffer");
export type Cmd =
  | { t: "reserveBuffer"; id: string; approvedAt: string }
  | { t: "deliveryBuffer"; id: string; ok: boolean; at: string; detail: string; url?: string | null }
  | { t: "cancelBuffer"; id: string }
  | { t: "finishBuffer"; id: string; ok: boolean; detail: string; due?: string }
  | { t: "setServiceScope"; id: string; scope: string }
  | { t: "addLead"; name: string; contact: string; channel: Channel }
  | { t: "patchLead"; id: string; patch: Partial<Pick<Lead, "notes" | "name" | "contact">> }
  | { t: "saveBrief"; id: string; brief: ProjectBrief }
  | { t: "setStage"; id: string; stage: StageId }
  | { t: "setFollowUp"; id: string; date: string }
  | { t: "addAppointment"; id: string; a: Omit<Appointment, "id"> }
  | { t: "removeAppointment"; id: string; apId: string }
  | { t: "markRead"; convId: string }
  | { t: "reply"; convId: string; text: string; delivery: Message["delivery"] }
  | { t: "ingest"; key: string; channel: Channel; thread: string; name: string; text: string; at: string; accountId?: string; demo?: boolean }
  | { t: "savePost"; id?: string; patch: Partial<Pick<Post, "title" | "caption" | "imageUrl" | "projectId" | "targets" | "scheduledFor">> }
  | { t: "deletePost"; id: string }
  | { t: "requestApproval"; id: string }
  | { t: "approve"; id: string }
  | { t: "returnToDraft"; id: string }
  | { t: "recordPublish"; id: string; results: PostResult[] }
  | { t: "resetDemo" };

export interface Env { now: () => string; uid: (prefix: string) => string; demo: boolean }
export interface Out { state: DashState; id?: string }

const EMPTY_BRIEF: ProjectBrief = { type: "", location: "", land: "", areaM2: "", budget: "", startDate: "" };
export const emptyState = (): DashState => ({ v: 1, leads: [], conversations: [], posts: [], portfolio: [], seenInbound: [] });
const str = (x: unknown, max = 4000) => (typeof x === "string" ? x.slice(0, max) : "");

export function apply(s: DashState, c: Cmd, env: Env): Out {
  const now = env.now();
  const log = (l: Lead, text: string): Lead => {
    const activity = [{ at: now, text }, ...l.activity].slice(0, 60);
    // Keep the current scope when older activity rolls off the timeline.
    const scope = latestScopeEntry(l.activity);
    if (scope && !latestScopeEntry(activity)) activity[activity.length - 1] = scope;
    return { ...l, updatedAt: now, activity };
  };
  const mapLead = (id: string, fn: (l: Lead) => Lead): DashState => ({ ...s, leads: s.leads.map((l) => (l.id === id ? fn(l) : l)) });
  const mapPost = (id: string, fn: (p: Post) => Post): DashState => ({ ...s, posts: s.posts.map((p) => (p.id === id ? fn(p) : p)) });

  switch (c.t) {
    case "resetDemo": return { state: seedState() };
    case "addLead": {
      const id = env.uid("lead");
      const lead: Lead = { id, name: str(c.name, 200) || "Sin nombre", contact: str(c.contact, 200), channel: c.channel, stage: "nuevo", brief: { ...EMPTY_BRIEF }, appointments: [], followUp: "", notes: "", createdAt: now, updatedAt: now, demo: env.demo || undefined,
        activity: [{ at: now, text: "Contacto creado manualmente." }] };
      return { state: { ...s, leads: [lead, ...s.leads], conversations: [{ id: env.uid("conv"), leadId: id, channel: c.channel, messages: [], unread: false, demo: env.demo || undefined }, ...s.conversations] }, id };
    }
    case "patchLead": return { state: mapLead(c.id, (l) => ({ ...l, ...(c.patch.notes !== undefined ? { notes: str(c.patch.notes) } : {}), ...(c.patch.name ? { name: str(c.patch.name, 200) } : {}), ...(c.patch.contact !== undefined ? { contact: str(c.patch.contact, 200) } : {}), updatedAt: now })) };
    case "setServiceScope": {
      if (c.scope !== "" && !serviceScopes.some(scope => scope === c.scope)) throw new Error("Invalid service scope");
      const lead = s.leads.find(l => l.id === c.id);
      if (!lead) return { state: s };
      return { state: mapLead(c.id, l => currentScope(l) === c.scope ? l : log(l, scopeEntry(c.scope))), id: c.id };
    }
    case "saveBrief": return { state: mapLead(c.id, (l) => log({ ...l, brief: { type: str(c.brief.type, 100), location: str(c.brief.location, 200), land: c.brief.land, areaM2: str(c.brief.areaM2, 40), budget: str(c.brief.budget, 80), startDate: str(c.brief.startDate, 10) } }, "Datos del proyecto actualizados.")) };
    case "setStage": return { state: mapLead(c.id, (l) => (l.stage === c.stage ? l : log({ ...l, stage: c.stage }, `Etapa: ${stageLabel(c.stage)}.`))) };
    case "setFollowUp": return { state: mapLead(c.id, (l) => log({ ...l, followUp: str(c.date, 10) }, c.date ? `Seguimiento asignado para el ${c.date}.` : "Seguimiento retirado.")) };
    case "addAppointment": return { state: mapLead(c.id, (l) => log({ ...l, appointments: [...l.appointments, { id: env.uid("ap"), kind: c.a.kind === "visita" ? "visita" : "consulta", at: str(c.a.at, 25), place: str(c.a.place, 200), note: str(c.a.note, 500) }] },
      `${c.a.kind === "visita" ? "Visita al sitio" : "Consulta"} agendada: ${str(c.a.at, 25).replace("T", " ")}.`)) };
    case "removeAppointment": return { state: mapLead(c.id, (l) => log({ ...l, appointments: l.appointments.filter((a) => a.id !== c.apId) }, "Cita eliminada.")) };
    case "markRead": return { state: { ...s, conversations: s.conversations.map((x) => (x.id === c.convId && x.unread ? { ...x, unread: false } : x)) } };
    case "reply": {
      const conv = s.conversations.find((x) => x.id === c.convId); if (!conv || !str(c.text).trim()) return { state: s };
      const m: Message = { id: env.uid("m"), from: "cecilia", text: str(c.text, 4000), at: now, delivery: c.delivery };
      return { state: { ...s, conversations: s.conversations.map((x) => (x.id === c.convId ? { ...x, messages: [...x.messages, m] } : x)),
        leads: s.leads.map((l) => (l.id === conv.leadId ? log(l, c.delivery === "enviado" ? "Respuesta enviada." : "Respuesta guardada como borrador (no se envió).") : l)) } };
    }
    case "ingest": {
      if (s.seenInbound.includes(c.key)) return { state: s };
      const msg: Message = { id: env.uid("m"), from: "cliente", text: str(c.text, 2000), at: c.at, delivery: "recibido" };
      const leads = [...s.leads], conversations = [...s.conversations];
      let lead = leads.find((l) => l.externalThread === `${c.channel}:${c.thread}`);
      if (!lead) {
        lead = { id: env.uid("lead"), name: str(c.name, 200) || c.thread, contact: c.thread, channel: c.channel, stage: "nuevo", brief: { ...EMPTY_BRIEF }, appointments: [], followUp: "", notes: "", createdAt: now, updatedAt: now, externalThread: `${c.channel}:${c.thread}`, demo: c.demo || undefined,
          activity: [{ at: now, text: `Consulta recibida por ${c.channel}${c.demo ? " (mensaje de demostración)" : ""}.` }] };
        leads.unshift(lead);
        conversations.unshift({ id: env.uid("conv"), leadId: lead.id, channel: c.channel, messages: [msg], unread: true, accountId: c.accountId, demo: c.demo || undefined });
      } else {
        const i = conversations.findIndex((x) => x.leadId === lead!.id);
        if (i >= 0) conversations[i] = { ...conversations[i], messages: [...conversations[i].messages, msg], unread: true };
      }
      return { state: { ...s, leads, conversations, seenInbound: [...s.seenInbound, c.key].slice(-300) } };
    }
    case "savePost": {
      const id = c.id ?? env.uid("post"), old = s.posts.find((p) => p.id === id), p = c.patch;
      if (c.id && !old) return { state: s };
      if (old && (old.status === "aprobado" || old.status === "publicado")) return { state: s };   // approved/published text is final: return to draft first
      const base: Post = old ?? { id, title: "", caption: "", imageUrl: "", projectId: "", targets: [], scheduledFor: "", status: "borrador", results: [], demo: env.demo || undefined, updatedAt: now };
      // editing a post that awaits approval sends it back to draft: Cecilia must approve the final text
      const edited = !!old && old.status === "pendiente";
      const next: Post = { ...base, title: p.title !== undefined ? str(p.title, 200) : base.title, caption: p.caption !== undefined ? str(p.caption, 5000) : base.caption, imageUrl: p.imageUrl !== undefined ? str(p.imageUrl, 1500) : base.imageUrl,
        projectId: p.projectId !== undefined ? str(p.projectId, 60) : base.projectId, targets: Array.isArray(p.targets) ? p.targets.filter((x) => typeof x === "string").slice(0, 8) : base.targets, scheduledFor: p.scheduledFor !== undefined ? str(p.scheduledFor, 10) : base.scheduledFor,
        updatedAt: now, ...(edited ? { status: "borrador" as const, approvedAt: undefined } : {}) };
      return { state: { ...s, posts: old ? s.posts.map((x) => (x.id === id ? next : x)) : [next, ...s.posts] }, id };
    }
    case "deletePost": return { state: { ...s, posts: s.posts.filter((p) => p.id !== c.id || p.status === "publicado" || bufferReserved(p)) } };
    case "requestApproval": return { state: mapPost(c.id, (p) => (p.status === "borrador" && p.title.trim() && p.caption.trim() ? { ...p, status: "pendiente", updatedAt: now } : p)) };
    case "approve": return { state: mapPost(c.id, (p) => (p.status === "pendiente" ? { ...p, status: "aprobado", approvedAt: now, updatedAt: now } : p)) };
    case "returnToDraft": return { state: mapPost(c.id, (p) => (p.status === "publicado" || bufferReserved(p) ? p : { ...p, status: "borrador", approvedAt: undefined, updatedAt: now })) };
    case "reserveBuffer": {
      const post = s.posts.find(p => p.id === c.id);
      if (!post || post.status !== "aprobado" || post.approvedAt !== c.approvedAt || bufferReserved(post)) return {state:s};
      return {id:c.id,state:mapPost(c.id,p => ({...p,results:[...p.results,{target:"Reserva Buffer",mode:"real",at:now,ok:false,detail:"Envío iniciado. Si no aparece la confirmación, revisa la cola de Buffer."}]}))};
    }
    case "finishBuffer": return {state:mapPost(c.id,p => ({...p,status:c.ok ? "publicado" : p.status,
      results:[...p.results.filter(r => r.target !== "Reserva Buffer"),{target:p.targets[0] ?? "Instagram (Buffer)",mode:"real",at:c.ok && c.due ? c.due : now,ok:c.ok,detail:c.detail}]}))};
    case "deliveryBuffer": return { state: mapPost(c.id, (p) => ({ ...p, updatedAt: now, results: [...p.results.filter((r) => r.target !== "Entrega Buffer"), { target: "Entrega Buffer", mode: "real", ok: c.ok, at: c.at, detail: str(c.detail, 500), url: c.url ?? null }] })) };
    // cancelled in Buffer: nothing will be sent, so it is a draft again and needs a new approval
    case "cancelBuffer": return { state: mapPost(c.id, (p) => ({ ...p, status: "borrador", approvedAt: undefined, results: [], updatedAt: now })) };
    case "recordPublish": return { state: mapPost(c.id, (p) => (p.status !== "aprobado" && p.status !== "publicado" ? p : { ...p, results: [...p.results, ...c.results], status: c.results.some((r) => r.ok) ? "publicado" : p.status, updatedAt: now })) };
  }
}
