"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { actions, switchWorkspace, useDash, useMeta, useWorkspace } from "@/lib/dash/store";
import { Tour, openTour } from "./Tour";
import { btn, btnGhost } from "./ui";

const NAV = [
  { href: "/dashboard", label: "Inicio", short: "Inicio", icon: "⌂" },
  { href: "/dashboard/estudio", label: "Crear contenido", short: "Crear", icon: "✦" },
  { href: "/dashboard/social", label: "Publicaciones", short: "Publicar", icon: "✚" },
  { href: "/dashboard/clientes", label: "Clientes", short: "Clientes", icon: "☺" },
  { href: "/dashboard/agenda", label: "Mi agenda", short: "Agenda", icon: "▦" },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const ws = useWorkspace();
  const [more, setMore] = useState(false);
  useEffect(() => { setMore(false); }, [path]);
  const on = (href: string) => (href === "/dashboard" ? path === href : path.startsWith(href));
  return (
    <div className="min-h-screen bg-offwhite pb-20 text-charcoal md:pb-0">
      {ws === "demo" && <div className="bg-charcoal px-4 py-2 text-center text-xs text-offwhite" role="note" data-testid="demo-banner" data-ws={ws}>
        <strong className="font-semibold tracking-wide">DEMOSTRACIÓN</strong> · Datos inventados. No se envía ni se publica nada real.
      </div>}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-warmGray/40 bg-offwhite/95 px-4 py-2 backdrop-blur">
        <Link href="/dashboard" className="font-balgin text-xl tracking-[0.18em]">AMBIENTAR</Link>
        <div className="flex items-center gap-2"><Link href="/dashboard/guia" className={`${btnGhost} !px-3`}>Guía</Link><button type="button" className={`${btn} !px-4`} onClick={openTour} data-testid="tour-open">¿Cómo empiezo?</button></div>
      </header>
      <div className="mx-auto flex max-w-[90rem] gap-6 px-4 py-5">
        <aside className="hidden w-52 shrink-0 md:block">
          <nav aria-label="Principal" className="flex flex-col gap-1">
            {[...NAV, { href: "/dashboard/calendario", label: "Calendario" }, { href: "/dashboard/bandeja", label: "Mensajes" }].map((n) => <Link key={n.href} href={n.href} aria-current={on(n.href) ? "page" : undefined}
              className={`rounded-lg px-4 py-3 text-sm ${on(n.href) ? "bg-charcoal text-offwhite" : "hover:bg-parchment"}`}>{n.label}</Link>)}
          </nav>
          <button type="button" className="mt-4 min-h-10 px-4 text-sm text-charcoal/60 underline" aria-expanded={more} onClick={() => setMore((v) => !v)} data-testid="more-open">Más opciones</button>
          {more && <More />}
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
      {more && <div className="fixed inset-x-0 bottom-16 z-30 border-t border-warmGray/50 bg-white p-3 shadow-2xl md:hidden" data-testid="more-sheet">
        <Link href="/dashboard/calendario" className="block rounded-lg px-4 py-3 text-sm">Calendario</Link>
        <Link href="/dashboard/bandeja" className="block rounded-lg px-4 py-3 text-sm">Mensajes</Link>
        <More />
      </div>}
      <nav aria-label="Principal (móvil)" className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-6 border-t border-warmGray/50 bg-white md:hidden">
        {NAV.map((n) => <Link key={n.href} href={n.href} aria-current={on(n.href) ? "page" : undefined} className={`flex flex-col items-center justify-center text-[11px] ${on(n.href) && !more ? "font-bold text-olive" : "text-charcoal/70"}`}>
          <span aria-hidden className="text-lg leading-none">{n.icon}</span>{n.short}</Link>)}
        <button type="button" className={`flex flex-col items-center justify-center text-[11px] ${more ? "font-bold text-olive" : "text-charcoal/70"}`} aria-expanded={more} onClick={() => setMore((v) => !v)} data-testid="more-tab"><span aria-hidden className="text-lg leading-none">≡</span>Más</button>
      </nav>
      <Tour />
    </div>
  );
}

/** Settings and technical things, out of the way. */
function More() {
  const ws = useWorkspace();
  const meta = useMeta();
  const loaded = useDash() !== null;
  return (
    <div className="space-y-2 px-2 py-2 text-sm">
      <Link href="/dashboard/cuentas" className="block rounded-lg px-2 py-3 hover:bg-parchment" data-testid="nav-accounts">Instagram y otras cuentas</Link>
      {meta.protected ? <div className="space-y-2" data-testid="account-box">
        {meta.canDemo && <button type="button" className={`${btnGhost} w-full`} onClick={() => void switchWorkspace(ws === "demo" ? "default" : "demo")} data-testid="ws-demo-toggle">{ws === "demo" ? "Volver a mis datos" : "Ver demostración"}</button>}
        <p className="truncate px-2 text-xs text-charcoal/60" data-testid="signed-in-as">{meta.email}</p>
        <button type="button" className="min-h-10 px-2 underline" data-testid="logout" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/entrar"; }}>Cerrar sesión</button>
      </div> : <div className="flex rounded-full border border-charcoal/20 p-0.5 text-xs" role="group" aria-label="Conjunto de datos" data-testid="ws-switch">
        {(["demo", "real"] as const).map((w) => <button key={w} type="button" aria-pressed={ws === w} disabled={!loaded} onClick={() => void switchWorkspace(w)} data-testid={`ws-${w}`}
          className={`min-h-9 flex-1 rounded-full px-2 ${ws === w ? "bg-charcoal text-offwhite" : "hover:bg-parchment"}`}>{w === "demo" ? "Demostración" : "Datos reales"}</button>)}
      </div>}
      {ws === "demo" && <button type="button" className={`${btnGhost} w-full`} data-testid="reset-demo"
        onClick={() => { if (window.confirm("¿Restablecer los datos de demostración? Los datos reales no se tocan.")) void actions.resetDemo(); }}>Restablecer demostración</button>}
    </div>
  );
}
