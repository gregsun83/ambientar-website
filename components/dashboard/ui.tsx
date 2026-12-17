"use client";
import type { ReactNode } from "react";

export const btn = "inline-flex min-h-11 items-center justify-center rounded-full bg-charcoal px-5 text-sm font-medium text-offwhite transition hover:bg-olive disabled:cursor-not-allowed disabled:opacity-40";
export const btnGhost = "inline-flex min-h-11 items-center justify-center rounded-full border border-charcoal/25 px-5 text-sm font-medium text-charcoal transition hover:border-olive hover:text-olive disabled:cursor-not-allowed disabled:opacity-40";
export const input = "w-full rounded-lg border border-warmGray/60 bg-white px-3 py-2 text-base text-charcoal md:text-sm placeholder:text-charcoal/40 focus:border-olive focus:outline-none";
export const card = "rounded-2xl border border-warmGray/40 bg-white p-5 shadow-sm";

export function DemoBadge({ children = "DEMO" }: { children?: ReactNode }) {
  return <span className="inline-flex items-center rounded-full border border-dashed border-olive/70 bg-sage/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-olive" data-testid="demo-badge">{children}</span>;
}
export function Pill({ children, tone = "gray" }: { children: ReactNode; tone?: "gray" | "sage" | "amber" | "red" | "dark" }) {
  const t = { gray: "bg-lightGray/60 text-charcoal", sage: "bg-sage/25 text-olive", amber: "bg-amber-100 text-amber-800", red: "bg-red-100 text-red-800", dark: "bg-charcoal text-offwhite" }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${t}`}>{children}</span>;
}
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block text-sm"><span className="mb-1 block font-medium text-charcoal/80">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-charcoal/50">{hint}</span>}</label>;
}
export function Loading() { return <p className="p-8 text-sm text-charcoal/60">Cargando…</p>; }
export const fmtDate = (iso: string) => { try { return new Date(iso).toLocaleString("es-PA", { dateStyle: "medium", timeStyle: "short" }); } catch { return iso; } };
