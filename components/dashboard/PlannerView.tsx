"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { actions, applyServerState, useDash, useWorkspace } from "@/lib/dash/store";
import { useAccounts, type AccountView } from "@/lib/dash/accounts-client";
import { POST_STATUS_LABEL, type Post, type PostResult } from "@/lib/dash/types";
import { DemoBadge, Field, Loading, Pill, btn, btnGhost, card, fmtDate, input } from "./ui";

const postLabel = (p: Post) => p.results.some(r => r.ok && r.target === "Instagram (Buffer)") ? "Programada en Buffer" : POST_STATUS_LABEL[p.status];
const TONE = { borrador: "gray", pendiente: "amber", aprobado: "sage", publicado: "dark" } as const;

/** Why an account cannot be chosen for a post, or "" when it can. */
function blocked(a: AccountView): string {
  if (a.mode === "none") return "No conectada";
  if (a.publish === "off") return "Sin permiso de publicación";
  if (a.publish === "n/a") return "No publica en esta cuenta";
  if (a.media === "video") return "Requiere video (esta publicación es una imagen)";
  return "";
}

export function PlannerView() {
  const s = useDash();
  const { accounts } = useAccounts();
  const [editing, setEditing] = useState<string>("");   // post id, or "new"
  if (!s) return <Loading />;
  const post = s.posts.find((p) => p.id === editing);
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-serif text-3xl">Planificador social</h1><p className="text-sm text-charcoal/70">Redacta, elige dónde irá cada publicación y apruébala antes de publicar.</p></div>
        <button type="button" className={btn} onClick={() => setEditing("new")} data-testid="post-new">Nueva publicación</button>
      </header>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
        <section aria-label="Publicaciones" className="space-y-3" data-testid="post-list">
          {s.posts.length === 0 && <p className={`${card} text-sm text-charcoal/70`}>Aún no hay publicaciones. Pulsa «Nueva publicación» para redactar la primera sobre un proyecto del portafolio.</p>}
          {s.posts.map((p) => (
            <article key={p.id} className={`${card} flex gap-4`} data-testid="post-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.imageUrl || "/assets/brand/brand-moodboard.jpg"} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><h2 className="font-medium">{p.title || "Sin título"}</h2><Pill tone={TONE[p.status]}>{postLabel(p)}</Pill>{p.demo && <DemoBadge>DEMO · publicación de ejemplo</DemoBadge>}</div>
                <p className="mt-1 line-clamp-2 text-sm text-charcoal/70">{p.caption}</p>
                <p className="mt-1 text-xs text-charcoal/50">Destinos: {p.targets.length ? p.targets.join(", ") : "ninguno"}{p.scheduledFor && ` · programada ${p.scheduledFor}`}</p>
                <button type="button" className="mt-2 text-sm underline" onClick={() => setEditing(p.id)} data-testid="post-open">Abrir</button>
              </div>
            </article>
          ))}
        </section>
        <div>{editing && <PostEditor key={editing} post={post} accounts={accounts ?? []} onClose={() => setEditing("")} onCreated={setEditing} />}</div>
      </div>
    </div>
  );
}

