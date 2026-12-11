"use client";
import Link from "next/link";
import { useDash, useWorkspace } from "@/lib/dash/store";
import { useAccounts } from "@/lib/dash/accounts-client";
import { Loading, Pill, card } from "./ui";

export function Overview() {
  const s = useDash();
  const { accounts } = useAccounts();
  const ws = useWorkspace();
  if (!s) return <Loading />;
  const unread = s.conversations.filter((c) => c.unread).length;
  const due = s.leads.filter((l) => l.followUp && l.stage !== "ganado" && l.stage !== "perdido").length;
  const pending = s.posts.filter((p) => p.status === "pendiente").length;
  const live = (accounts ?? []).filter((a) => a.mode !== "none").length;
  const tiles = [
    { href: "/dashboard/bandeja", n: unread, t: "Mensajes sin leer", d: "Consultas nuevas por responder" },
    { href: "/dashboard/clientes", n: due, t: "Seguimientos asignados", d: "Clientes con fecha de seguimiento" },
    { href: "/dashboard/social", n: pending, t: "Publicaciones por aprobar", d: "Esperan tu visto bueno" },
    { href: "/dashboard/cuentas", n: live, t: "Cuentas conectadas", d: "Reales o de demostración" },
  ];
  return (
    <div className="space-y-6">
      <header><h1 className="font-serif text-3xl">Hola, Cecilia</h1><p className="text-sm text-charcoal/70">Esto es lo que necesita tu atención hoy.</p></header>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => <li key={t.href}><Link href={t.href} className={`${card} block transition hover:border-olive`}><span className="font-serif text-4xl">{t.n}</span><span className="mt-1 block font-medium">{t.t}</span><span className="text-xs text-charcoal/60">{t.d}</span></Link></li>)}
      </ul>
      {ws === "demo" && <section className={card}>
        <h2 className="mb-2 font-serif text-xl">Recorrido de demostración</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li><Link className="underline" href="/dashboard/bandeja">Bandeja</Link>: abre la consulta de «Mariana Ortega (demo)» y mira la conversación unida al cliente.</li>
          <li>Registra tipo de proyecto, ubicación, terreno, área, presupuesto y fecha de inicio.</li>
          <li>Agenda una consulta o visita, asigna seguimiento y avanza a <Pill tone="sage">Propuesta en preparación</Pill>.</li>
          <li><Link className="underline" href="/dashboard/social">Planificador social</Link>: redacta una publicación sobre un proyecto del portafolio y márcala para aprobación.</li>
          <li><Link className="underline" href="/dashboard/cuentas">Cuentas conectadas</Link>: conecta (demo) Facebook o Instagram y elige dónde irá cada publicación.</li>
        </ol>
      </section>}
    </div>
  );
}
