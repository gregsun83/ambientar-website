"use client";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { actions, applyServerState, useDash } from "@/lib/dash/store";
import { bufferId, BUCKET_TITLE, coverOf, fmtPanama, isVideo, mediaOf, postView, type Bucket } from "@/lib/dash/publishing";
import type { DashState, Post } from "@/lib/dash/types";
import { PublishWizard } from "./PublishWizard";
import { DemoBadge, Loading, Pill, btn, btnGhost, card } from "./ui";

const TABS: Bucket[] = ["borrador", "programada", "publicada", "problema"];
const EMPTY: Record<Bucket, string> = {
  borrador: "No tienes borradores.", programada: "No hay nada programado.", publicada: "Todavía no has publicado nada desde aquí.", problema: "Todo en orden: ninguna publicación con problemas.",
};

export function PlannerView() {
  const s = useDash();
  const router = useRouter(), path = usePathname(), q = useSearchParams();
  if (!s) return <Loading />;
  const go = (query: string) => router.push(query ? `${path}?${query}` : path);
  const editing = q.get("editar"), practice = q.get("practica") === "1";

  if (practice || q.get("nuevo") || editing) {
    const post = editing ? s.posts.find((p) => p.id === editing) : undefined;
    return <PublishWizard key={q.toString()} post={post} practice={practice} preferSchedule={q.get("programar") === "1"} onExit={(tab) => go(tab ? `tab=${tab}` : "")} />;
  }

  const views = s.posts.map((p) => ({ p, v: postView(p) }));
  const count = (b: Bucket) => views.filter((x) => x.v.bucket === b).length;
  const asked = q.get("tab") as Bucket | null;
  const tab: Bucket = asked && TABS.includes(asked) ? asked : count("problema") ? "problema" : count("borrador") ? "borrador" : count("programada") ? "programada" : "publicada";
  const list = views.filter((x) => x.v.bucket === tab);

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <h1 className="font-serif text-3xl">Publicaciones</h1>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" className={`${btn} !min-h-14 text-base sm:px-8`} onClick={() => go("nuevo=1")} data-testid="post-new">Crear publicación</button>
          <button type="button" className={btnGhost} onClick={() => go("practica=1")} data-testid="post-practice">Practicar sin publicar</button>
        </div>
      </header>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Estado de las publicaciones" data-tour="tabs">
        {TABS.map((b) => <button key={b} type="button" role="tab" aria-selected={tab === b} onClick={() => go(`tab=${b}`)} data-testid={`tab-${b}`}
          className={`min-h-12 rounded-xl border px-2 text-sm font-medium ${tab === b ? "border-charcoal bg-charcoal text-offwhite" : b === "problema" && count(b) ? "border-red-300 bg-red-50 text-red-800" : "border-warmGray/50 bg-white"}`}>
          {BUCKET_TITLE[b]} ({count(b)})</button>)}
      </div>
      <section className="space-y-3" data-testid="post-list">
        {!list.length && <p className={`${card} text-charcoal/70`}>{EMPTY[tab]}</p>}
        {list.map(({ p, v }) => <Card key={p.id} p={p} v={v} open={() => go(`editar=${p.id}`)} />)}
      </section>
      {tab === "publicada" && <p className="text-sm text-charcoal/70">Para comprobarlo, mira tu perfil: <a className="underline" href="https://www.instagram.com/ambientar_arquitectura/" target="_blank" rel="noreferrer">@ambientar_arquitectura</a></p>}
    </div>
  );
}

function Card({ p, v, open }: { p: Post; v: ReturnType<typeof postView>; open: () => void }) {
  const editable = v.bucket === "borrador" || (v.bucket === "problema" && v.label === "No se publicó") || v.label === "Programada (demostración)";
  const first = mediaOf(p)[0];
  const link = [...p.results].reverse().find((r) => r.url)?.url;
  const [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  async function ask(cancel: boolean) {
    if (cancel && !window.confirm("¿Cancelar esta publicación programada?")) return;
    setBusy(true); setNote("");
    try {
      const r = await fetch("/api/dashboard/buffer/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: p.id, cancel }) });
      const j = (await r.json().catch(() => ({}))) as { state?: DashState; message?: string; error?: string };
      if (j.state) applyServerState(j.state);
      setNote(j.error ?? j.message ?? "");
    } catch { setNote("No pudimos comprobarlo. Revisa tu internet."); }
    finally { setBusy(false); }
  }
  return (
    <article className={`${card} flex gap-4 !p-4`} data-testid="post-card" data-bucket={v.bucket}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={!first ? "/assets/brand/brand-moodboard.jpg" : isVideo(first) ? coverOf(first) ?? "/assets/brand/brand-moodboard.jpg" : first} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><Pill tone={v.tone}>{v.label}</Pill>{p.demo && <DemoBadge />}</div>
        <p className="mt-1 line-clamp-2 text-sm">{p.caption || p.title || "Sin texto"}</p>
        {v.when && <p className="mt-1 text-sm font-medium">{fmtPanama(v.when)}</p>}
        {!v.when && v.bucket === "programada" && p.scheduledFor && <p className="mt-1 text-sm font-medium">Día {p.scheduledFor}</p>}
        {v.help && <p className="mt-1 text-sm text-charcoal/70">{v.help}</p>}
        {link && <a className="mt-1 inline-block min-h-10 text-sm font-semibold underline" href={link} target="_blank" rel="noreferrer">Ver la publicación</a>}
        {bufferId(p) && <div className="mt-2 flex flex-wrap gap-4">
          <button type="button" className="min-h-10 text-sm font-semibold underline" disabled={busy} onClick={() => ask(false)} data-testid="post-check">{busy ? "Comprobando…" : "Comprobar estado"}</button>
          {v.label === "Programada" && <button type="button" className="min-h-10 text-sm text-red-700 underline" disabled={busy} onClick={() => ask(true)} data-testid="post-cancel">Cancelar o cambiar fecha</button>}
        </div>}
        {note && <p role="status" className="mt-1 text-sm">{note}</p>}
        {editable && <div className="mt-2 flex gap-4">
          <button type="button" className="min-h-10 text-sm font-semibold underline" data-testid="post-open"
            onClick={async () => { if (p.status === "aprobado") await actions.returnToDraft(p.id); open(); }}>{v.bucket === "problema" ? "Corregir y volver a intentar" : "Abrir"}</button>
          <button type="button" className="min-h-10 text-sm text-red-700 underline" onClick={() => { if (window.confirm("¿Eliminar esta publicación?")) void actions.deletePost(p.id); }}>Eliminar</button>
        </div>}
      </div>
    </article>
  );
}
