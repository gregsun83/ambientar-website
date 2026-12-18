"use client";
import Link from "next/link";
import { useState } from "react";
import { actions, useDash } from "@/lib/dash/store";
import { panamaToday } from "@/lib/dash/publishing";
import type { DashState } from "@/lib/dash/types";
import { DemoBadge, Field, Loading, btn, btnGhost, card, input } from "./ui";

export interface AgendaItem { key: string; day: string; dayLabel: string; time: string; kind: "consulta" | "visita" | "seguimiento"; title: string; name: string; leadId: string; place: string; demo?: boolean }
const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("es-PA", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

/** Appointments and follow-up dates of every client, oldest first. */
export function agendaItems(s: DashState): AgendaItem[] {
  return s.leads.flatMap((l) => [
    ...l.appointments.map((a) => ({ key: a.id, day: a.at.slice(0, 10), dayLabel: dayLabel(a.at.slice(0, 10)), time: a.at.slice(11, 16), kind: a.kind, title: a.kind === "visita" ? "Visita al sitio" : "Consulta", name: l.name, leadId: l.id, place: a.place, demo: l.demo })),
    ...(l.followUp && l.stage !== "ganado" && l.stage !== "perdido" ? [{ key: `f-${l.id}`, day: l.followUp, dayLabel: dayLabel(l.followUp), time: "", kind: "seguimiento" as const, title: "Dar seguimiento", name: l.name, leadId: l.id, place: "", demo: l.demo }] : []),
  ]).sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
}

export function AgendaView() {
  const s = useDash();
  const [adding, setAdding] = useState(false);
  const [lead, setLead] = useState(""), [kind, setKind] = useState<"consulta" | "visita">("visita"), [at, setAt] = useState(""), [place, setPlace] = useState("");
  if (!s) return <Loading />;
  const today = panamaToday(), all = agendaItems(s);
  const groups = [
    { title: "Hoy", items: all.filter((i) => i.day === today) },
    { title: "Próximamente", items: all.filter((i) => i.day > today) },
    { title: "Atrasados", items: all.filter((i) => i.day < today && i.kind === "seguimiento") },
  ];
  const past = all.filter((i) => i.day < today && i.kind !== "seguimiento").reverse();
  const row = (i: AgendaItem) => (
    <li key={i.key} data-testid="agenda-item"><Link href={`/dashboard/clientes?c=${i.leadId}`} className={`${card} block !p-4`}>
      <span className="block text-sm font-semibold text-olive first-letter:uppercase">{i.dayLabel}{i.time && ` · ${i.time}`}</span>
      <span className="block font-medium">{i.title}: {i.name} {i.demo && <DemoBadge />}</span>
      {i.place && <span className="block text-sm text-charcoal/60">{i.place}</span>}
    </Link></li>
  );
  return (
    <div className="max-w-2xl space-y-5">
      <header className="space-y-3">
        <h1 className="font-serif text-3xl">Mi agenda</h1>
        <button type="button" className={`${btn} !min-h-12`} onClick={() => setAdding((v) => !v)} data-testid="agenda-new" data-tour="agenda">{adding ? "Cerrar" : "Agendar una cita"}</button>
      </header>
      {adding && (s.leads.length ? <form className={`${card} space-y-3`} data-testid="agenda-form" onSubmit={async (e) => { e.preventDefault(); await actions.addAppointment(lead, { kind, at, place, note: "" }); setAt(""); setPlace(""); setAdding(false); }}>
        <Field label="¿Con quién?"><select required className={input} value={lead} onChange={(e) => setLead(e.target.value)} data-testid="agenda-lead"><option value="">Elige un cliente…</option>{s.leads.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
        <Field label="¿Qué es?"><select className={input} value={kind} onChange={(e) => setKind(e.target.value as "consulta" | "visita")}><option value="visita">Visita al sitio</option><option value="consulta">Consulta</option></select></Field>
        <Field label="Día y hora"><input required type="datetime-local" className={input} value={at} onChange={(e) => setAt(e.target.value)} data-testid="agenda-at" /></Field>
        <Field label="Lugar (opcional)"><input className={input} value={place} onChange={(e) => setPlace(e.target.value)} /></Field>
        <button type="submit" className={`${btn} w-full`} data-testid="agenda-save">Guardar cita</button>
        <p className="text-xs text-charcoal/60">Queda en este panel. No avisa al cliente ni se copia a otro calendario.</p>
      </form> : <p className={card}>Primero crea un cliente. <Link className="underline" href="/dashboard/clientes">Ir a Clientes</Link></p>)}
      {s.leads.some(l => !l.followUp && l.stage !== "ganado" && l.stage !== "perdido") && <section className={card}>
        <h2 className="font-serif text-xl">Sin próximo seguimiento</h2>
        <p className="mt-1 text-sm text-charcoal/70">Abre la ficha y asigna una fecha para retomar la conversación.</p>
        <ul className="mt-3 space-y-2">{s.leads.filter(l => !l.followUp && l.stage !== "ganado" && l.stage !== "perdido").map(l =>
          <li key={l.id}><Link className="underline" href={`/dashboard/clientes?c=${l.id}`}>{l.name}</Link>{l.demo && <span className="ml-2"><DemoBadge /></span>}</li>)}</ul>
      </section>}
      {!all.length && !adding && <p className={`${card} text-charcoal/70`}>Aún no hay nada en tu agenda.</p>}
      {groups.map((g) => g.items.length > 0 && <section key={g.title}><h2 className="mb-2 font-serif text-xl">{g.title}</h2><ul className="space-y-2">{g.items.map(row)}</ul></section>)}
      {past.length > 0 && <details><summary className={`${btnGhost} cursor-pointer`}>Citas anteriores ({past.length})</summary><ul className="mt-2 space-y-2">{past.map(row)}</ul></details>}
    </div>
  );
}
