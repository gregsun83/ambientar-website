"use client";
import Link from "next/link";
import { useState } from "react";
import { useDash } from "@/lib/dash/store";
import { CHANNEL_LABEL, STAGES } from "@/lib/dash/types";
import { LeadPanel } from "./LeadPanel";
import { DemoBadge, Loading, Pill, card } from "./ui";

export function LeadsView() {
  const s = useDash();
  const [sel, setSel] = useState("");
  if (!s) return <Loading />;
  const lead = s.leads.find((l) => l.id === (sel || s.leads[0]?.id));
  return (
    <div className="space-y-5">
      <header><h1 className="font-serif text-3xl">Clientes y proyectos</h1><p className="text-sm text-charcoal/70">Seguimiento de cada consulta, de la primera pregunta a la propuesta.</p></header>
      <div className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <aside className={`${card} p-3`} aria-label="Clientes">
          {STAGES.map((st) => {
            const items = s.leads.filter((l) => l.stage === st.id);
            if (!items.length) return null;
            return (
              <div key={st.id} className="mb-3" data-testid={`stage-${st.id}`}>
                <h2 className="mb-1 px-2 text-xs font-semibold uppercase tracking-wider text-olive">{st.label} · {items.length}</h2>
                <ul>{items.map((l) => (
                  <li key={l.id}><button type="button" onClick={() => setSel(l.id)} className={`w-full rounded-lg px-3 py-2 text-left text-sm ${l.id === lead?.id ? "bg-parchment" : "hover:bg-parchment/60"}`} data-testid="lead-row">
                    <span className="flex flex-wrap items-center gap-2">{l.name}{l.demo && <DemoBadge />}</span>
                    <span className="block text-xs text-charcoal/60">{CHANNEL_LABEL[l.channel]}{l.followUp && ` · seguimiento ${l.followUp}`}</span>
                  </button></li>
                ))}</ul>
              </div>
            );
          })}
        </aside>
        <div>{lead ? <><div className="mb-3 flex items-center gap-3 text-sm"><Pill tone="gray">Ficha del cliente</Pill><Link href="/dashboard/bandeja" className="underline">Abrir en la bandeja</Link></div><LeadPanel key={lead.id} lead={lead} /></> : <p className="text-sm">Aún no hay clientes.</p>}</div>
      </div>
    </div>
  );
}
