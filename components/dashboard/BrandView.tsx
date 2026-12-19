"use client";
import brand from "@/lib/brand/ambientar.json";
import { card } from "./ui";

export function BrandView() {
  return <details className={card}>
    <summary className="cursor-pointer font-medium">Identidad visual de Ambientar</summary>
    <div className="mt-4 space-y-3">
      <p className="text-sm text-charcoal/70">Paleta del kit de marca 2026. El rosa es una aproximación visual pendiente de confirmar.</p>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {brand.palette.map(c => <li key={c.hex}>
          <span className="block h-12 rounded-lg border border-black/10" style={{ backgroundColor: c.hex }} />
          <span className="mt-1 block text-xs font-medium">{c.name}</span>
          <span className="block text-xs text-charcoal/70">{c.hex}</span>
        </li>)}
      </ul>
      <p className="text-sm">Títulos: {brand.typography.heading}. Subtítulos: {brand.typography.subtitle}. Acentos: {brand.typography.accent}. Texto: {brand.typography.body}. {brand.typography.note}</p>
      <p className="text-sm text-charcoal/70">Esta paleta se usa en las piezas que prepara el equipo local. Las fotografías conservan sus colores originales.</p>
    </div>
  </details>;
}
