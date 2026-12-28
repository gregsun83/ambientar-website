"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { actions, applyServerState, useDash, useMeta, useWorkspace } from "@/lib/dash/store";
import { useAccounts } from "@/lib/dash/accounts-client";
import { useBuffer } from "@/lib/dash/buffer-client";
import { bufferTarget, coverOf, fmtPanama, isVideo, mediaOf, panamaDate, panamaToday, serviceOf, suggestCaption, SERVICES, SERVICE_LABEL } from "@/lib/dash/publishing";
import { PROJECT_TYPES, type DashState, type Post, type PostResult } from "@/lib/dash/types";
import { Field, btn, btnGhost, card, input } from "./ui";

const STEPS = ["Foto", "Texto", "Vista previa", "Dónde", "Cuándo"] as const;
const SAMPLE = "/assets/brand/brand-moodboard.jpg";
const PRACTICE = "Instagram (práctica)";
const LIMIT = 2200;

/** Resize to Instagram-friendly JPEG (long side 1440, shape between 4:5 and 1.91:1, centre crop). */
async function toInstagramJpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let w = img.naturalWidth, h = img.naturalHeight;
    const ratio = Math.min(1.91, Math.max(0.8, w / h));
    if (w / h > ratio) w = Math.round(h * ratio); else h = Math.round(w / ratio);
    const k = Math.min(1, 1440 / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d")!.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("canvas"))), "image/jpeg", 0.85));
  } finally { URL.revokeObjectURL(url); }
}

