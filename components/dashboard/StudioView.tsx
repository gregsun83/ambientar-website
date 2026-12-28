"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { actions } from "@/lib/dash/store";
import { bufferTarget, withCover, SERVICES, SERVICE_LABEL, type Service } from "@/lib/dash/publishing";
import { PROJECT_TYPES } from "@/lib/dash/types";
import { studioPost, uploadFile, useStudio, type Job, type Piece, type StudioState } from "@/lib/studio/client";
import { Field, Loading, Pill, btn, btnGhost, card, input } from "./ui";
import { StrategyView } from "./StrategyView";
import { BrandView } from "./BrandView";
import { MaquetaFields, MAQUETA_CAPTION, defaultMaqueta, type Landscape } from "./MaquetaFields";
import { cleanMaqueta, MAQUETA_TEMPLATE } from "@/lib/maqueta.mjs";
import brand from "@/lib/brand/ambientar.json";

type Mode = "reel" | "carousel" | "captions" | "campaign";
const MODES: { id: Mode; title: string; text: string }[] = [
  { id: "reel", title: "Video vertical", text: "Reel, historia o TikTok con tus fotos y videos" },
  { id: "carousel", title: "Carrusel", text: "Varias imágenes con tu marca" },
  { id: "captions", title: "Textos", text: "Para cada red, en español o inglés" },
  { id: "campaign", title: "Campaña", text: "Ideas y fechas para varias semanas" },
];
const KIND: Record<string, string> = { reel: "Video", carousel: "Carrusel", captions: "Textos", campaign: "Campaña", enhance: "Foto mejorada" };
const FORMATS = [["9:16", "Vertical (Reel, TikTok, historia)"], ["4:5", "Publicación vertical"], ["1:1", "Cuadrado"], ["16:9", "Horizontal"]] as const;

export function StudioView() {
  const { state, reload } = useStudio();
  const q = useSearchParams(), router = useRouter();
  const mode = MODES.find((m) => m.id === q.get("tipo"))?.id;
  if (!state) return <Loading />;
  return (
    <div className="space-y-5">
      <header className="rounded-2xl border border-warmGray/50 p-5" style={{ backgroundColor: brand.palette[3].hex }}>
        <p className="mb-1 text-xs font-medium tracking-[0.25em] text-forest">AMBIENTAR · ESTUDIO</p>
        <h1 className="font-display text-3xl">Crear contenido</h1>
        <p className="text-charcoal/70">Tus fotos y tus palabras; el equipo de la oficina arma las piezas.</p>
      </header>
      {state.error && <p role="alert" className="rounded-xl bg-amber-100 p-4 text-sm" data-testid="studio-error">{state.error}</p>}
      {state.installed && !state.error && !state.worker?.online && <p className="rounded-xl bg-amber-100 p-4 text-sm" data-testid="worker-offline">
        <strong>El equipo que prepara el contenido está apagado.</strong> Puedes pedir lo que quieras: queda en espera y se hace solo cuando se encienda.</p>}
      <BrandView />
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-tour="studio-modes">
        {MODES.map((m) => <li key={m.id}><button type="button" onClick={() => router.push(`/dashboard/estudio?tipo=${m.id}`)} data-testid={`studio-${m.id}`} aria-pressed={mode === m.id}
          className={`flex h-full min-h-28 w-full flex-col rounded-2xl border p-4 text-left ${mode === m.id ? "border-charcoal bg-charcoal text-offwhite" : "border-warmGray/50 bg-white hover:border-olive"}`}>
          <span className="font-serif text-lg leading-tight">{m.title}</span><span className={`mt-1 text-sm ${mode === m.id ? "text-offwhite/70" : "text-charcoal/60"}`}>{m.text}</span></button></li>)}
      </ul>
      {mode && <Request key={mode} mode={mode} state={state} reload={reload} />}
      <details className={card}><summary className="cursor-pointer font-medium">Ideas y horarios de prueba</summary><div className="mt-4"><StrategyView /></div></details>
      <section className="space-y-3" data-testid="job-list" data-tour="studio-jobs">
        <h2 className="font-serif text-xl">Tus pedidos</h2>
        {!state.jobs.length && <p className={`${card} text-charcoal/70`}>Aquí aparece lo que pidas, con su avance y el resultado para revisar.</p>}
        {state.jobs.map((j) => <JobCard key={j.id} job={j} reload={reload} />)}
      </section>
    </div>
  );
}

