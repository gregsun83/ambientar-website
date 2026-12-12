"use client";
import { useState } from "react";
import { btn, card, input } from "./ui";

export function LoginForm({ mode }: { mode: "open" | "local" | "supabase" }) {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const err = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("error");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    try {
      const r = await fetch("/api/auth/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const j = (await r.json().catch(() => ({}))) as { message?: string; error?: string };
      setMsg(r.ok ? (j.message ?? "Listo.") : j.error === "auth_not_configured" ? "El acceso aún no está configurado en este servidor." : "No se pudo enviar el enlace.");
    } finally { setBusy(false); }
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-offwhite p-4 text-charcoal">
      <form onSubmit={submit} className={`${card} w-full max-w-md space-y-4`} data-testid="login-form">
        <p className="font-balgin text-2xl tracking-[0.18em]">AMBIENTAR</p>
        <h1 className="font-serif text-2xl">Entrar al panel</h1>
        {mode === "supabase" ? <>
          <p className="text-sm">Accede con la cuenta de Google autorizada por AMBIENTAR.</p>
          {err && <p role="alert">No se pudo verificar el acceso. Vuelve a elegir tu cuenta autorizada.</p>}
          <a className={btn} href="/api/auth/google">Continuar con Google</a>
        </> : mode === "open" ? <p className="text-sm">El acceso con enlace no está activado: este servidor está en modo de demostración local.</p> : <>
          <p className="text-sm text-charcoal/70">Escribe tu correo autorizado y te enviaremos un enlace de un solo uso. No hay contraseña.</p>
          {err && <p role="alert" className="rounded-lg bg-red-100 p-2 text-sm text-red-800">El enlace no es válido o ya venció. Pide uno nuevo.</p>}
          <label className="block text-sm"><span className="mb-1 block font-medium">Correo</span><input type="email" required autoComplete="email" className={input} value={email} onChange={(e) => setEmail(e.target.value)} data-testid="login-email" /></label>
          <button className={btn} disabled={busy} data-testid="login-submit">{busy ? "Enviando…" : "Enviarme el enlace"}</button>
          {msg && <p role="status" className="text-sm text-olive" data-testid="login-msg">{msg}</p>}
        </>}
      </form>
    </main>
  );
}
