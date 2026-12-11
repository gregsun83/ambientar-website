"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { actions, useDash } from "@/lib/dash/store";
import { useAccounts, type AccountView } from "@/lib/dash/accounts-client";
import { CHANNEL_LABEL, stageLabel, type Conversation, type Lead } from "@/lib/dash/types";
import { LeadPanel } from "./LeadPanel";
import { DemoBadge, Loading, Pill, btn, btnGhost, card, fmtDate, input } from "./ui";

interface Inbound { key: string; channel: "whatsapp" | "instagram" | "facebook" | "email"; thread: string; name: string; text: string; at: string; accountId: string; demo: boolean }

export function InboxView() {
  const s = useDash();
  const { accounts, reload } = useAccounts();
  const [sel, setSel] = useState<string>("");
  const [filter, setFilter] = useState<"todas" | "sin_leer">("todas");
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState("");

  const pull = useCallback(async () => {
    try {
      const r = await fetch("/api/dashboard/inbox/pull", { cache: "no-store" });
      if (!r.ok) return;
      for (const e of ((await r.json()) as { events: Inbound[] }).events) actions.ingest(e);
    } catch { /* offline: try again on the next tick */ }
  }, []);
  useEffect(() => { void pull(); const t = setInterval(pull, 5000); return () => clearInterval(t); }, [pull]);

  const convs = useMemo(() => (s?.conversations ?? []).filter((c) => filter === "todas" || c.unread), [s, filter]);
  const active = useMemo(() => s?.conversations.find((c) => c.id === (sel || convs[0]?.id)), [s, sel, convs]);
  const lead = active ? s?.leads.find((l) => l.id === active.leadId) : undefined;
  const acct = (id?: string) => accounts?.find((a) => a.id === id);
  useEffect(() => { if (active?.unread) actions.markRead(active.id); }, [active?.id, active?.unread]);
  useEffect(() => { setDraft(""); setNote(""); }, [active?.id]);

  if (!s) return <Loading />;
  const messaging = (accounts ?? []).filter((a) => a.group === "messaging" || a.messages !== "n/a");
  const demoMsg = (accounts ?? []).find((a) => a.mode === "demo" && (a.messages === "available" || a.messages === "review"));

  async function send() {
    if (!active || !draft.trim()) return;
    const a = acct(active.accountId);
    if (a && a.mode === "real" && a.messages === "available" && a.liveSend) {
      setNote("Enviando…");
      const r = await fetch("/api/dashboard/inbox/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accountId: a.id, to: lead?.contact, text: draft }) });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; reason?: string };
      if (j.ok) { actions.reply(active.id, draft, "enviado"); setDraft(""); setNote("Enviado por " + a.label + "."); return; }
      setNote(`No se envió (${j.reason ?? r.status}). El texto sigue en el cuadro.`); return;
    }
    actions.reply(active.id, draft, "borrador_demo"); setDraft("");
    setNote("Guardado como borrador de demostración. No se envió nada al cliente.");
  }
  async function simulate() {
    if (!demoMsg) return;
    await fetch("/api/dashboard/inbox/simulate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accountId: demoMsg.id }) });
    await pull(); void reload();
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-serif text-3xl">Bandeja de entrada</h1><p className="text-sm text-charcoal/70">Cada conversación queda unida al contacto y a su proyecto.</p></div>
        <div className="flex flex-wrap items-center gap-2" data-testid="channel-strip">
          {messaging.map((a) => <ChannelChip key={a.id} a={a} />)}
          {demoMsg && <button type="button" className={btnGhost} onClick={simulate} data-testid="simulate-inbound">Simular mensaje entrante (demo)</button>}
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)] 2xl:grid-cols-[16rem_minmax(0,1fr)_28rem]">
        <aside aria-label="Conversaciones" className={`${card} p-3`}>
          <div className="mb-2 flex gap-2">
            {(["todas", "sin_leer"] as const).map((f) => <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-xs ${filter === f ? "bg-charcoal text-offwhite" : "bg-parchment"}`}>{f === "todas" ? "Todas" : "Sin leer"}</button>)}
          </div>
          <ul className="space-y-1" data-testid="conversation-list">
            {convs.map((c) => <ConvRow key={c.id} c={c} lead={s.leads.find((l) => l.id === c.leadId)} on={c.id === active?.id} pick={() => setSel(c.id)} />)}
            {convs.length === 0 && <li className="p-3 text-sm text-charcoal/60">No hay conversaciones.</li>}
          </ul>
        </aside>

        <section aria-label="Conversación" className={card}>
          {active && lead ? (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-warmGray/40 pb-3">
                <h2 className="font-serif text-xl" data-testid="thread-title">{lead.name}</h2>
                <Pill tone="sage">{CHANNEL_LABEL[active.channel]}</Pill>{active.demo && <DemoBadge>DEMO · mensaje de ejemplo</DemoBadge>}
                <Link href="/dashboard/clientes" className="ml-auto text-xs underline">Ver todos los clientes</Link>
              </div>
              <p className="mb-3 text-xs text-charcoal/60" data-testid="attached-lead">Adjunta al cliente: <strong>{lead.name}</strong> · Etapa: <strong>{stageLabel(lead.stage)}</strong></p>
              <ol className="space-y-3" data-testid="thread">
                {active.messages.map((m) => (
                  <li key={m.id} className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${m.from === "cliente" ? "bg-parchment" : "ml-auto bg-sage/25"}`}>
                    <p className="whitespace-pre-wrap">{m.text}</p>
                    <p className="mt-1 text-[11px] text-charcoal/50">{fmtDate(m.at)}{m.delivery === "borrador_demo" && " · borrador, no enviado"}{m.delivery === "enviado" && " · enviado"}</p>
                  </li>
                ))}
              </ol>
              <div className="mt-4 border-t border-warmGray/40 pt-4">
                <textarea className={`${input} min-h-24`} placeholder="Escribe tu respuesta…" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Respuesta" data-testid="reply-text" />
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <button type="button" className={btn} disabled={!draft.trim()} onClick={send} data-testid="reply-send">Guardar respuesta</button>
                  <span className="text-xs text-charcoal/60">{replyHint(acct(active.accountId))}</span>
                </div>
                {note && <p role="status" className="mt-2 text-sm text-olive" data-testid="reply-note">{note}</p>}
              </div>
            </>
          ) : <p className="p-4 text-sm text-charcoal/60">Selecciona una conversación.</p>}
        </section>

        <div className="lg:col-start-2 2xl:col-start-auto">{lead ? <LeadPanel key={lead.id} lead={lead} /> : null}</div>
      </div>
    </div>
  );
}