function Request({ mode, state, reload }: { mode: Mode; state: StudioState; reload: () => Promise<void> }) {
  const visual = mode === "reel" || mode === "carousel";
  const [maqueta, setMaqueta] = useState(false), [landscape, setLandscape] = useState<Landscape>("selva");
  const [texts, setTexts] = useState(defaultMaqueta), [narrate, setNarrate] = useState(false);
  const isMaqueta = mode === "reel" && maqueta;
  const [files, setFiles] = useState<string[]>([]);
  const [project, setProject] = useState(""), [title, setTitle] = useState(""), [brief, setBrief] = useState("");
  const [format, setFormat] = useState(mode === "carousel" ? "4:5" : "9:16");
  const [template, setTemplate] = useState("editorial"), [slideTexts, setSlideTexts] = useState(""), [slideBrief, setSlideBrief] = useState("");
  const [cta, setCta] = useState(""), [narration, setNarration] = useState("");
  const [music, setMusic] = useState(true), [beforeAfter, setBeforeAfter] = useState(false), [conceptual, setConceptual] = useState(false), [enhance, setEnhance] = useState(false);
  const [type, setType] = useState(""), [place, setPlace] = useState(""), [audience, setAudience] = useState(""), [goal, setGoal] = useState(""), [tone, setTone] = useState("");
  const [platforms, setPlatforms] = useState<Service[]>(["instagram"]), [lang, setLang] = useState("es");
  const [count, setCount] = useState(4), [startDate, setStartDate] = useState("");
  const [busy, setBusy] = useState(""), [error, setError] = useState(""), [sent, setSent] = useState(false);
  const projects = Array.from(new Set(state.jobs.map((j) => j.input.project).filter(Boolean))) as string[];
  const mine = state.files.filter((f) => !f.public && (mode !== "carousel" || f.mime.startsWith("image/")));

  async function add(list: FileList | null) {
    const picked = Array.from(list ?? []).slice(0, 20 - files.length);
    setError("");
    try {
      for (let i = 0; i < picked.length; i++) {
        setBusy(`Subiendo ${i + 1} de ${picked.length}…`);
        const id = await uploadFile(picked[i], (f) => setBusy(`Subiendo ${i + 1} de ${picked.length} · ${Math.round(f * 100)}%`));
        setFiles((v) => [...v, id]);
        await reload();
      }
    } catch (e) { setError(e instanceof Error && e.message.includes(" ") ? e.message : "No pudimos abrir ese archivo. Prueba con JPG, PNG o MP4."); }
    finally { setBusy(""); }
  }
  async function send() {
    setBusy("Enviando…"); setError("");
    const common = { project, title };
    const payload = isMaqueta ? { project, template: MAQUETA_TEMPLATE, landscape, narrate, ...texts[landscape] } : visual ? { ...common, files, format, template, ...(mode === "carousel" ? { slideTexts, slideBrief } : {}), cta, beforeAfter, conceptual, enhance, ...(mode === "reel" ? { narration, music } : {}) }
      : { ...common, brief, type, place, audience, goal, tone, platforms, lang, ...(mode === "campaign" ? { count, startDate } : {}) };
    try {
      if (isMaqueta) cleanMaqueta(payload);   // same check as the server, with a message that names the scene
      await studioPost({ op: "job_new", kind: mode, input: payload }); setSent(true); await reload();
    }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }
  const ready = isMaqueta ? true : visual ? files.length > 0 : brief.trim().length > 10 && platforms.length > 0;

  if (sent) return <section className={`${card} space-y-3`} data-testid="studio-sent">
    <p className="font-serif text-xl">¡Pedido recibido!</p>
    <p className="text-sm text-charcoal/70">{visual ? "Un video suele tardar unos minutos." : "Escribir los textos puede tardar entre 3 y 10 minutos."} Puedes cerrar la página: el resultado te espera abajo.</p>
    <button type="button" className={btnGhost} onClick={() => setSent(false)}>Pedir otra variación</button>
  </section>;

  return (
    <section className={`${card} space-y-4`} data-testid="studio-form">
      {mode === "reel" && <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de video">
        {([[false, "Con mis fotos y videos"], [true, "Maqueta de ecoturismo"]] as const).map(([v, label]) => <button key={label} type="button" aria-pressed={maqueta === v} onClick={() => setMaqueta(v)} data-testid={v ? "reel-maqueta" : "reel-fotos"}
          className={`min-h-14 rounded-xl border-2 px-3 text-sm font-medium ${maqueta === v ? "border-olive bg-sage/15" : "border-warmGray/50"}`}>{label}</button>)}
      </div>}
      {isMaqueta && <MaquetaFields landscape={landscape} setLandscape={setLandscape} text={texts[landscape]} setText={(t) => setTexts((all) => ({ ...all, [landscape]: t }))} narrate={narrate} setNarrate={setNarrate} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Proyecto"><input className={input} list="studio-projects" value={project} onChange={(e) => setProject(e.target.value)} placeholder="Ej.: Casa Boquete" data-testid="studio-project" />
          <datalist id="studio-projects">{projects.map((p) => <option key={p} value={p} />)}</datalist></Field>
        {visual && !isMaqueta && <Field label="Título que se verá"><input className={input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Ej.: Una casa que respira" data-testid="studio-title" /></Field>}
      </div>

      {visual && !isMaqueta && <>
        <div className="space-y-2">
          <label className={`${btn} w-full cursor-pointer`}>{busy || (mode === "reel" ? "Subir fotos y videos" : "Subir fotos")}
            <input type="file" className="sr-only" multiple accept={mode === "reel" ? "image/*,video/mp4,video/quicktime" : "image/*"} disabled={!!busy} data-testid="studio-file" onChange={(e) => { void add(e.target.files); e.target.value = ""; }} /></label>
          {mine.length > 0 && <>
            <p className="text-sm text-charcoal/70">Toca los que quieres usar, en el orden en que deben salir ({files.length} elegidos).</p>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {mine.slice(0, 30).map((f) => { const n = files.indexOf(f.id); return <li key={f.id} className="relative">
                <button type="button" aria-pressed={n >= 0} onClick={() => setFiles((v) => (n >= 0 ? v.filter((x) => x !== f.id) : [...v, f.id]))} data-testid="studio-pick"
                  className={`block aspect-square w-full overflow-hidden rounded-lg border-4 ${n >= 0 ? "border-olive" : "border-transparent opacity-70"}`}>
                  {f.mime.startsWith("video/") ? <video src={`/api/studio?file=${f.id}`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                    : /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/studio?file=${f.id}`} alt={f.name} className="h-full w-full object-cover" />}
                </button>
                {n >= 0 && <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-olive px-2 text-xs font-bold text-white">{n + 1}</span>}
                <button type="button" className="text-xs text-charcoal/50 underline" onClick={async () => { if (window.confirm("¿Borrar este archivo?")) { await studioPost({ op: "file_delete", id: f.id }); setFiles((v) => v.filter((x) => x !== f.id)); await reload(); } }}>Borrar</button>
              </li>; })}
            </ul>
          </>}
        </div>
        <Field label="Plantilla de Ambientar" hint="La plantilla define el estilo de los títulos. Puedes usar tus propias fotos.">
          <select className={input} value={template} onChange={e => setTemplate(e.target.value)}>
            {brand.templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
        {mode === "carousel" && <Field label="Idea para el carrusel (opcional)" hint="Ej.: ¿Qué es un análisis integral de proyectos? Si dejas vacíos los textos de abajo, el estudio propone una frase por imagen.">
          <textarea className={`${input} min-h-20`} value={slideBrief} maxLength={1000} onChange={e => setSlideBrief(e.target.value)} />
        </Field>}
        {mode === "carousel" && <Field label="Texto de cada imagen (opcional)" hint="Escribe una línea por foto, en el mismo orden. Revisa el resultado antes de publicar.">
          <textarea className={`${input} min-h-24`} value={slideTexts} maxLength={1200} onChange={e => setSlideTexts(e.target.value)} placeholder={"¿Qué es un análisis integral?\nRevisamos el terreno y sus condiciones"} />
        </Field>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Forma"><select className={input} value={format} onChange={(e) => setFormat(e.target.value)} data-testid="studio-format">{FORMATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Mensaje final"><input className={input} value={cta} onChange={(e) => setCta(e.target.value)} maxLength={60} placeholder="Escríbenos para una consulta" /></Field>
        </div>
        {mode === "reel" && <Field label="Narración en voz (opcional)" hint="Se lee con una voz en español y aparece como subtítulos."><textarea className={`${input} min-h-20`} value={narration} onChange={(e) => setNarration(e.target.value)} maxLength={600} data-testid="studio-narration" /></Field>}
        <div className="space-y-2 text-sm">
          {mode === "reel" && <Check on={music} set={setMusic}>Música suave (original, sin derechos de terceros)</Check>}
          <Check on={beforeAfter} set={setBeforeAfter}>Antes y después (la primera es el antes, la última el después)</Check>
          <Check on={conceptual} set={setConceptual}>Son renders o ideas, no una obra terminada (se indica en la imagen)</Check>
          <Check on={enhance} set={setEnhance}>Mejorar fotos pequeñas</Check>
        </div>
      </>}

      {!visual && <>
        <Field label={mode === "campaign" ? "¿Sobre qué es la campaña?" : "Cuenta el proyecto o la idea"} hint="Solo usamos lo que escribas aquí. No pongas nombres, teléfonos ni datos de clientes.">
          <textarea className={`${input} min-h-28`} value={brief} onChange={(e) => setBrief(e.target.value)} maxLength={1500} data-testid="studio-brief" /></Field>
        <fieldset className="text-sm"><legend className="mb-1 font-medium">Redes</legend><div className="flex flex-wrap gap-2">
          {SERVICES.map((s) => <label key={s} className={`flex min-h-11 items-center gap-2 rounded-full border px-4 ${platforms.includes(s) ? "border-olive bg-sage/15" : "border-warmGray/50"}`}>
            <input type="checkbox" className="accent-olive" checked={platforms.includes(s)} onChange={(e) => setPlatforms((v) => (e.target.checked ? [...v, s] : v.filter((x) => x !== s)))} />{SERVICE_LABEL[s]}</label>)}
        </div></fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Idioma"><select className={input} value={lang} onChange={(e) => setLang(e.target.value)}><option value="es">Español</option><option value="en">Inglés</option>{mode === "captions" && <option value="both">Los dos</option>}</select></Field>
          {mode === "campaign" && <Field label="Cuántas publicaciones"><select className={input} value={count} onChange={(e) => setCount(Number(e.target.value))}>{[4, 8, 12].map((n) => <option key={n} value={n}>{n}</option>)}</select></Field>}
          {mode === "campaign" && <Field label="Empezar el"><input type="date" className={input} value={startDate} onChange={(e) => setStartDate(e.target.value)} /></Field>}
        </div>
        <details className="rounded-xl bg-parchment p-3 text-sm"><summary className="cursor-pointer font-medium">Más detalles (opcional)</summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <select className={input} value={type} onChange={(e) => setType(e.target.value)} aria-label="Tipo de proyecto"><option value="">Tipo de proyecto</option>{PROJECT_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            <input className={input} value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Lugar" aria-label="Lugar" />
            <input className={input} value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="A quién le hablas" aria-label="Público" />
            <input className={input} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Qué quieres lograr" aria-label="Objetivo" />
            <input className={input} value={tone} onChange={(e) => setTone(e.target.value)} placeholder="Tono (ej.: cercano)" aria-label="Tono" />
          </div></details>
      </>}

      {error && <p role="alert" className="rounded-xl bg-red-100 p-3 text-sm text-red-800">{error}</p>}
      <button type="button" className={`${btn} w-full !min-h-14 text-base`} disabled={!ready || !!busy || !state.installed} onClick={send} data-testid="studio-send">{busy || (mode === "reel" ? (isMaqueta ? "Crear maqueta" : "Crear video") : mode === "carousel" ? "Crear carrusel" : mode === "captions" ? "Escribir textos" : "Proponer campaña")}</button>
    </section>
  );
}

function Check({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: React.ReactNode }) {
  return <label className="flex min-h-9 items-center gap-3"><input type="checkbox" className="h-5 w-5 shrink-0 accent-olive" checked={on} onChange={(e) => set(e.target.checked)} />{children}</label>;
}

const STATUS = { queued: ["En espera", "amber"], running: ["Preparando", "sage"], done: ["Listo para revisar", "dark"], failed: ["No se pudo", "red"], cancelled: ["Cancelado", "gray"] } as const;
const fullText = (p: Piece) => [p.hook, p.caption, p.cta, p.hashtags?.join(" ")].filter(Boolean).join("\n\n");

function JobCard({ job, reload }: { job: Job; reload: () => Promise<void> }) {
  const router = useRouter();
  const [label, tone] = STATUS[job.status];
  const files = job.output?.files ?? [], pieces = job.output?.pieces ?? [];
  const video = files.find((f) => f.role === "video"), cover = files.find((f) => f.role === "cover"), slides = files.filter((f) => f.role === "slide");
  const [texts, setTexts] = useState<Record<number, string>>({});
  const landscape = job.input.template === MAQUETA_TEMPLATE ? job.input.landscape : undefined;
  const [caption, setCaption] = useState(landscape ? MAQUETA_CAPTION[landscape] : "");
  const [draftId, setDraftId] = useState("");
  const [saving, setSaving] = useState(false);
  const [net, setNet] = useState<Service>("instagram");
  const [note, setNote] = useState("");
  const act = async (op: string) => { await studioPost({ op, id: job.id }); await reload(); };

  /** Saves the piece as a private draft: nothing is sent anywhere until Cecilia approves it. */
  async function saveMedia() {
    if (draftId) return draftId;
    setSaving(true);
    const id = await actions.savePost({ title: job.input.title || job.input.project || "Publicación", caption: caption || job.input.title || "", imageUrl: video ? withCover(video.url, cover?.url) : slides.slice(0, 10).map((f) => f.url).join(" "), targets: [bufferTarget(net)] });
    setSaving(false);
    if (id) setDraftId(id); else setNote("No se pudo crear la publicación.");
    return id;
  }
  async function publishMedia() {
    const id = await saveMedia();
    if (id) router.push(`/dashboard/social?editar=${id}`);
  }
  async function draft(p: Piece, i: number) {
    const text = texts[i] ?? fullText(p);
    return actions.savePost({ title: p.title || p.theme || text.split("\n")[0].slice(0, 60), caption: text, imageUrl: "", targets: [bufferTarget(p.platform as Service)], scheduledFor: p.date ?? "" });
  }

  return (
    <article className={`${card} space-y-3 !p-4`} data-testid="job-card" data-status={job.status} data-kind={job.kind}>
      <div className="flex flex-wrap items-center gap-2"><Pill tone={tone}>{label}</Pill><span className="font-medium">{KIND[job.kind]}{job.input.project ? ` · ${job.input.project}` : ""}</span></div>
      {(job.status === "queued" || job.status === "running") && <>
        <div className="h-2 overflow-hidden rounded-full bg-lightGray" role="progressbar" aria-valuenow={job.progress} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-olive transition-all" style={{ width: `${job.progress}%` }} /></div>
        <p className="text-sm text-charcoal/70">{job.message || "En la fila. Empieza cuando el equipo esté libre."}</p>
        <button type="button" className="min-h-10 text-sm underline" onClick={() => act("job_cancel")}>Cancelar</button>
      </>}
      {(job.status === "failed" || job.status === "cancelled") && <>
        {job.message && <p className="text-sm text-red-800">{job.message}</p>}
        <button type="button" className={btnGhost} onClick={() => act("job_retry")} data-testid="job-retry">Volver a intentar</button>
      </>}
      {video && <video src={video.url} poster={cover?.url} controls playsInline preload="none" className="max-h-[70vh] w-full rounded-xl bg-black" data-testid="job-video" />}
      {slides.length > 0 && <div className="flex snap-x gap-2 overflow-x-auto" data-testid="job-slides">{slides.map((s) => <a key={s.id} href={s.url} target="_blank" rel="noreferrer" className="shrink-0 snap-start">
        {/* eslint-disable-next-line @next/next/no-img-element */}<img src={s.url} alt={s.name} className="h-56 rounded-lg" /></a>)}</div>}
      {files.length > 0 && <>
        <div className="flex flex-wrap gap-x-4 text-sm">{[...(video ? [video] : []), ...(cover ? [cover] : []), ...slides].map((f) => <a key={f.id} href={f.url} download={f.name} className="inline-flex min-h-10 items-center underline">Descargar {f.name}</a>)}</div>
        <textarea className={`${input} min-h-20`} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Texto de la publicación (puedes pegar uno de «Textos»)" aria-label="Texto para publicar" />
        <div className="flex flex-col gap-2 sm:flex-row">
          <select className={input} value={net} onChange={(e) => setNet(e.target.value as Service)} aria-label="Red">{SERVICES.filter((s) => s !== "youtube" || video).map((s) => <option key={s} value={s}>{SERVICE_LABEL[s]}</option>)}</select>
          <button type="button" className={`${btnGhost} shrink-0`} disabled={saving || !!draftId} onClick={saveMedia} data-testid="job-draft">{draftId ? "✓ Guardado en Borradores" : "Guardar borrador privado"}</button>
          <button type="button" className={`${btn} shrink-0`} disabled={saving} onClick={publishMedia} data-testid="job-publish">Revisar y publicar</button>
        </div>
      </>}
      {pieces.map((p, i) => <div key={i} className="space-y-2 rounded-xl bg-parchment p-3" data-testid="job-piece">
        <p className="text-sm font-semibold">{SERVICE_LABEL[p.platform as Service] ?? p.platform} · {p.lang === "en" ? "Inglés" : "Español"}{p.date ? ` · ${p.date}` : ""}{p.format ? ` · ${p.format}` : ""}</p>
        {p.theme && <p className="text-sm text-charcoal/70">{p.theme}</p>}
        <textarea className={`${input} min-h-32`} value={texts[i] ?? fullText(p)} onChange={(e) => setTexts((v) => ({ ...v, [i]: e.target.value }))} aria-label="Texto propuesto" />
        {p.script && <p className="text-sm text-charcoal/70"><strong>Guion para narrar:</strong> {p.script}</p>}
        <button type="button" className="min-h-10 text-sm font-semibold underline" onClick={async () => setNote((await draft(p, i)) ? "Guardado en Borradores. Agrégale la foto allí." : "No se pudo guardar.")}>Guardar como borrador</button>
      </div>)}
      {job.kind === "campaign" && pieces.length > 0 && <button type="button" className={`${btn} w-full`} onClick={async () => { for (let i = 0; i < pieces.length; i++) await draft(pieces[i], i); setNote(`${pieces.length} borradores guardados con su fecha. Míralos en el calendario.`); }}>Poner toda la campaña en el calendario</button>}
      {pieces.length > 0 && <p className="text-xs text-charcoal/60">Lo escribió la inteligencia artificial de la oficina: léelo antes de publicar, puede exagerar o equivocarse.</p>}
      {job.output?.engine?.note && <p role="status" className="rounded-xl bg-amber-100 p-3 text-sm">{job.output.engine.note}</p>}
      {job.output?.engine?.render && <p className="text-xs text-charcoal/50">Hecho en: {job.output.engine.render}{job.output.engine.upscaled?.length ? ` · fotos mejoradas en ${job.output.engine.upscaled.map((u) => u.on).join(", ")}` : ""}</p>}
      {note && <p role="status" className="text-sm text-olive">{note} <Link className="underline" href="/dashboard/calendario">Calendario</Link></p>}
    </article>
  );
}
