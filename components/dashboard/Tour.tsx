"use client";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { btn, btnGhost } from "./ui";

export const openTour = () => window.dispatchEvent(new Event("ambientar:tour"));

/** `url` is where the step happens. `next` = the tutorial moves on by itself when that element appears (Cecilia did the action). */
const STEPS: { url: string; target: string; title: string; text: string; next?: string }[] = [
  { url: "/dashboard", target: "actions", title: "Tu inicio", text: "Vamos a preparar tu primera publicación. Puedes salir del recorrido en cualquier momento." },
  { url: "/dashboard/estudio", target: "studio-modes", title: "Crear contenido", text: "Aquí puedes crear videos, carruseles, textos y campañas. Para esta primera prueba usaremos una foto propia desde Publicaciones." },
  { url: "/dashboard/cuentas", target: "instagram", title: "Revisa tus cuentas", text: "Comprueba en Cuentas conectadas que tu red de Ambientar esté habilitada en Buffer. También puedes conectar Facebook, TikTok y YouTube. YouTube requiere video." },
  { url: "/dashboard/social?nuevo=1&programar=1", target: "wiz-photo", title: "1. Elige una foto", text: "Sube una foto de un proyecto que tengas permiso de compartir. Cuando aparezca, toca «Siguiente». Esta publicación será real si la confirmas al final.", next: "wiz-caption" },
  { url: "/dashboard/social?nuevo=1&programar=1", target: "wiz-caption", title: "2. Escribe el texto", text: "Escribe tu descripción o toca «Sugerirme un texto». Revisa los datos y cambia lo que quieras. Luego toca «Siguiente».", next: "wiz-preview" },
  { url: "/dashboard/social?nuevo=1&programar=1", target: "wiz-preview", title: "3. Revisa la vista previa", text: "Mira la foto y el texto. Si están bien, toca «Siguiente». Puedes volver con «Atrás».", next: "wiz-where" },
  { url: "/dashboard/social?nuevo=1&programar=1", target: "wiz-where", title: "4. Elige tu red", text: "Selecciona una cuenta de Ambientar que aparezca conectada. Si no aparece, sal y revisa Cuentas conectadas. Después toca «Siguiente».", next: "wiz-when" },
  { url: "/dashboard/social?nuevo=1&programar=1", target: "wiz-when", title: "5. Programa tu publicación", text: "Toca «En 5 minutos» y revisa la fecha, hora y cuenta. Solo si estás conforme, toca «Sí, programar». Esto enviará la publicación real a Buffer.", next: "wiz-done" },
  { url: "/dashboard/social?nuevo=1&programar=1", target: "wiz-done", title: "6. Confirma el resultado", text: "Si aparece «¡Programada!», Buffer recibió la solicitud. Toca «Ver mis publicaciones» y después «Comprobar estado» para confirmar que salió." },
  { url: "/dashboard/social?tab=programada", target: "tabs", title: "Tus publicaciones", text: "En Programadas verás lo pendiente. Usa «Comprobar estado» después de la hora prevista. Si hay un problema, revisa el mensaje antes de repetir." },
  { url: "/dashboard/clientes", target: "new-client", title: "Tus clientes", text: "Aquí anotas cada persona que pregunta. Toca su nombre para ver su ficha." },
  { url: "/dashboard/agenda", target: "agenda", title: "Tu agenda", text: "Agenda visitas y consultas. Puedes repetir este recorrido con «¿Cómo empiezo?»." },
];
const SEEN = "ambientar-tour-seen";

