"use client";
import Link from "next/link";
import { useDash, useWorkspace } from "@/lib/dash/store";
import { useBuffer } from "@/lib/dash/buffer-client";
import { fmtPanama, panamaToday, postView } from "@/lib/dash/publishing";
import { agendaItems } from "./AgendaView";
import { Disconnected } from "./PublishWizard";
import { openTour } from "./Tour";
import { Loading, btnGhost, card } from "./ui";

const ACTIONS = [
  { href: "/dashboard/estudio", icon: "✦", title: "Crear contenido", text: "Videos, carruseles y textos", id: "contenido" },
  { href: "/dashboard/estudio?tipo=campaign", icon: "❖", title: "Crear campaña", text: "Varias semanas de ideas", id: "campana" },
  { href: "/dashboard/social?nuevo=1&programar=1", icon: "◷", title: "Programar publicación", text: "Déjala para después", id: "programar" },
  { href: "/dashboard/calendario", icon: "▤", title: "Ver calendario", text: "Lo programado y publicado", id: "calendario" },
  { href: "/dashboard/clientes", icon: "☺", title: "Gestionar clientes", text: "Consultas y proyectos", id: "clientes" },
  { href: "/dashboard/agenda", icon: "▦", title: "Ver mi agenda", text: "Visitas y pendientes", id: "agenda" },
];

export function Overview() {
  const s = useDash();
  const ws = useWorkspace();
  const buffer = useBuffer();
  if (!s) return <Loading />;
  const today = panamaToday();
  const next = agendaItems(s).filter((i) => i.day >= today).slice(0, 3);
  const late = agendaItems(s).filter((i) => i.kind === "seguimiento" && i.day < today);
  const views = s.posts.map((p) => postView(p));
  const n = (b: string) => views.filter((v) => v.bucket === b).length;
  const unread = s.conversations.filter((c) => c.unread).length;
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-serif text-3xl">Hola, Cecilia</h1>
        <p className="text-charcoal/70">¿Qué quieres hacer hoy?</p>
      </header>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3" data-tour="actions" data-testid="home-actions">
        {ACTIONS.map((a, i) => <li key={a.id}><Link href={a.href} data-testid={`home-${a.id}`}
          className={`flex h-full min-h-32 flex-col justify-between rounded-2xl p-4 transition ${i === 0 ? "bg-charcoal text-offwhite hover:bg-olive" : "border border-warmGray/50 bg-white hover:border-olive"}`}>
          <span aria-hidden className="text-2xl">{a.icon}</span>
          <span><span className="block font-serif text-xl leading-tight">{a.title}</span><span className={`mt-1 block text-sm ${i === 0 ? "text-offwhite/70" : "text-charcoal/60"}`}>{a.text}</span></span>
        </Link></li>)}
      </ul>
      <Link href="/dashboard/social?nuevo=1" className={`${btnGhost} w-full !min-h-12 sm:mr-2 sm:w-auto`} data-testid="home-crear">Publicar una foto ahora</Link>
      <button type="button" className={`${btnGhost} w-full !min-h-12 sm:w-auto`} onClick={openTour} data-testid="home-tour">¿Cómo empiezo? Ver el recorrido guiado</button>

      {ws === "real" && ["none", "manual", "error"].includes(buffer.state) && <Disconnected state={buffer.state} />}
      {n("problema") > 0 && <Link href="/dashboard/social?tab=problema" className="block rounded-xl bg-red-100 p-4 font-medium text-red-800" data-testid="home-problems">{n("problema") === 1 ? "1 publicación necesita que la revises" : `${n("problema")} publicaciones necesitan que las revises`} →</Link>}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card} data-testid="home-next">
          <h2 className="mb-2 font-serif text-xl">Lo que viene</h2>
          {!next.length && !late.length && <p className="text-sm text-charcoal/70">No tienes citas ni pendientes. <Link className="underline" href="/dashboard/agenda">Agendar una cita</Link></p>}
          <ul className="divide-y divide-warmGray/30">
            {[...late.slice(0, 2), ...next].map((i) => <li key={i.key}><Link href={`/dashboard/clientes?c=${i.leadId}`} className="block py-2 text-sm">
              <span className={`font-semibold ${i.day < today ? "text-red-700" : ""}`}>{i.day === today ? "Hoy" : i.day < today ? "Atrasado" : i.dayLabel}{i.time && ` · ${i.time}`}</span>
              <span className="block">{i.title}: {i.name}</span></Link></li>)}
          </ul>
        </section>
        <section className={card} data-testid="home-posts">
          <h2 className="mb-2 font-serif text-xl">Tus publicaciones</h2>
          <ul className="grid grid-cols-3 gap-2 text-center">
            {([["borrador", "Borradores"], ["programada", "Programadas"], ["publicada", "Publicadas"]] as const).map(([id, label]) => <li key={id}><Link href={`/dashboard/social?tab=${id}`} className="block rounded-xl bg-parchment py-3">
              <span className="block font-serif text-3xl">{n(id)}</span><span className="text-xs">{label}</span></Link></li>)}
          </ul>
          {s.posts.filter((p) => postView(p).bucket === "programada" && postView(p).when).slice(0, 1).map((p) => <p key={p.id} className="mt-3 text-sm">Próxima: <strong>{fmtPanama(postView(p).when!)}</strong></p>)}
          {unread > 0 && <p className="mt-3 text-sm"><Link className="underline" href="/dashboard/bandeja">{unread === 1 ? "1 mensaje sin leer" : `${unread} mensajes sin leer`}</Link></p>}
        </section>
      </div>
    </div>
  );
}
