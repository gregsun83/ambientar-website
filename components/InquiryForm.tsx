"use client";
import { useEffect, useState } from "react";

const T = {
  es: { open: "O déjanos tus datos y te escribimos", name: "Tu nombre", contact: "Teléfono o correo", service: "¿Qué necesitas?", message: "Cuéntanos tu proyecto (opcional)", consent: "Acepto que AMBIENTAR use estos datos para responderme.", send: "Enviar consulta", sending: "Enviando…", ok: "¡Gracias! Te escribiremos pronto.", bad: "No pudimos enviarla. Escríbenos por WhatsApp.",
    services: ["Diseño y desarrollo", "Diseño, desarrollo y permisos", "Diseño, desarrollo, permisos y acompañamiento en obra"] },
  en: { open: "Or leave your details and we will write to you", name: "Your name", contact: "Phone or email", service: "What do you need?", message: "Tell us about your project (optional)", consent: "I agree that AMBIENTAR may use these details to reply to me.", send: "Send request", sending: "Sending…", ok: "Thank you! We will write to you soon.", bad: "We could not send it. Please write to us on WhatsApp.",
    services: ["Design and development", "Design, development and permits", "Design, development, permits and construction support"] },
};
const field = "w-full rounded-lg border border-charcoal/20 bg-white px-3 py-3 text-base text-charcoal focus:border-olive focus:outline-none";

/** Shown only when the server can actually store the request. */
export function InquiryForm({ lang }: { lang: "es" | "en" }) {
  const t = T[lang];
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "ok" | "bad">("idle");
  useEffect(() => { fetch("/api/inquiry").then((r) => r.json()).then((j) => setReady(!!j.ready)).catch(() => {}); }, []);
  if (!ready) return null;
  if (state === "ok") return <p role="status" className="mt-8 text-center text-lg" data-testid="inquiry-ok">{t.ok}</p>;
  return (
    <details className="mx-auto mt-8 max-w-lg text-left text-charcoal" data-testid="inquiry">
      <summary className="cursor-pointer text-center underline">{t.open}</summary>
      <form className="mt-4 space-y-3 rounded-2xl bg-offwhite p-4" onSubmit={async (e) => {
        e.preventDefault(); setState("sending");
        const data = { ...Object.fromEntries(new FormData(e.currentTarget)), source: new URLSearchParams(window.location.search).get("c") ?? document.referrer.slice(0, 80) };
        const r = await fetch("/api/inquiry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).catch(() => null);
        setState(r?.ok ? "ok" : "bad");
      }}>
        <input className={field} name="name" required maxLength={120} placeholder={t.name} aria-label={t.name} autoComplete="name" />
        <input className={field} name="contact" required maxLength={160} placeholder={t.contact} aria-label={t.contact} />
        <select className={field} name="service" aria-label={t.service} defaultValue=""><option value="">{t.service}</option>{t.services.map((s) => <option key={s}>{s}</option>)}</select>
        <textarea className={field} name="message" maxLength={1500} rows={3} placeholder={t.message} aria-label={t.message} />
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        <label className="flex gap-3 text-sm"><input type="checkbox" name="consent" value="yes" required className="mt-1 h-5 w-5 shrink-0" />{t.consent}</label>
        <button type="submit" disabled={state === "sending"} className="min-h-12 w-full rounded-full bg-charcoal text-offwhite disabled:opacity-50">{state === "sending" ? t.sending : t.send}</button>
        {state === "bad" && <p role="alert" className="text-sm text-red-700">{t.bad}</p>}
      </form>
    </details>
  );
}
