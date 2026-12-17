"use client";
import { useEffect, useState } from "react";
import { btn, card, input } from "./ui";

export function BufferConnection() {
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  const [channels, setChannels] = useState<Record<string, { name: string; automatic: boolean }>>({});
  async function request(method: "PUT" | "POST" | "DELETE") {
    setBusy(true);
    try {
      const r = await fetch("/api/dashboard/buffer", { method, cache: "no-store", ...(method === "POST" ? {
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key })
      } : {}) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo consultar Buffer.");
      setName(data.name || "");
      setChannels(data.channels ?? {});
      setMessage(data.name && !data.automatic ? "Este perfil requiere publicación manual en Instagram." : "");
      if (method === "POST") setKey("");
    } catch (e) { setMessage(e instanceof Error ? e.message : "No se pudo consultar Buffer."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void fetch("/api/dashboard/buffer", { cache: "no-store" }).then(async r => {
    if (!r.ok) throw Error();
    const data = await r.json(); setName(data.name || ""); setChannels(data.channels ?? {});
    if (data.name && !data.automatic) setMessage("Este perfil requiere publicación manual en Instagram.");
  }).catch(() => setMessage("No se pudo consultar la conexión.")).finally(() => setBusy(false)); }, []);
  return <section className={card} data-tour="instagram" data-testid="buffer-card">
    <h2 className="font-serif text-xl">Tus redes con Buffer</h2>
    {name ? <><ul className="mt-2 space-y-1 text-sm" data-testid="channels">{([["instagram", "Instagram"], ["facebook", "Facebook"], ["tiktok", "TikTok"], ["youtube", "YouTube"]] as const).map(([id, label]) => { const c = channels[id]; return <li key={id} className="flex justify-between gap-3 rounded-lg bg-parchment px-3 py-2">
      <strong>{label}</strong><span className="text-right">{!c ? "Falta agregarlo en Buffer" : c.automatic ? `✓ Listo para publicar (${c.name})` : "Solo publicación manual (cuenta personal)"}</span></li>; })}</ul>
      <p className="mt-2 text-sm">Para sumar otra red: agrégala primero en <a className="underline" href="https://publish.buffer.com/channels" target="_blank" rel="noreferrer">Buffer</a> (el plan gratis permite 3) y luego toca «Actualizar redes».</p>
      <button disabled={busy} onClick={() => void request("PUT")} className={`${btn} mt-3 mr-3`}>Actualizar redes</button><button disabled={busy} onClick={() => { if (window.confirm("¿Desconectar tus redes del panel?")) void request("DELETE"); }} className="mt-3 min-h-10 text-sm underline">Desconectar del panel</button></> :
      <form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); void request("POST"); }}>
        <p>Buffer es el servicio que envía tus publicaciones a Instagram, TikTok, Facebook o YouTube (el plan gratis permite 3). Se conecta una sola vez:</p>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Entra en <a className="underline" href="https://publish.buffer.com" target="_blank" rel="noreferrer">Buffer</a> con tu cuenta de AMBIENTAR y comprueba que aparece @ambientar_arquitectura. Si quieres, agrega también TikTok o Facebook.</li>
          <li>Abre <a className="underline" href="https://publish.buffer.com/settings/api" target="_blank" rel="noreferrer">la página de claves de Buffer</a> y crea una clave para este panel.</li>
          <li>Marca estos cinco permisos: <code>account:read</code>, <code>assets:read</code>, <code>assets:write</code>, <code>posts:read</code>, <code>posts:write</code>.</li>
          <li>Copia la clave, pégala aquí abajo y toca el botón. No la envíes por WhatsApp.</li>
        </ol>
        <label className="block">Clave de Buffer<input className={input} type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} /></label>
        <button disabled={busy || !key.trim()} className={btn}>Verificar y conectar</button>
      </form>}
    <p role="status">{message}</p>
  </section>;
}