export function Tour() {
  const router = useRouter();
  const path = usePathname();
  const [i, setI] = useState<number | null>(null);
  const [box, setBox] = useState<DOMRect | null>(null);
  const [offer, setOffer] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const show = useCallback((n: number) => {
    setBox(null); setI(n);
    const s = STEPS[n];
    // Stay in the same practice session while the steps are inside the assistant.
    if (n === 0 || STEPS[n - 1]?.url !== s.url || window.location.pathname + window.location.search !== s.url) router.push(s.url);
  }, [router]);
  const close = () => { setI(null); setOffer(false); try { localStorage.setItem(SEEN, "1"); } catch { /* private mode */ } };

  useEffect(() => {
    const start = () => { setOffer(false); show(0); };
    window.addEventListener("ambientar:tour", start);
    try { if (!localStorage.getItem(SEEN)) setOffer(true); } catch { /* private mode */ }
    return () => window.removeEventListener("ambientar:tour", start);
  }, [show]);

  // Follow the highlighted element (it can appear late, move on scroll, or disappear).
  useEffect(() => {
    if (i === null) return;
    const s = STEPS[i];
    let scrolled = false;
    const tick = () => {
      if (s.next && document.querySelector(`[data-tour="${s.next}"]`)) { show(i + 1); return; }
      const el = document.querySelector<HTMLElement>(`[data-tour="${s.target}"]`);
      if (!el) { setBox(null); return; }
      if (!scrolled) { scrolled = true; el.scrollIntoView({ block: "start" }); window.scrollBy(0, -80); }
      const r = el.getBoundingClientRect();
      setBox((old) => (old && old.top === r.top && old.left === r.left && old.width === r.width && old.height === r.height ? old : r));
    };
    const t = window.setInterval(tick, 200);
    return () => window.clearInterval(t);
  }, [i, path, show]);

  // Let the page make room for the card, so it never hides the button Cecilia has to press.
  useEffect(() => {
    const h = i !== null && cardRef.current && window.innerWidth < 768 ? cardRef.current.offsetHeight : 0;
    const root = document.documentElement;
    root.style.setProperty("--tour-h", `${h}px`);
    document.body.style.paddingBottom = h ? `${h}px` : "";
    return () => { root.style.removeProperty("--tour-h"); document.body.style.paddingBottom = ""; };
  }, [i, box]);

  if (i === null) return offer && path === "/dashboard" ? (
    <div className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-md rounded-2xl border border-warmGray/60 bg-white p-4 shadow-xl md:bottom-6" role="dialog" aria-label="Tutorial" data-testid="tour-offer">
      <p className="font-serif text-xl">¿Te enseño cómo funciona?</p>
      <p className="mt-1 text-sm text-charcoal/70">Son dos minutos y puedes salir cuando quieras.</p>
      <div className="mt-3 flex gap-2"><button type="button" className={btn} onClick={() => show(0)} data-testid="tour-start">Sí, empezar</button><button type="button" className={btnGhost} onClick={close} data-testid="tour-later">Ahora no</button></div>
    </div>
  ) : null;

  const s = STEPS[i];
  // The card sits on the half of the screen the highlighted element is not using.
  const atTop = !s.next && !!box && box.top > window.innerHeight * 0.5;
  return (
    <>
      {box && <div aria-hidden className="pointer-events-none fixed z-40 rounded-2xl ring-4 ring-olive ring-offset-2 ring-offset-offwhite" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} data-testid="tour-ring" />}
      <div ref={cardRef} className={`fixed inset-x-3 z-50 mx-auto max-w-md rounded-2xl bg-charcoal p-4 text-offwhite shadow-2xl md:left-auto md:right-6 md:mx-0 ${atTop ? "top-16" : "bottom-16 md:bottom-6"}`} role="dialog" aria-label="Tutorial" data-testid="tour-card" data-step={i}>
        <p className="text-xs uppercase tracking-wider text-offwhite/60">Paso {i + 1} de {STEPS.length}</p>
        <p className="font-serif text-xl">{s.title}</p>
        <p className="mt-1 text-sm">{s.text}</p>
        <div className="mt-3 flex items-center gap-2">
          <button type="button" className="min-h-10 pr-2 text-sm underline" onClick={close} data-testid="tour-skip">Salir</button>
          {i > 0 && !s.next && <button type="button" className="ml-auto min-h-10 rounded-full border border-offwhite/40 px-4 text-sm" onClick={() => show(i - 1)}>Anterior</button>}
          <button type="button" className={`min-h-10 rounded-full bg-offwhite px-5 text-sm font-semibold text-charcoal ${i === 0 ? "ml-auto" : ""}`} data-testid="tour-next"
            onClick={() => (i === STEPS.length - 1 ? (close(), router.push("/dashboard")) : show(s.next ? STEPS.findIndex((x, j) => j > i && !x.next && x.url !== s.url) : i + 1))}>
            {i === STEPS.length - 1 ? "Terminar" : s.next ? "Saltar recorrido" : "Siguiente"}</button>
        </div>
      </div>
    </>
  );
}