function replyHint(a?: AccountView) {
  if (a && a.mode === "real" && a.messages === "available") return a.liveSend ? `Se enviará por ${a.label}.` : `${a.label} está conectada, pero el envío real está apagado en este servidor.`;
  return "Demostración: la respuesta se guarda aquí y no sale hacia ningún cliente.";
}
function ChannelChip({ a }: { a: AccountView }) {
  const on = a.mode !== "none" && (a.messages === "available" || a.messages === "review" || a.messages === "send_only");
  return <Link href="/dashboard/cuentas" className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${on ? "border-olive/60 bg-sage/15" : "border-warmGray/60 bg-white text-charcoal/60"}`} title="Gestionar cuentas conectadas">
    <span className={`h-2 w-2 rounded-full ${on ? "bg-olive" : "bg-warmGray"}`} />{a.label}: {on ? (a.mode === "demo" ? "demo" : "conectada") : "no conectada"}</Link>;
}
function ConvRow({ c, lead, on, pick }: { c: Conversation; lead?: Lead; on: boolean; pick: () => void }) {
  const last = c.messages[c.messages.length - 1];
  return (
    <li><button type="button" onClick={pick} className={`w-full rounded-lg px-3 py-2 text-left text-sm ${on ? "bg-parchment" : "hover:bg-parchment/60"}`} data-testid="conversation-row">
      <span className="flex items-center gap-2"><span className={c.unread ? "font-semibold" : ""}>{lead?.name ?? "Contacto"}</span>{c.unread && <span className="h-2 w-2 rounded-full bg-olive" aria-label="sin leer" />}{c.demo && <DemoBadge />}</span>
      <span className="block truncate text-xs text-charcoal/60">{CHANNEL_LABEL[c.channel]} · {last?.text}</span>
    </button></li>
  );
}