function PostEditor({ post, accounts, onClose, onCreated }: { post?: Post; accounts: AccountView[]; onClose: () => void; onCreated: (id: string) => void }) {
  const s = useDash()!;
  const workspace = useWorkspace();
  const [time,setTime] = useState("");
  const isBuffer = post?.targets.join() === "Instagram (Buffer)";
  const [projectId, setProjectId] = useState(post?.projectId ?? "");
  const [title, setTitle] = useState(post?.title ?? "");
  const [caption, setCaption] = useState(post?.caption ?? "");
  const [imageUrl, setImageUrl] = useState(post?.imageUrl ?? "");
  const [targets, setTargets] = useState<string[]>(post?.targets ?? []);
  const [when, setWhen] = useState(post?.scheduledFor ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const status = post?.status ?? "borrador";
  const locked = status !== "borrador";   // approving or publishing applies to the saved text: edit only from draft
  useEffect(() => { setMsg(""); }, [post?.status]);

  const pickProject = (id: string) => {
    setProjectId(id);
    const p = s.portfolio.find((x) => x.id === id);
    if (p) { setTitle(p.name.replace(/ \(proyecto de ejemplo\)/, "")); setImageUrl(p.image); if (!caption) setCaption(`${p.summary}\n\nArquitectura que equilibra estética, innovación y sostenibilidad.\n\n#AMBIENTAR #ArquitecturaSostenible #Panamá`); }
  };
  const limit = Math.min(...[2200, ...targets.map((t) => (t === "facebook" ? 5000 : t === "youtube" ? 5000 : 2200))]);
  const toggle = (id: string) => setTargets((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  const fields = { projectId, title, caption, imageUrl, targets, scheduledFor: when };
  const save = async (): Promise<string | undefined> => (post ? (await actions.savePost(fields, post.id), post.id) : actions.savePost(fields));
  const valid = (!targets.includes("Instagram (Buffer)") || (when && /^https:\/\//i.test(imageUrl))) && title.trim() && caption.trim() && caption.length <= limit;

  async function publish() {
    if (!post) return;
    setBusy(true); setMsg("");
    try {
      const r = await fetch(isBuffer ? "/api/dashboard/buffer/schedule" : "/api/dashboard/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: post.id, time }) });
      const j = (await r.json()) as { message?: string; results?: PostResult[]; state?: import("@/lib/dash/types").DashState; error?: string };
      if (isBuffer && r.ok && j.state) { applyServerState(j.state); setMsg(j.message || "Consulta la cola de Buffer."); return; }
      if (!r.ok || !j.results) { setMsg(`No se publicó: ${j.error ?? r.status}.`); return; }
      if (j.state) applyServerState(j.state);
      setMsg(j.results.map((x) => `${x.target}: ${x.detail}`).join(" · "));
    } catch { setMsg("No se pudo confirmar el resultado. Revisa el destino antes de reintentar."); } finally { setBusy(false); }
  }

  return (
    <section className={`${card} space-y-4`} aria-label="Editor de publicación" data-testid="post-editor">
      <div className="flex items-center justify-between"><h2 className="font-serif text-xl">{post ? "Publicación" : "Nueva publicación"}</h2><button type="button" className="text-sm underline" onClick={onClose}>Cerrar</button></div>
      <Field label="Proyecto del portafolio" hint={s.portfolio.length ? "Proyectos de ejemplo: se reemplazan por los reales de Cecilia." : "Aún no hay proyectos en el portafolio real: escribe el título y el enlace de la imagen."}>
        <select className={input} value={projectId} onChange={(e) => pickProject(e.target.value)} disabled={locked} data-testid="post-project"><option value="">Seleccionar…</option>{s.portfolio.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      </Field>
      {imageUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={imageUrl} alt="Vista previa" className="h-40 w-full rounded-lg object-cover" />}
      {imageUrl && s.portfolio.some((p) => p.image === imageUrl) && <p className="text-xs text-charcoal/60"><DemoBadge>DEMO</DemoBadge> Imagen de demostración, no es un proyecto real de Cecilia.</p>}
      <Field label="Imagen (enlace https público)" hint="Opcional si eliges un proyecto. Las plataformas reales necesitan un enlace público."><input className={input} value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} disabled={locked} placeholder="https://…" data-testid="post-image" /></Field>
      <Field label="Título interno"><input className={input} value={title} onChange={(e) => setTitle(e.target.value)} disabled={locked} data-testid="post-title" /></Field>
      <Field label="Texto de la publicación"><textarea className={`${input} min-h-36`} value={caption} onChange={(e) => setCaption(e.target.value)} disabled={locked} data-testid="post-caption" /></Field>
      <p className={`text-xs ${caption.length > limit ? "text-red-700" : "text-charcoal/50"}`}>{caption.length} / {limit} caracteres</p>

      <fieldset disabled={locked}>
        <legend className="mb-1 text-sm font-medium text-charcoal/80">¿Dónde se publicará?</legend>
        <ul className="space-y-1" data-testid="post-targets">
          {workspace === "real" && <li><label><input type="checkbox" checked={targets.includes("Instagram (Buffer)")} onChange={e => setTargets(e.target.checked ? ["Instagram (Buffer)"] : [])} /> Instagram de Ambientar vía Buffer</label></li>}
          {accounts.filter((a) => a.group === "social").map((a) => { const why = blocked(a); return (
            <li key={a.id} className="flex flex-wrap items-center gap-2 text-sm">
              <label className={`flex items-center gap-2 ${why ? "opacity-60" : ""}`}>
                <input type="checkbox" checked={targets.includes(a.id)} disabled={!!why || targets.includes("Instagram (Buffer)")} onChange={() => toggle(a.id)} data-testid={`target-${a.id}`} />
                {a.label}{a.account && ` · ${a.account.name}`}
              </label>
              {a.mode === "demo" && <DemoBadge>cuenta demo</DemoBadge>}
              {a.publish === "review" && <Pill tone="amber">Pendiente de aprobación de la plataforma</Pill>}
              {why && <span className="text-xs text-charcoal/50">{why}{a.mode === "none" && <> · <Link className="underline" href="/dashboard/cuentas">Conectar</Link></>}</span>}
            </li>); })}
        </ul>
      </fieldset>
      <Field label={targets.includes("Instagram (Buffer)") ? "Fecha para programar en Buffer" : "Fecha prevista (opcional)"}><input type="date" className={input} value={when} onChange={(e) => setWhen(e.target.value)} disabled={locked} data-testid="post-date" /></Field>

      <div className="flex flex-wrap items-center gap-3 border-t border-warmGray/40 pt-4">
        <Pill tone={TONE[status]}>{post ? postLabel(post) : POST_STATUS_LABEL[status]}</Pill>
        {!locked && <button type="button" className={btnGhost} disabled={!valid} onClick={async () => { const id = await save(); if (!post && id) onCreated(id); setMsg("Borrador guardado en el servidor."); }} data-testid="post-save">Guardar borrador</button>}
        {(status === "borrador") && <button type="button" className={btn} disabled={!valid} data-testid="post-request-approval" onClick={async () => { const id = await save(); if (!id) return; await actions.requestApproval(id); if (!post) onCreated(id); }}>Marcar para aprobación</button>}
        {status === "pendiente" && <>
          <button type="button" className={btn} onClick={() => void actions.approve(post!.id)} data-testid="post-approve">Aprobar</button>
          <button type="button" className={btnGhost} onClick={() => void actions.returnToDraft(post!.id)}>Devolver a borrador</button></>}
        {status === "aprobado" && <>
          {isBuffer && <Field label="Hora de publicación (Panamá)"><input type="time" value={time} onChange={e=>setTime(e.target.value)} /></Field>}
          <button type="button" className={btn} disabled={busy || post!.targets.length === 0 || (isBuffer && (!time || !post!.scheduledFor || post!.results.some(r=>r.target === "Reserva Buffer")))} onClick={publish} data-testid="post-publish">{busy ? "Publicando…" : isBuffer ? "Programar en Buffer" : "Publicar en destinos elegidos"}</button>
          <button type="button" className={btnGhost} onClick={() => void actions.returnToDraft(post!.id)}>Retirar aprobación</button></>}
        {post && status !== "publicado" && <button type="button" className="ml-auto text-sm text-red-700 underline" onClick={() => { if (window.confirm("¿Eliminar esta publicación?")) { void actions.deletePost(post.id); onClose(); } }}>Eliminar</button>}
      </div>
      {status === "aprobado" && post!.approvedAt && <p className="text-xs text-charcoal/60">Aprobada el {fmtDate(post!.approvedAt)}. Cualquier cambio de texto o destinos retira la aprobación.</p>}
      {status === "aprobado" && post!.targets.length === 0 && <p className="text-xs text-red-700">Elige al menos un destino antes de publicar (retira la aprobación para editar).</p>}
      {msg && <p role="status" className="text-sm text-olive" data-testid="post-msg">{msg}</p>}
      {post && post.results.length > 0 && (
        <ul className="space-y-1 text-xs" data-testid="post-results">{post.results.map((r, i) => <li key={i} className="rounded bg-parchment px-2 py-1">{r.ok ? "✓" : "✗"} {r.target} {r.mode === "demo" ? <DemoBadge>simulado</DemoBadge> : <strong>real</strong>} · {r.detail}{r.url && <> · <a className="underline" href={r.url} target="_blank" rel="noreferrer">ver</a></>}</li>)}</ul>
      )}
    </section>
  );
}
