"use client";
import Link from "next/link";
import { useState } from "react";
import { useDash } from "@/lib/dash/store";
import { panamaToday, postView, type Bucket } from "@/lib/dash/publishing";
import { Loading, btnGhost, card } from "./ui";

const DOT: Record<Bucket, string> = { borrador: "bg-warmGray", programada: "bg-sage", publicada: "bg-charcoal", problema: "bg-red-600" };
const NAME: Record<Bucket, string> = { borrador: "Borrador", programada: "Programada", publicada: "Publicada", problema: "Con problema" };
const day = (iso: string) => panamaToday(Date.parse(iso));

/** Month view of everything with a date, plus the numbers that really exist (counted from records, never estimated). */
export function CalendarView() {
  const s = useDash();
  const today = panamaToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [picked, setPicked] = useState(today);
  if (!s) return <Loading />;
  const items = s.posts.map((p) => {
    const v = postView(p);
    return { p, v, day: v.when ? day(v.when) : p.scheduledFor || (v.bucket === "publicada" || v.bucket === "problema" ? day(p.updatedAt) : "") };
  }).filter((x) => x.day);
  const undated = s.posts.length - items.length;
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)), total = new Date(Date.UTC(y, m, 0)).getUTCDate(), lead = (first.getUTCDay() + 6) % 7;
  const move = (d: number) => setMonth(new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7));
  const list = items.filter((x) => x.day === picked);
  const fromWeb = s.leads.filter((l) => l.channel === "web" || l.channel === "instagram");
  const facts = [
    ["Publicadas confirmadas", items.filter((x) => x.day.startsWith(month) && x.v.label.startsWith("Publicada (confirmada)")).length],
    ["Contactos por web o Instagram", fromWeb.filter((l) => day(l.createdAt).startsWith(month)).length],
    ["Con consulta agendada", fromWeb.filter((l) => l.appointments.length).length],
    ["Ganados", fromWeb.filter((l) => l.stage === "ganado").length],
  ] as const;
  return (
    <div className="space-y-5">
      <header><h1 className="font-serif text-3xl">Calendario</h1></header>
      <section className={`${card} !p-3`} data-testid="calendar">
        <div className="mb-2 flex items-center justify-between">
          <button type="button" className={btnGhost} onClick={() => move(-1)} aria-label="Mes anterior">‹</button>
          <h2 className="font-serif text-xl first-letter:uppercase">{first.toLocaleDateString("es-PA", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
          <button type="button" className={btnGhost} onClick={() => move(1)} aria-label="Mes siguiente">›</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => <span key={i} className="py-1 text-charcoal/50">{d}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`e${i}`} />)}
          {Array.from({ length: total }, (_, i) => {
            const d = `${month}-${String(i + 1).padStart(2, "0")}`, here = items.filter((x) => x.day === d);
            return <button key={d} type="button" onClick={() => setPicked(d)} aria-pressed={picked === d} aria-label={`${i + 1}: ${here.length} publicaciones`}
              className={`flex min-h-12 flex-col items-center rounded-lg border py-1 ${picked === d ? "border-charcoal" : d === today ? "border-olive" : "border-transparent"}`}>
              <span>{i + 1}</span><span className="mt-1 flex gap-0.5">{here.slice(0, 4).map((x) => <span key={x.p.id} className={`h-2 w-2 rounded-full ${DOT[x.v.bucket]}`} />)}</span></button>;
          })}
        </div>
        <ul className="mt-2 flex flex-wrap gap-3 text-xs text-charcoal/70">{(Object.keys(DOT) as Bucket[]).map((b) => <li key={b} className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${DOT[b]}`} />{NAME[b]}</li>)}</ul>
      </section>
      <section className="space-y-2">
        {!list.length && <p className={`${card} text-charcoal/70`}>Nada para este día. <Link className="underline" href="/dashboard/social?nuevo=1&programar=1">Programar una publicación</Link></p>}
        {list.map(({ p, v }) => <Link key={p.id} href={v.bucket === "borrador" ? `/dashboard/social?editar=${p.id}` : `/dashboard/social?tab=${v.bucket}`} className={`${card} flex items-center gap-3 !p-3 text-sm`}>
          <span className={`h-3 w-3 shrink-0 rounded-full ${DOT[v.bucket]}`} /><span className="min-w-0"><strong>{v.label}</strong><span className="block truncate">{p.title || p.caption}</span></span></Link>)}
        {undated > 0 && <p className="text-sm text-charcoal/60">{undated} sin fecha todavía, en <Link className="underline" href="/dashboard/social?tab=borrador">Borradores</Link>.</p>}
      </section>
      <section className={card}>
        <h2 className="mb-2 font-serif text-xl">Resultados</h2>
        <ul className="grid grid-cols-2 gap-2 text-center">{facts.map(([label, n]) => <li key={label} className="rounded-xl bg-parchment p-3"><span className="block font-serif text-3xl">{n}</span><span className="text-xs">{label}</span></li>)}</ul>
        <p className="mt-2 text-xs text-charcoal/60">Alcance, vistas y guardados solo aparecen cuando Buffer los entrega, al tocar «Comprobar estado» en cada publicación.</p>
      </section>
    </div>
  );
}
