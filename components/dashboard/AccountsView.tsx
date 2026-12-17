"use client";
import { useEffect, useState } from "react";
import { BufferConnection } from "./BufferConnection";
import { useAccounts, type AccountView, type CapState } from "@/lib/dash/accounts-client";
import { DemoBadge, Loading, Pill, btn, btnGhost, card, fmtDate } from "./ui";

const FLASH: Record<string, string> = {
  connected: "Conectada. La cuenta de abajo fue verificada con la plataforma.", connected_messages: "Mensajes activados para esta cuenta.", choose_page: "Autorizado. Elige qué página usar.",
  denied: "Cancelaste la autorización. No se guardó nada.", invalid_state: "La respuesta de la plataforma no pasó la verificación de seguridad. No se guardó nada. Inténtalo de nuevo.",
  setup_required: "Esta cuenta aún necesita configuración en el servidor (ver los ajustes pendientes).", exchange_failed: "La plataforma no confirmó la autorización. No se guardó nada.",
  scope_missing: "No se concedieron todos los permisos necesarios. No se guardó nada.", scope_too_broad: "La plataforma concedió más permisos de los pedidos. No se guardó nada.",
  no_account: "No se encontró una cuenta profesional válida detrás de esta autorización.", no_pages: "Esa cuenta de Facebook no administra ninguna página.", no_refresh_token: "La plataforma no entregó acceso renovable. Inténtalo de nuevo.",
  network: "No se pudo contactar a la plataforma.", demo_off: "Las cuentas de demostración están apagadas en este servidor.",
};
const CAP: Record<CapState, { t: string; tone: "sage" | "amber" | "gray" | "dark" }> = {
  available: { t: "Disponible", tone: "sage" }, review: { t: "Autorizado, pendiente de aprobación de la plataforma", tone: "amber" }, off: { t: "No autorizado", tone: "gray" },
  send_only: { t: "Solo envío (no recibe)", tone: "amber" }, "n/a": { t: "No aplica", tone: "gray" },
};

export function AccountsView() {
  const { accounts, error, reload, workspace } = useAccounts();
  const [flash, setFlash] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => {
    const u = new URL(window.location.href), c = u.searchParams.get("c");
    if (c) { const [id, code] = c.split(":"); setFlash({ id, text: FLASH[code] ?? `Resultado: ${code}` }); u.searchParams.delete("c"); window.history.replaceState(null, "", u.toString()); }
  }, []);
  if (!accounts) return error ? <p className={card}>{error}</p> : <Loading />;
  const social = accounts.filter((a) => a.group === "social"), msg = accounts.filter((a) => a.group === "messaging");
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-3xl">Instagram y otras cuentas</h1>
        <p className="max-w-3xl text-sm text-charcoal/70">Se conecta una sola vez. Este panel nunca ve tu contraseña.</p>
      </header>
      {workspace === "real" ? <BufferConnection /> : <section className={card} data-tour="instagram" data-testid="buffer-demo">
        <h2 className="font-serif text-xl">Instagram con Buffer</h2>
        <p className="mt-2 text-sm">En tus datos reales, aquí conectas @ambientar_arquitectura a través de Buffer siguiendo cuatro pasos. En la demostración no hace falta: usa las cuentas de ejemplo de abajo.</p>
      </section>}
      <details open={workspace === "demo" || !!flash || accounts.some((a) => a.mode !== "none")} data-testid="advanced-accounts">
        <summary className="min-h-11 cursor-pointer text-sm font-medium">Opciones avanzadas: otras redes, mensajes y correo</summary>
        <div className="mt-3 space-y-6">
          <p className="text-sm text-charcoal/70" data-testid="accounts-ws">{workspace === "demo" ? "Cuentas de demostración: no publican ni envían nada de verdad." : "Estas conexiones directas necesitan configuración técnica (las prepara Greg). Para publicar en Instagram basta con Buffer."}</p>
          <section aria-labelledby="soc" className="space-y-3"><h2 id="soc" className="font-serif text-xl">Redes sociales (publicar)</h2>{social.map((a) => <Card key={a.id} a={a} ws={workspace} flash={flash} reload={reload} clear={() => setFlash(null)} />)}</section>
          <section aria-labelledby="msg" className="space-y-3"><h2 id="msg" className="font-serif text-xl">Mensajes</h2>{msg.map((a) => <Card key={a.id} a={a} ws={workspace} flash={flash} reload={reload} clear={() => setFlash(null)} />)}</section>
        </div>
      </details>
    </div>
  );
}