export function PublishWizard({ post, practice, preferSchedule, onExit }: { post?: Post; practice: boolean; preferSchedule: boolean; onExit: (tab?: string) => void }) {
  const s = useDash()!;
  const ws = useWorkspace(), meta = useMeta();
  const { accounts } = useAccounts();
  const buffer = useBuffer();
  const [step, setStep] = useState(0);
  const [imageUrl, setImageUrl] = useState(post?.imageUrl ?? "");
  const [caption, setCaption] = useState(post?.caption ?? "");
  const [type, setType] = useState("");
  const [place, setPlace] = useState("");
  const [turn, setTurn] = useState(0);
  const [target, setTarget] = useState(practice ? PRACTICE : post?.targets[0] ?? "");
  const [mode, setMode] = useState<"now" | "later">(preferSchedule || post?.scheduledFor ? "later" : "now");
  const [date, setDate] = useState(post?.scheduledFor || panamaToday(Date.now() + 86_400_000));   // tomorrow: one thing less to fill in
  const [time, setTime] = useState("10:00");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [story, setStory] = useState(false);
  const [done, setDone] = useState<{ title: string; text: string; tab?: string } | null>(null);
  const [savedNote, setSavedNote] = useState("");
  const idRef = useRef(post?.id);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollIntoView({ block: "start" }); setSavedNote(""); }, [step]);

  // Where can it go? Real: Instagram through Buffer (plus any directly connected account). Demo: the simulated accounts.
  const direct = (accounts ?? []).filter((a) => a.group === "social" && a.mode !== "none" && a.publish === "available" && a.media !== "video")
    .map((a) => ({ id: a.id as string, label: `${a.label}${a.account ? ` · ${a.account.name}` : ""}`, demo: a.mode === "demo" }));
  const bufferReady = buffer.state === "connected";
  const options = practice ? [{ id: PRACTICE, label: "Instagram @ambientar_arquitectura (práctica)", demo: true }]
    : [...(bufferReady ? SERVICES.filter((k) => buffer.channels[k]?.automatic).map((k) => ({ id: bufferTarget(k), label: `${SERVICE_LABEL[k]} · ${buffer.channels[k].name}`, demo: false })) : []), ...direct];
  const chosen = options.find((o) => o.id === target) ?? (options.length === 1 ? options[0] : undefined);
  const media = mediaOf({ imageUrl }), service = serviceOf(chosen?.id);
  const canSchedule = practice || !!service || (ws === "demo" && !!chosen?.demo);
  const when = canSchedule ? mode : "now";
  const future = !!date && !!time && panamaDate(date, time).getTime() > Date.now();

  const title = caption.trim().split("\n")[0].slice(0, 60) || "Publicación";
  const fields = { title, caption, imageUrl, targets: chosen ? [chosen.id] : [], scheduledFor: when === "later" ? date : "" };

  async function upload(list?: FileList | null) {
    const files = Array.from(list ?? []).slice(0, 10);
    if (!files.length) return;
    setError("");
    if (files.some((f) => f.type.startsWith("video/"))) { setError("Los videos se preparan en «Crear contenido»."); return; }
    const urls: string[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setBusy(files.length > 1 ? `Preparando foto ${i + 1} de ${files.length}…` : "Preparando la foto…");
        const blob = await toInstagramJpeg(file);
        if (practice) { urls.push(URL.createObjectURL(blob)); continue; }   // practice: the photo never leaves this device
        const r = await fetch("/api/dashboard/media", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: blob });
        const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!r.ok || !j.url) { setError(j.error ?? "No se pudo subir la foto. Revisa tu internet e inténtalo de nuevo."); return; }
        urls.push(j.url);
      }
      setImageUrl(urls.join(" "));
    } catch { setError("No pudimos abrir esa foto. Prueba con otra (JPG o PNG)."); }
    finally { setBusy(""); }
  }

  /** Saves the text and photo as a draft. Returns the post id. */
  async function save(): Promise<string | undefined> {
    if (idRef.current && post?.status === "aprobado") await actions.returnToDraft(idRef.current);
    const id = await actions.savePost(fields, idRef.current);
    if (id) idRef.current = id;
    return id;
  }
  async function saveDraft() {
    setError(""); setBusy("Guardando…");
    const id = await save(); setBusy("");
    if (id) setSavedNote("Borrador guardado. Lo encuentras en Publicaciones › Borradores."); else setError("No se pudo guardar. Revisa tu internet.");
  }

  function scheduleInFiveMinutes() {
    const due = Math.ceil((Date.now() + 5 * 60_000) / 60_000) * 60_000;
    setMode("later");
    setDate(panamaToday(due));
    setTime(new Date(due - 5 * 3600_000).toISOString().slice(11, 16));
  }

  async function confirm() {
    if (!chosen) return;
    setError("");
    const whenText = when === "later" ? fmtPanama(panamaDate(date, time).toISOString()) : "";
    if (practice) { setDone({ title: "¡Práctica completada!", text: `Así de fácil. ${when === "later" ? `Habría quedado programada para el ${whenText}.` : "Se habría publicado ahora."} No se guardó ni se publicó nada.` }); return; }
    setBusy(when === "later" ? "Programando…" : "Publicando…");
    try {
      const id = await save();
      if (!id) { setError("No se pudo guardar. No se publicó nada."); return; }
      await actions.requestApproval(id);
      if (!meta.canApprove) { setDone({ title: "Enviada para aprobación", text: "Cecilia tiene que confirmarla antes de que salga.", tab: "borrador" }); return; }
      await actions.approve(id);
      if (service) {
        const r = await fetch("/api/dashboard/buffer/schedule", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: id, story, ...(when === "now" ? { now: true } : { time }) }) });
        const j = (await r.json().catch(() => ({}))) as { state?: DashState; message?: string; error?: string; ok?: boolean };
        if (j.state) applyServerState(j.state);
        if (!r.ok || !j.ok) { setError(`${j.error ?? j.message ?? "No se pudo publicar."} La guardamos en Publicaciones para que la revises.`); return; }
        setDone(when === "now" ? { title: `¡Enviada a ${SERVICE_LABEL[service]}!`, text: "Buffer la recibió. En unos minutos toca «Comprobar estado» para confirmar que salió.", tab: "programada" }
          : { title: "¡Programada!", text: `Saldrá el ${whenText} (hora de Panamá).`, tab: "programada" });
        return;
      }
      if (when === "later") { setDone({ title: "Programada (demostración)", text: `Quedó para el ${whenText}. Es un ejemplo: no saldrá nada a internet.`, tab: "programada" }); return; }
      const r = await fetch("/api/dashboard/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: id }) });
      const j = (await r.json().catch(() => ({}))) as { state?: DashState; results?: PostResult[] };
      if (j.state) applyServerState(j.state);
      const bad = j.results?.find((x) => !x.ok);
      if (!r.ok || !j.results || bad) { setError(`${bad?.detail ?? "No se pudo publicar."} La guardamos en Publicaciones.`); return; }
      setDone({ title: chosen.demo ? "Publicada (demostración)" : "¡Publicada!", text: chosen.demo ? "Fue una simulación: no salió nada a internet." : "Ya está en tu perfil.", tab: "publicada" });
    } catch { setError("No pudimos confirmar el resultado. Antes de volver a intentarlo, revisa Instagram o Buffer para no publicar dos veces."); }
    finally { setBusy(""); }
  }

  const ready = [!!imageUrl, !!caption.trim() && caption.length <= LIMIT, true, !!chosen, !!chosen && (when === "now" || future)];
  const photo = media.length > 0 && <div className={media.length > 1 ? "flex snap-x gap-2 overflow-x-auto" : ""}>{media.map((m) => isVideo(m)
    ? <video key={m} src={m} poster={coverOf(m)} controls playsInline className="max-h-96 w-full rounded-xl bg-parchment" />
    : /* eslint-disable-next-line @next/next/no-img-element */ <img key={m} src={m} alt="Foto elegida" className={`max-h-80 rounded-xl bg-parchment object-contain ${media.length > 1 ? "w-56 shrink-0 snap-start" : "w-full"}`} />)}</div>;

  if (done) return (
    <section className={`${card} mx-auto max-w-xl space-y-4 text-center`} data-testid="wiz-done" data-tour="wiz-done">
      <p aria-hidden className="text-5xl text-olive">✓</p>
      <h2 className="font-serif text-2xl">{done.title}</h2>
      <p className="text-charcoal/80">{done.text}</p>
      <button type="button" className={`${btn} w-full`} onClick={() => onExit(done.tab)} data-testid="wiz-finish">{practice ? "Terminar práctica" : "Ver mis publicaciones"}</button>
    </section>
  );

  return (
    <section ref={top} className="mx-auto max-w-xl scroll-mt-20 space-y-4" data-testid="wizard" data-step={step}>
      {practice && <p className="rounded-xl bg-sage/25 px-4 py-3 text-sm font-medium" data-testid="practice-banner">Modo de práctica: puedes tocar todo. No se guarda ni se publica nada.</p>}
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-serif text-2xl">Nueva publicación</h1>
        <button type="button" className="min-h-10 text-sm underline" onClick={() => onExit()}>Salir</button>
      </div>
      <ol className="flex gap-1" aria-label={`Paso ${step + 1} de ${STEPS.length}: ${STEPS[step]}`}>
        {STEPS.map((n, i) => <li key={n} className="flex-1"><button type="button" disabled={i > step} onClick={() => setStep(i)} className="w-full text-left">
          <span className={`block h-1.5 rounded-full ${i <= step ? "bg-olive" : "bg-lightGray"}`} />
          <span className={`mt-1 block truncate text-[11px] ${i === step ? "font-semibold" : "text-charcoal/50"}`}>{n}</span></button></li>)}
      </ol>

      <div className={`${card} space-y-4`}>
        {step === 0 && <div className="space-y-3" data-tour="wiz-photo">
          <h2 className="font-serif text-xl">1. Elige fotos</h2>
          {photo}
          <label className={`${imageUrl ? btnGhost : btn} w-full cursor-pointer`}>{imageUrl ? "Cambiar las fotos" : "Subir fotos desde mi teléfono o computadora"}
            <input type="file" accept="image/*" multiple className="sr-only" data-testid="wiz-file" onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} /></label>
          {(practice || ws === "demo") && <button type="button" className={`${btnGhost} w-full`} onClick={() => setImageUrl(s.portfolio[0]?.image ?? SAMPLE)} data-testid="wiz-sample">Usar una foto de ejemplo</button>}
          <p className="text-sm text-charcoal/60">Puedes elegir hasta 10 fotos para un carrusel. Para videos usa <Link className="underline" href="/dashboard/estudio">Crear contenido</Link>.</p>
          {!practice && <details className="text-sm"><summary className="cursor-pointer text-charcoal/60">Tengo un enlace a la foto</summary>
            <input className={`${input} mt-2`} value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://…" aria-label="Enlace de la foto" data-testid="wiz-link" /></details>}
        </div>}

        {step === 1 && <div className="space-y-3" data-tour="wiz-caption">
          <h2 className="font-serif text-xl">2. Escribe el texto</h2>
          <button type="button" className={`${btnGhost} w-full`} onClick={() => { setCaption(suggestCaption(type, place, turn)); setTurn((t) => t + 1); }} data-testid="wiz-suggest">{turn ? "Sugerir otro texto" : "Sugerirme un texto"}</button>
          <textarea className={`${input} min-h-36`} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Escribe aquí, o toca «Sugerirme un texto»" aria-label="Texto de la publicación" data-testid="wiz-text" />
          {caption.length > LIMIT && <p role="alert" className="text-sm text-red-700">Es muy largo: quita {caption.length - LIMIT} letras.</p>}
          <details className="rounded-xl bg-parchment p-3 text-sm" data-testid="wiz-personalize">
            <summary className="cursor-pointer font-medium">Ajustar la sugerencia (tipo y lugar)</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <select className={input} value={type} onChange={(e) => setType(e.target.value)} aria-label="Tipo de proyecto" data-testid="wiz-type"><option value="">Tipo de proyecto</option>{PROJECT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
              <input className={input} value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Lugar" aria-label="Lugar" data-testid="wiz-place" />
            </div>
            <p className="mt-2 text-xs text-charcoal/60">Después toca otra vez el botón de sugerir. Cambia el texto como quieras.</p>
          </details>
        </div>}

        {step === 2 && <div className="space-y-3" data-tour="wiz-preview">
          <h2 className="font-serif text-xl">3. Así se verá</h2>
          <article className="overflow-hidden rounded-xl border border-warmGray/50" data-testid="wiz-preview">
            <p className="px-3 py-2 text-sm font-semibold">ambientar_arquitectura</p>
            {photo}
            <p className="whitespace-pre-wrap break-words px-3 py-3 text-sm"><span className="font-semibold">ambientar_arquitectura</span> {caption}</p>
          </article>
        </div>}

        {step === 3 && <div className="space-y-3" data-tour="wiz-where">
          <h2 className="font-serif text-xl">4. ¿Dónde se publica?</h2>
          {options.map((o) => <label key={o.id} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-3 ${chosen?.id === o.id ? "border-olive bg-sage/15" : "border-warmGray/50"}`}>
            <input type="radio" name="dest" className="h-5 w-5 accent-olive" checked={chosen?.id === o.id} onChange={() => setTarget(o.id)} data-testid="wiz-dest" />
            <span className="font-medium">{o.label}{o.demo && !practice && <span className="block text-xs font-normal text-charcoal/60">Cuenta de demostración: no publica de verdad</span>}</span></label>)}
          {service === "instagram" && media.length === 1 && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-olive" checked={story} onChange={(e) => setStory(e.target.checked)} />Publicar como historia</label>}
          {!practice && !bufferReady && ws === "real" && <Disconnected state={buffer.state} />}
          {!options.length && ws === "demo" && <p className="rounded-xl bg-amber-100 p-4 text-sm" data-testid="wiz-nodest">En la demostración todavía no hay ninguna cuenta conectada. <Link className="underline" href="/dashboard/cuentas">Conectar una cuenta de demostración</Link>. Primero guarda el borrador para no perderlo.</p>}
        </div>}

        {step === 4 && <div className="space-y-4" data-tour="wiz-when">
          <h2 className="font-serif text-xl">5. ¿Cuándo?</h2>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Cuándo publicar">
            {([["now", "Ahora"], ["later", "Programar para después"]] as const).map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={when === id} disabled={id === "later" && !canSchedule} onClick={() => setMode(id)} data-testid={`wiz-${id}`}
              className={`min-h-14 rounded-xl border-2 px-3 text-sm font-medium disabled:opacity-40 ${when === id ? "border-olive bg-sage/15" : "border-warmGray/50"}`}>{label}</button>)}
          </div>
          {!canSchedule && <p className="text-sm text-charcoal/60">Esta cuenta solo permite publicar ahora.</p>}
          {canSchedule && <button type="button" className={btnGhost} onClick={scheduleInFiveMinutes}>En 5 minutos</button>}
          {when === "later" && <div className="grid grid-cols-2 gap-2">
            <Field label="Día"><input type="date" min={panamaToday()} className={input} value={date} onChange={(e) => setDate(e.target.value)} data-testid="wiz-date" /></Field>
            <Field label="Hora (Panamá)"><input type="time" className={input} value={time} onChange={(e) => setTime(e.target.value)} data-testid="wiz-time" /></Field>
            {date && !future && <p role="alert" className="col-span-2 text-sm text-red-700">Elige un momento que todavía no haya pasado.</p>}
          </div>}
          <div className="flex gap-3 rounded-xl bg-parchment p-3 text-sm" data-testid="wiz-summary">
            {media[0] && !isVideo(media[0]) && /* eslint-disable-next-line @next/next/no-img-element */ <img src={media[0]} alt="" className="h-16 w-16 rounded-lg object-cover" />}
            <p className="min-w-0"><strong>{chosen?.label ?? "Falta elegir dónde"}</strong><br />{when === "now" ? "Se publica ahora" : future ? fmtPanama(panamaDate(date, time).toISOString()) : "Falta elegir día y hora"}<br /><span className="block truncate text-charcoal/60">{title}</span></p>
          </div>
          {meta.canApprove && <p className="text-sm text-charcoal/70">Al tocar el botón apruebas esta publicación tal como la ves.</p>}
        </div>}

        {busy && step !== 4 && <p role="status" className="text-sm text-olive">{busy}</p>}
        {error && <p role="alert" className="rounded-xl bg-red-100 p-3 text-sm text-red-800" data-testid="wiz-error">{error}</p>}
        {savedNote && <p role="status" className="text-sm text-olive" data-testid="wiz-saved">{savedNote}</p>}

        {/* pinned above the bottom bar (and above the tutorial card) so "Siguiente" is always in reach */}
        <div className="sticky z-10 -mx-5 -mb-5 flex flex-wrap gap-2 rounded-b-2xl border-t border-warmGray/40 bg-white px-5 py-3 md:static" style={{ bottom: "calc(4rem + var(--tour-h, 0px))" }}>
          {step === 4 && <button type="button" className={`${btn} w-full !min-h-14 text-base`} disabled={!ready[4] || !ready[0] || !ready[1] || !!busy} onClick={confirm} data-testid="wiz-confirm">
            {busy || (!meta.canApprove ? "Enviar para aprobación" : when === "now" ? "Sí, publicar ahora" : "Sí, programar")}</button>}
          {step > 0 && <button type="button" className={btnGhost} onClick={() => setStep(step - 1)}>Atrás</button>}
          {!practice && (!!imageUrl || !!caption) && <button type="button" className="min-h-10 px-2 text-sm underline" disabled={!!busy} onClick={saveDraft} data-testid="wiz-draft">Guardar borrador</button>}
          {step < 4 && <button type="button" className={`${btn} ml-auto`} disabled={!ready[step] || !!busy} onClick={() => setStep(step + 1)} data-testid="wiz-next">Siguiente</button>}
        </div>
      </div>
    </section>
  );
}

export function Disconnected({ state }: { state: string }) {
  const why = state === "manual" ? "Tu Instagram está conectado como perfil personal, así que no se puede publicar automáticamente."
    : state === "error" ? "No pudimos comprobar la conexión con Instagram."
    : state === "loading" ? "Comprobando la conexión…" : "Instagram todavía no está conectado.";
  return (
    <div className="space-y-2 rounded-xl bg-amber-100 p-4 text-sm" data-testid="disconnected">
      <p className="font-semibold">{why}</p>
      {state !== "loading" && <>
        <p>No pierdes nada: puedes preparar borradores y publicarlos cuando esté conectado.</p>
        <Link className={btn} href="/dashboard/cuentas">Ver cómo conectarlo</Link>
      </>}
    </div>
  );
}
