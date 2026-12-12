"use client";
import { useState } from "react";
import { currentScope, serviceScopes } from "@/lib/dash/scope";
import { actions } from "@/lib/dash/store";
import { CHANNEL_LABEL, LAND_STATUS, PROJECT_TYPES, STAGES, type Lead, type LandStatus, type StageId } from "@/lib/dash/types";
import { DemoBadge, Field, Pill, btn, btnGhost, card, fmtDate, input } from "./ui";

/** The lead file: project details, consultation/visit, follow-up and stage. Used in the inbox and in the client list. */
export function LeadPanel({ lead }: { lead: Lead }) {
  const [brief, setBrief] = useState(lead.brief);
  const [scopeStatus, setScopeStatus] = useState("");
  const [saved, setSaved] = useState(false);
  const [kind, setKind] = useState<"consulta" | "visita">("consulta");
  const [at, setAt] = useState("");
  const [place, setPlace] = useState(lead.brief.location || "");
  const [follow, setFollow] = useState(lead.followUp);
  const set = <K extends keyof typeof brief>(k: K, v: (typeof brief)[K]) => { setSaved(false); setBrief((b) => ({ ...b, [k]: v })); };

  return (
    <div className="space-y-5" data-testid="lead-panel">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-serif text-2xl">{lead.name}</h2>
          {lead.demo && <DemoBadge />}
        </div>
        <p className="mt-1 text-sm text-charcoal/70">{CHANNEL_LABEL[lead.channel]} · {lead.contact}</p>
      </div>

      <section className={card} aria-labelledby="stage-h">
        <h3 id="stage-h" className="mb-3 text-sm font-semibold uppercase tracking-wider text-olive">Etapa</h3>
        <div className="flex flex-wrap items-center gap-3">
          <select aria-label="Etapa del cliente" className={`${input} max-w-xs`} value={lead.stage} onChange={(e) => actions.setStage(lead.id, e.target.value as StageId)} data-testid="stage-select">
            {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <button type="button" className={btn} disabled={lead.stage === "propuesta_prep"} onClick={() => actions.setStage(lead.id, "propuesta_prep")} data-testid="advance-proposal">
            Avanzar a «Propuesta en preparación»
          </button>
        </div>
      </section>

      <section className={card} aria-labelledby="brief-h">
        <h3 id="brief-h" className="mb-3 text-sm font-semibold uppercase tracking-wider text-olive">Datos del proyecto</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tipo de proyecto"><select className={input} value={brief.type} onChange={(e) => set("type", e.target.value)} data-testid="brief-type"><option value="">Seleccionar…</option>{PROJECT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Alcance del servicio">
            <select className={input} value={currentScope(lead)} disabled={scopeStatus === "Guardando…"} onChange={async event => {
              setScopeStatus("Guardando…");
              const id = await actions.setServiceScope(lead.id, event.target.value);
              setScopeStatus(id ? "Alcance guardado." : "No se pudo guardar el alcance. Intenta de nuevo.");
            }}>
              <option value="">Por definir</option>
              {serviceScopes.map(scope => <option key={scope}>{scope}</option>)}
            </select>
            <span role="status" className="text-xs">{scopeStatus}</span>
          </Field>
          <Field label="Ubicación del terreno o sitio"><input className={input} value={brief.location} onChange={(e) => set("location", e.target.value)} placeholder="Ej.: Boquete, Chiriquí" data-testid="brief-location" /></Field>
          <Field label="¿Tiene terreno o planos?"><select className={input} value={brief.land} onChange={(e) => set("land", e.target.value as LandStatus)} data-testid="brief-land">{LAND_STATUS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></Field>
          <Field label="Área aproximada (m²)"><input className={input} value={brief.areaM2} onChange={(e) => set("areaM2", e.target.value)} placeholder="Ej.: 180" inputMode="decimal" data-testid="brief-area" /></Field>
          <Field label="Presupuesto aproximado"><input className={input} value={brief.budget} onChange={(e) => set("budget", e.target.value)} placeholder="Ej.: USD 250,000" data-testid="brief-budget" /></Field>
          <Field label="Fecha deseada de inicio"><input type="date" className={input} value={brief.startDate} onChange={(e) => set("startDate", e.target.value)} data-testid="brief-start" /></Field>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <button type="button" className={btn} data-testid="brief-save" onClick={async () => { await actions.saveBrief(lead.id, brief); setSaved(true); }}>Guardar datos del proyecto</button>
          {saved && <span role="status" className="text-sm text-olive" data-testid="brief-saved">Guardado en el servidor.</span>}
        </div>
      </section>

      <section className={card} aria-labelledby="appt-h">
        <h3 id="appt-h" className="mb-3 text-sm font-semibold uppercase tracking-wider text-olive">Consulta o visita al sitio</h3>
        {lead.appointments.length > 0 && (
          <ul className="mb-4 space-y-2" data-testid="appointment-list">
            {lead.appointments.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 rounded-lg bg-parchment px-3 py-2 text-sm">
                <span><Pill tone="sage">{a.kind === "visita" ? "Visita al sitio" : "Consulta"}</Pill> <span className="ml-2">{fmtDate(a.at)}</span>{a.place && <span className="text-charcoal/60"> · {a.place}</span>}</span>
                <button type="button" className="text-xs text-charcoal/60 underline" onClick={() => actions.removeAppointment(lead.id, a.id)}>Quitar</button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Tipo"><select className={input} value={kind} onChange={(e) => setKind(e.target.value as "consulta" | "visita")} data-testid="appt-kind"><option value="consulta">Consulta</option><option value="visita">Visita al sitio</option></select></Field>
          <Field label="Fecha y hora"><input type="datetime-local" className={input} value={at} onChange={(e) => setAt(e.target.value)} data-testid="appt-at" /></Field>
          <Field label="Lugar o enlace"><input className={input} value={place} onChange={(e) => setPlace(e.target.value)} data-testid="appt-place" /></Field>
        </div>
        <button type="button" className={`${btn} mt-4`} disabled={!at} data-testid="appt-add" onClick={async () => { await actions.addAppointment(lead.id, { kind, at, place, note: "" }); setAt(""); }}>Agendar</button>
        <p className="mt-2 text-xs text-charcoal/50">La cita queda registrada en este panel. No se crea ningún evento en un calendario externo ni se avisa al cliente.</p>
      </section>

      <section className={card} aria-labelledby="fu-h">
        <h3 id="fu-h" className="mb-3 text-sm font-semibold uppercase tracking-wider text-olive">Seguimiento</h3>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Fecha de seguimiento"><input type="date" className={input} value={follow} onChange={(e) => setFollow(e.target.value)} data-testid="followup-date" /></Field>
          <button type="button" className={btnGhost} onClick={() => actions.setFollowUp(lead.id, follow)} data-testid="followup-save">Asignar seguimiento</button>
        </div>
        {lead.followUp && <p className="mt-2 text-sm" data-testid="followup-current">Seguimiento asignado: <strong>{lead.followUp}</strong></p>}
        <Field label="Notas internas"><textarea className={`${input} mt-3 min-h-20`} defaultValue={lead.notes} onBlur={(e) => e.target.value !== lead.notes && actions.patchLead(lead.id, { notes: e.target.value })} /></Field>
      </section>

      <section aria-labelledby="act-h">
        <h3 id="act-h" className="mb-2 text-sm font-semibold uppercase tracking-wider text-olive">Actividad</h3>
        <ol className="space-y-1 text-sm text-charcoal/80" data-testid="activity">{lead.activity.slice(0, 8).map((a, i) => <li key={i}><span className="text-charcoal/50">{fmtDate(a.at)}</span> · {a.text}</li>)}</ol>
      </section>
    </div>
  );
}