function Card({ a, ws, flash, reload, clear }: { a: AccountView; ws: "demo" | "real"; flash: { id: string; text: string } | null; reload: () => Promise<void>; clear: () => void }) {
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [page, setPage] = useState("");
  const [note, setNote] = useState("");
  const connected = a.mode !== "none";
  const canMessages = a.group === "social" ? a.requested.some((r) => r.set === "messages") : false;
  const startUrl = (demo: boolean, set = "publish") => `/api/dashboard/accounts/${a.id}/start?set=${set}${demo ? "&demo=1" : ""}`;

  async function post(path: string, body: unknown = {}) { setBusy(true); try { return await fetch(`/api/dashboard/accounts/${a.id}/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); } finally { setBusy(false); } }
  async function choose() { const r = await post("page", { pageId: page }); setNote(r.ok ? "Página guardada." : "No se pudo guardar la página."); clear(); await reload(); }
  async function disconnect() { const r = await post("disconnect"); const j = (await r.json().catch(() => ({}))) as { revoked?: boolean; manual?: boolean; demo?: boolean };
    setSure(false); setNote(j.demo ? "Cuenta de demostración eliminada." : j.revoked ? "Desconectada y acceso revocado en la plataforma." : j.manual ? "Desconectada aquí. Quita también el acceso en la configuración de la plataforma." : "Desconectada."); await reload(); }

  return (
    <article className={card} data-testid={`account-${a.id}`} data-mode={a.mode} data-state={a.state}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-medium">{a.label}</h3>
        {a.mode === "demo" && <DemoBadge>Cuenta de demostración</DemoBadge>}
        {a.mode === "real" && <Pill tone="dark">Cuenta real</Pill>}
        {a.mode === "none" && <Pill>No conectada</Pill>}
        {ws === "real" && !a.ready && a.mode === "none" && <Pill tone="amber">Pendiente de configuración</Pill>}
        {a.state === "expired" && <Pill tone="red">Acceso vencido: reconecta</Pill>}
      </div>
      {flash?.id === a.id && <p role="status" className="mt-2 rounded-lg bg-sage/20 p-2 text-sm" data-testid={`flash-${a.id}`}>{flash.text}</p>}
      {note && <p role="status" className="mt-2 text-sm text-olive" data-testid={`note-${a.id}`}>{note}</p>}

      {connected && a.state !== "choose_page" && (
        <div className="mt-3 space-y-2 text-sm">
          {a.account && <p>Cuenta conectada: <strong data-testid={`name-${a.id}`}>{a.account.name}</strong>{a.account.handle && <span className="text-charcoal/60"> ({a.account.handle})</span>}</p>}
          {a.connectedAt && <p className="text-xs text-charcoal/60">Conectada el {fmtDate(a.connectedAt)}{a.expiresAt && ` · acceso hasta ${fmtDate(a.expiresAt)}`}</p>}
          <dl className="grid gap-2 sm:grid-cols-2" data-testid={`caps-${a.id}`}>
            <Cap label="Publicar" v={a.publish} id={`${a.id}-publish`} extra={a.media === "video" && a.publish !== "n/a" ? "Solo video" : ""} />
            <Cap label="Mensajes" v={a.messages} id={`${a.id}-messages`} />
          </dl>
          {a.scopes.length > 0 && <details className="text-xs"><summary className="cursor-pointer">Permisos concedidos ({a.scopes.length})</summary><ul className="mt-1 flex flex-wrap gap-1">{a.scopes.map((s) => <li key={s}><code className="rounded bg-parchment px-1.5 py-0.5">{s.replace("https://www.googleapis.com/auth/", "")}</code></li>)}</ul></details>}
        </div>
      )}

      {a.state === "choose_page" && a.pages && (
        <div className="mt-3 text-sm" data-testid={`pages-${a.id}`}>
          <p className="font-medium">Elige la página que usará AMBIENTAR:</p>
          <ul className="mt-1 space-y-1">{a.pages.map((p) => <li key={p.id}><label className="flex min-h-9 cursor-pointer items-center gap-2"><input type="radio" name={`pg-${a.id}`} checked={page === p.id} onChange={() => setPage(p.id)} />{p.name}</label></li>)}</ul>
          <button type="button" className={`${btn} mt-2`} disabled={!page || busy} onClick={choose} data-testid={`pick-${a.id}`}>Usar esta página</button>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {ws === "real" && a.ready && <a className={connected ? btnGhost : btn} href={startUrl(false)} data-testid={`connect-${a.id}`}>{connected ? "Reconectar" : "Conectar"}</a>}
        {ws === "demo" && a.demoAllowed && !(connected && a.mode === "real") && <a className={a.ready ? btnGhost : btn} href={startUrl(true)} data-testid={`connect-demo-${a.id}`}>{connected ? "Reconectar (demostración)" : "Conectar (demostración)"}</a>}
        {connected && a.state === "connected" && canMessages && a.messages === "off" && <a className={btnGhost} href={startUrl(ws === "demo", "messages")} data-testid={`enable-messages-${a.id}`}>Activar mensajes</a>}
        {connected && (sure
          ? <><span className="text-sm">¿Desconectar esta cuenta?</span><button type="button" className="text-sm font-semibold text-red-700 underline" disabled={busy} onClick={disconnect} data-testid={`disconnect-yes-${a.id}`}>Sí, desconectar</button><button type="button" className="text-sm underline" onClick={() => setSure(false)}>Cancelar</button></>
          : <button type="button" className="text-sm font-semibold text-red-700 underline" onClick={() => setSure(true)} data-testid={`disconnect-${a.id}`}>Desconectar</button>)}
      </div>

      {(!a.ready || a.mode === "none") && (
        <details className="mt-3 text-xs text-charcoal/70" data-testid={`setup-${a.id}`}>
          <summary className="cursor-pointer font-medium">Qué falta para la conexión real</summary>
          {a.missing.length > 0 ? <><p className="mt-2">Ajustes pendientes en el servidor (solo nombres, nunca los valores):</p><ul className="mt-1 flex flex-wrap gap-1">{a.missing.map((m) => <li key={m}><code className="rounded bg-parchment px-1.5 py-0.5">{m}</code></li>)}</ul></> : <p className="mt-2">Configuración del servidor completa.</p>}
          <p className="mt-2">Dirección de redirección a registrar en la plataforma:</p><code className="mt-1 block break-all rounded bg-parchment p-1.5">{a.redirectUri}</code>
          <p className="mt-2 font-medium">Permisos que se pedirán:</p><ul className="mt-1 space-y-0.5">{a.requested.map((r) => <li key={r.scope}><code className="rounded bg-parchment px-1 py-0.5">{r.scope.replace("https://www.googleapis.com/auth/", "")}</code> <span className="text-charcoal/50">[{r.set === "publish" ? "publicar" : "mensajes"}]</span> {r.why}</li>)}</ul>
          {a.notes.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-4">{a.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </details>
      )}
    </article>
  );
}
function Cap({ label, v, id, extra }: { label: string; v: CapState; id: string; extra?: string }) {
  const c = CAP[v];
  return <div className="flex items-center justify-between gap-2 rounded-lg bg-parchment px-3 py-2"><dt className="font-medium">{label}</dt><dd data-testid={`cap-${id}`} data-cap={v}><Pill tone={c.tone}>{c.t}</Pill>{extra && <span className="ml-1 text-xs text-charcoal/60">{extra}</span>}</dd></div>;
}
