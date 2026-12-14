"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useLanguage } from "@/context/LanguageContext";
import { content } from "@/lib/i18n";

// Architectural line icons — consistent 1.5px stroke, minimal
const SERVICE_ICONS = [
  // Drafting compass — Diseño Arquitectónico
  <svg
    key="diseno"
    className="w-5 h-5"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3a9 9 0 100 18A9 9 0 0012 3z" />
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
    <circle cx="12" cy="12" r="2" />
  </svg>,
  // House with roof — Remodelaciones
  <svg
    key="remodelaciones"
    className="w-5 h-5"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 12l9-9 9 9" />
    <path d="M5 10v9a1 1 0 001 1h4v-5h4v5h4a1 1 0 001-1v-9" />
  </svg>,
  // Eye — Supervisión
  <svg
    key="supervision"
    className="w-5 h-5"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z" />
    <circle cx="12" cy="12" r="3" />
  </svg>,
  // Grid — Modular
  <svg
    key="modular"
    className="w-5 h-5"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>,
  // Waveform / analysis — Análisis
  <svg
    key="analisis"
    className="w-5 h-5"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </svg>,
];

export function Services() {
  const { lang }  = useLanguage();
  const t         = content.services[lang];
  const reduced   = useReducedMotion();
  const [open, setOpen] = useState<number | null>(null);

  const fadeIn = (delay = 0) => ({
    initial:     { opacity: 0, y: reduced ? 0 : 20 },
    whileInView: { opacity: 1, y: 0 },
    viewport:    { once: true, margin: "-60px" } as const,
    transition:  {
      duration: 0.7,
      delay,
      ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
    },
  });

  return (
    <section id="services" className="bg-offwhite pt-24 pb-16 lg:pb-24 px-6">
      <div className="max-w-7xl mx-auto">

        <div className="mb-16 lg:mb-24">
          <p className="section-label mb-4 text-forest">{t.sectionLabel}</p>
          <h2 className="mb-9 font-serif text-[clamp(2.25rem,4vw,3.75rem)] font-light leading-[1.08] text-charcoal">
            {t.heading} <em className="text-forest">{t.emphasis}</em>
          </h2>
          <div className="relative isolate grid md:grid-cols-3 bg-[url(/assets/scroll-sequence/f10.jpg)] bg-cover bg-center before:absolute before:inset-0 before:-z-10 before:bg-gradient-to-r before:from-forest-dark/75 before:to-forest-dark/50 md:before:hidden md:divide-x md:divide-offwhite">
            {t.proposals.map((body, i) => {
              const expanded = open === i;
              const title = t.scopes[i];
              return (
                <button
                  key={i}
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`scope-description-${i}`}
                  onClick={() => setOpen(expanded ? null : i)}
                  className="group relative grid items-stretch min-h-[13rem] after:absolute after:inset-x-6 after:bottom-0 after:h-px after:bg-white/30 last:after:hidden md:after:hidden text-left text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest md:min-h-[26rem] overflow-hidden"
                >
                  <span
                    className="absolute inset-0 bg-forest motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-in-out"
                    style={{ transform: expanded ? "translateY(0%)" : "translateY(100%)" }}
                  />
                  <span className="relative flex flex-col justify-center md:justify-end md:bg-gradient-to-t from-forest-dark via-forest-dark/40 to-transparent p-6 lg:p-9">
                    <span className="flex items-center md:items-end justify-between gap-4">
                      <span className="font-serif text-[clamp(1.5rem,2.1vw,2rem)] leading-tight">{title}</span>
                      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/65 text-xl font-light group-hover:bg-white/20">{expanded ? "−" : "+"}</span>
                    </span>
                    <span className={`grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-500 motion-safe:ease-in-out ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                      <span id={`scope-description-${i}`} aria-hidden={!expanded} className="overflow-hidden">
                        <span className="mt-5 block border-t border-white/40 pt-5 text-sm leading-relaxed">{body}</span>
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Service list — editorial numbered layout ── */}
        <h2 className="section-label text-olive">{t.specialties}</h2>
        <div className="divide-y divide-warmGray/25">
          {t.items.map((service, i) => (
            <motion.div
              key={service.key}
              {...fadeIn(0.06 + i * 0.07)}
              className="group grid grid-cols-[3rem_1fr] lg:grid-cols-[4rem_1fr_2.2fr] gap-x-6 lg:gap-x-12 py-10 lg:py-12 items-start"
            >
              {/* Index number */}
              <div className="pt-0.5">
                <span
                  aria-hidden="true"
                  className="font-serif text-warmGray font-light leading-none select-none"
                  style={{ fontSize: "clamp(1.6rem, 2.5vw, 2.2rem)" }}
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
              </div>

              {/* Icon + title (left panel on desktop) */}
              <div className="lg:border-r lg:border-warmGray/20 lg:pr-10 pb-3 lg:pb-0">
                <div
                  className="inline-flex items-center justify-center text-olive mb-5
                             w-10 h-10 rounded-xl border border-warmGray/30
                             group-hover:border-sage/50 group-hover:bg-sage/5
                             transition-all duration-300"
                >
                  {SERVICE_ICONS[i]}
                </div>
                <h3
                  className="font-serif text-charcoal font-medium leading-snug"
                  style={{ fontSize: "clamp(1rem, 1.5vw, 1.15rem)" }}
                >
                  {service.title}
                </h3>
              </div>

              {/* Description (right panel on desktop; stacked on mobile below) */}
              <p className="col-span-2 lg:col-span-1 text-charcoal/55 font-sans text-sm leading-relaxed lg:pt-1 lg:pl-2">
                {service.description}
              </p>
            </motion.div>
          ))}
        </div>

        {/* ── Closing accent line ── */}
        <motion.div
          initial={{ scaleX: 0, opacity: 0 }}
          whileInView={{ scaleX: 1, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="mt-0 h-px bg-gradient-to-r from-sage/40 via-warmGray/20 to-transparent origin-left"
          aria-hidden="true"
        />
      </div>
    </section>
  );
}
