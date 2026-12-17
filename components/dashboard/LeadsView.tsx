"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { actions, useDash, useWorkspace } from "@/lib/dash/store";
import { CHANNEL_LABEL, STAGES, type Channel } from "@/lib/dash/types";
import { LeadPanel } from "./LeadPanel";
import { DemoBadge, Field, Loading, btn, btnGhost, card, input } from "./ui";

export function LeadsView() {
  const s = useDash();
  const asked = useSearchParams().get("c") ?? "";
  const [sel, setSel] = useState(asked);
  const [open, setOpen] = useState(!!asked);   // phones show the list OR one file
  const ws = useWorkspace();
  const [adding, setAdding] = useState(false);
  const [nm, setNm] = useState(""), [ct, setCt] = useState(""), [ch, setCh] = useState<Channel>("whatsapp");
  if (!s) return <Loading />;
  const lead = s.leads.find((l) => l.id === (sel || s.leads[0]?.id));
  return (
    <div className="space-y-5">
      <header><h1 className="font-serif text-3xl">Clientes</h1><p className="text-sm text-charcoal/70">Toca un nombre para ver su ficha.</p></header>
      <div className={open ? "hidden lg:block" : ""}><button type="button" className={`${btn} !min-h-12`} onClick={() => setAdding((v) => !v)} data-testid="lead-new" data-tour="new-client">Nuevo cliente</button></div>
      {adding && <form className={`${card} grid gap-3 sm:grid-cols-4`} onSubmit={async (e) => { e.preventDefault(); const id = await actions.addLead(nm, ct, ch); setNm(""); setCt(""); setAdding(false); if (id) { setSel(id); setOpen(true); } }} data-testid="lead-form">
        <Field label="Nombre"><input className={input} value={nm} onChange={(e) => setNm(e.target.value)} required data-testid="lead-name" /></Field>
        <Field label="Contacto (teléfono o correo)"><input className={input} value={ct} onChange={(e) => setCt(e.target.value)} data-testid="lead-contact" /></Field>
        <Field label="¿Por dónde escribió?"><select className={input} value={ch} onChange={(e) => setCh(e.target.value as Channel)}>{(Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}</select></Field>
        <div className="flex items-end"><button type="submit" className={btn} data-testid="lead-create">Crear</button></div></form>}
      {s.leads.length === 0 && <p className={`${card} text-sm`} data-testid="leads-empty">{ws === "real" ? "Aún no hay clientes reales. Crea el primero con «Nuevo cliente» o conecta una cuenta para recibir consultas." : "No hay clientes de demostración."}</p>}
      <div className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <aside className={`${card} p-3 ${open ? "hidden lg:block" : ""} ${s.leads.length ? "" : "!hidden"}`} aria-label="Clientes">
          {STAGES.map((st) => {
            const items = s.leads.filter((l) => l.stage === st.id);
            if (!items.length) return null;
            return (
              <div key={st.id} className="mb-3" data-testid={`stage-${st.id}`}>
                <h2 className="mb-1 px-2 text-xs font-semibold uppercase tracking-wider text-olive">{st.label} · {items.length}</h2>
                <ul>{items.map((l) => (
                  <li key={l.id}><button type="button" onClick={() => { setSel(l.id); setOpen(true); window.scrollTo(0, 0); }} className={`w-full rounded-lg px-3 py-2 text-left text-sm ${l.id === lead?.id ? "bg-parchment" : "hover:bg-parchment/60"}`} data-testid="lead-row">
                    <span className="flex flex-wrap items-center gap-2">{l.name}{l.demo && <DemoBadge />}</span>
                    <span className="block text-xs text-charcoal/60">{CHANNEL_LABEL[l.channel]}{l.followUp && ` · seguimiento ${l.followUp}`}</span>
                  </button></li>
                ))}</ul>
              </div>
            );
          })}
        </aside>
        <div className={open ? "" : "hidden lg:block"}>{lead ? <><div className="mb-3 flex items-center gap-3 text-sm"><button type="button" className={`${btnGhost} lg:hidden`} onClick={() => setOpen(false)} data-testid="lead-back">← Volver a la lista</button><Link href="/dashboard/bandeja" className="underline">Ver mensajes</Link></div><LeadPanel key={lead.id} lead={lead} /></> : <p className="text-sm">Aún no hay clientes.</p>}</div>
      </div>
    </div>
  );
}
