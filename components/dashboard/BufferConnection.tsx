"use client";
import { useEffect, useState } from "react";
import { btn, card, input } from "./ui";

export function BufferConnection() {
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  async function request(method: "GET" | "POST" | "DELETE") {
    setBusy(true);
    try {
      const r = await fetch("/api/dashboard/buffer", { method, cache: "no-store", ...(method === "POST" ? {
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key })
      } : {}) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "No se pudo consultar Buffer.");
      setName(data.name || "");
      setMessage(data.name && !data.automatic ? "Este perfil requiere publicación manual en Instagram." : "");
      if (method === "POST") setKey("");
    } catch (e) { setMessage(e instanceof Error ? e.message : "No se pudo consultar Buffer."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void fetch("/api/dashboard/buffer", { cache: "no-store" }).then(async r => {
    if (!r.ok) throw Error();
    const data = await r.json(); setName(data.name || "");
    if (data.name && !data.automatic) setMessage("Este perfil requiere publicación manual en Instagram.");
  }).catch(() => setMessage("No se pudo consultar la conexión.")).finally(() => setBusy(false)); }, []);
  return <section className={card} data-tour="instagram" data-testid="buffer-card">
    <h2 className="font-serif text-xl">Instagram con Buffer</h2>
    {name ? <><p className="mt-2 font-semibold text-olive">✓ Cuenta conectada: @{name}</p><p className="text-sm">Ya puedes publicar. No tienes que hacer nada más aquí.</p><button disabled={busy} onClick={() => { if (window.confirm("¿Desconectar Instagram del panel?")) void request("DELETE"); }} className="mt-3 min-h-10 text-sm underline">Desconectar del panel</button></> :
      <form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); void request("POST"); }}>
        <p>Buffer es el servicio que envía tus fotos a Instagram. Se conecta una sola vez:</p>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>Entra en <a className="underline" href="https://publish.buffer.com" target="_blank" rel="noreferrer">Buffer</a> con tu cuenta de AMBIENTAR y comprueba que aparece @ambientar_arquitectura.</li>
          <li>Abre <a className="underline" href="https://publish.buffer.com/settings/api" target="_blank" rel="noreferrer">la página de claves de Buffer</a> y crea una clave para este panel.</li>
          <li>Marca estos cuatro permisos: <code>account:read</code>, <code>assets:read</code>, <code>assets:write</code>, <code>posts:write</code>.</li>
          <li>Copia la clave, pégala aquí abajo y toca el botón. No la envíes por WhatsApp.</li>
        </ol>
        <label className="block">Clave de Buffer<input className={input} type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} /></label>
        <button disabled={busy || !key.trim()} className={btn}>Verificar y conectar Instagram</button>
      </form>}
    <p role="status">{message}</p>
  </section>;
}
