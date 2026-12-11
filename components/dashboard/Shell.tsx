"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { actions } from "@/lib/dash/store";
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
  return (
    <div className="min-h-screen bg-offwhite text-charcoal">
      <div className="bg-charcoal px-4 py-2 text-center text-xs text-offwhite" role="note" data-testid="demo-banner">
        <strong className="font-semibold tracking-wide">MODO DEMOSTRACIÓN</strong> · Los datos se guardan solo en este navegador. No se envía ni se publica nada real.
      </div>
      <div className="mx-auto flex max-w-[110rem] flex-col gap-6 px-4 py-6 md:flex-row">
        <aside className="md:w-56 md:shrink-0">
          <Link href="/" className="mb-1 block font-balgin text-2xl tracking-[0.18em]">AMBIENTAR</Link>
          <p className="mb-4 text-xs text-charcoal/60">Panel de Cecilia Tejada</p>
          <nav aria-label="Principal" className="flex gap-2 overflow-x-auto md:flex-col md:overflow-visible">
            {NAV.map((n) => {
              const on = n.href === "/dashboard" ? path === n.href : path.startsWith(n.href);
              return <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm transition md:rounded-lg ${on ? "bg-charcoal text-offwhite" : "text-charcoal/80 hover:bg-parchment"}`}>{n.label}</Link>;
            })}
          </nav>
          <button type="button" className={`${btnGhost} mt-6 hidden w-full md:inline-flex`} data-testid="reset-demo"
            onClick={() => { if (window.confirm("¿Restablecer los datos de demostración? Se perderán los cambios hechos en este navegador.")) actions.resetDemo(); }}>Restablecer demo</button>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
