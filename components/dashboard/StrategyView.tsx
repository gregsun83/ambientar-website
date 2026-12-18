"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { STRATEGY, trialSlots } from "@/lib/dash/architecture-guide";
import { btnGhost, card } from "./ui";

export function StrategyView() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); }, []);
  const fmt = (iso: string) => new Date(iso).toLocaleString("es-PA", { timeZone: "America/Panama", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return <section className="space-y-3">
    <h2 className="font-serif text-2xl">Ideas para Ambientar</h2>
    <p className="text-sm text-charcoal/70">Plan de prueba para arquitectura en Panamá. Son horarios iniciales para experimentar, no resultados medidos de tu audiencia. Compara alcance, consultas y respuestas antes de ajustar.</p>
    <div className="grid gap-3 lg:grid-cols-2">{STRATEGY.map(s => <article key={s.platform} className={card}>
      <h3 className="font-serif text-xl">{s.platform}</h3>
      <p className="mt-1 text-sm font-medium">{s.format}</p>
      <p className="mt-2 text-sm">{s.idea}</p>
      <p className="mt-2 text-sm">Frecuencia inicial {s.days.length} por semana.</p>
      <p className="mt-1 text-xs text-charcoal/70">Próximos horarios de prueba, hora de Panamá{now ? ": " + trialSlots(s.days, s.time, now).map(fmt).join(" y ") : ""}.</p>
    </article>)}</div>
    <p className="text-sm text-charcoal/70">Empieza en español. Prepara una versión en inglés cuando el proyecto se dirija a clientes que lo necesiten. No se publica nada desde estas sugerencias.</p>
    <Link href="/dashboard/estudio?tipo=campaign" className={btnGhost}>Preparar una campaña</Link>
  </section>;
}
