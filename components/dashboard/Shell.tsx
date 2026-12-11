"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { actions, switchWorkspace, useDash, useMeta, useWorkspace } from "@/lib/dash/store";
import { btnGhost } from "./ui";

const NAV = [
  { href: "/dashboard", label: "Resumen" },
  { href: "/dashboard/bandeja", label: "Bandeja de entrada" },
  { href: "/dashboard/clientes", label: "Clientes y proyectos" },
  { href: "/dashboard/social", label: "Planificador social" },
  { href: "/dashboard/cuentas", label: "Cuentas conectadas" },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const ws = useWorkspace();
  const meta = useMeta();
  const loaded = useDash() !== null;
  return (
    <div className="min-h-screen bg-offwhite text-charcoal">
      <div className={`px-4 py-2 text-center text-xs ${ws === "demo" ? "bg-charcoal text-offwhite" : "bg-olive text-white"}`} role="note" data-testid="demo-banner" data-ws={ws}>
        {ws === "demo"
          ? <><strong className="font-semibold tracking-wide">DATOS DE DEMOSTRACIÓN</strong> · Registros ficticios guardados en el servidor local. No se envía ni se publica nada real.</>
          : <><strong className="font-semibold tracking-wide">DATOS REALES</strong> · Registros de clientes de Cecilia guardados en el servidor local. El envío y la publicación reales siguen desactivados.</>}
      </div>
      <div className="mx-auto flex max-w-[110rem] flex-col gap-6 px-4 py-6 md:flex-row">
        <aside className="md:w-56 md:shrink-0">
          <Link href="/" className="mb-1 block font-balgin text-2xl tracking-[0.18em]">AMBIENTAR</Link>
          <p className="mb-4 text-xs text-charcoal/60">Panel de Cecilia Tejada</p>
          {meta.protected ? (
            <div className="mb-4 space-y-2 text-xs" data-testid="account-box">
              <p className="truncate text-charcoal/70" data-testid="signed-in-as">{meta.email}</p>
              {meta.canDemo && <button type="button" className={`${btnGhost} w-full !min-h-8 text-xs`} onClick={() => void switchWorkspace(ws === "demo" ? "default" : "demo")} data-testid="ws-demo-toggle">{ws === "demo" ? "Volver a datos reales" : "Ver demostración"}</button>}
              <button type="button" className="w-full text-left underline" data-testid="logout" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/entrar"; }}>Cerrar sesión</button>
            </div>
          ) : (
          <div className="mb-4 flex rounded-full border border-charcoal/20 p-0.5 text-xs" role="group" aria-label="Conjunto de datos" data-testid="ws-switch">
            {(["demo", "real"] as const).map((w) => <button key={w} type="button" aria-pressed={ws === w} disabled={!loaded} onClick={() => void switchWorkspace(w)} data-testid={`ws-${w}`}
              className={`flex-1 rounded-full px-2 py-1.5 transition ${ws === w ? "bg-charcoal text-offwhite" : "text-charcoal/70 hover:bg-parchment"}`}>{w === "demo" ? "Demostración" : "Datos reales"}</button>)}
          </div>)}
          <nav aria-label="Principal" className="flex gap-2 overflow-x-auto md:flex-col md:overflow-visible">
            {NAV.map((n) => {
              const on = n.href === "/dashboard" ? path === n.href : path.startsWith(n.href);
              return <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm transition md:rounded-lg ${on ? "bg-charcoal text-offwhite" : "text-charcoal/80 hover:bg-parchment"}`}>{n.label}</Link>;
            })}
          </nav>
          {ws === "demo" && <button type="button" className={`${btnGhost} mt-6 hidden w-full md:inline-flex`} data-testid="reset-demo"
            onClick={() => { if (window.confirm("¿Restablecer los datos de demostración? Solo afecta al conjunto de demostración; los datos reales no se tocan.")) void actions.resetDemo(); }}>Restablecer demo</button>}
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
