// Plain rules for what Cecilia sees about each publication, and the free built-in caption suggestions. Pure: used by the UI and by the checks.
import type { Post } from "./types";

export const BUFFER_TARGET = "Instagram (Buffer)";
export const BUFFER_RESERVATION = "Reserva Buffer";

export const DELIVERY = "Entrega Buffer";
export const SERVICES = ["instagram", "facebook", "tiktok", "youtube"] as const;
export type Service = (typeof SERVICES)[number];
export const SERVICE_LABEL: Record<Service, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube" };
export const bufferTarget = (s: Service) => `${SERVICE_LABEL[s]} (Buffer)`;
export const serviceOf = (target = ""): Service | undefined => SERVICES.find((s) => target === bufferTarget(s));
/** A publication's photos or video, in order (stored space-separated). */
export const mediaOf = (p: { imageUrl: string }) => p.imageUrl.split(/\s+/).filter(Boolean);
export const isVideo = (url: string) => /\.(mp4|mov)$/i.test(url.split("?")[0]);
// A video's cover travels with its link (…/id.mp4?portada=coverId), so drafts keep it without a database change.
export const withCover = (video: string, cover?: string) => { const id = cover?.match(/([0-9a-f-]{36})\.jpg$/)?.[1]; return id ? `${video}?portada=${id}` : video; };
export const coverOf = (url: string) => { const id = url.match(/[?&]portada=([0-9a-f-]{36})$/)?.[1]; return id ? `/api/media/${id}.jpg` : undefined; };
/** Buffer's id for a publication that it accepted. */
export const bufferId = (p: Post) => [...p.results].reverse().find((r) => r.ok && serviceOf(r.target))?.detail.match(/ID: ([A-Za-z0-9_-]+)/)?.[1];

export type Bucket = "borrador" | "programada" | "publicada" | "problema";
export const BUCKET_TITLE: Record<Bucket, string> = { borrador: "Borradores", programada: "Programadas", publicada: "Publicadas", problema: "Con problemas" };
export interface PostView { bucket: Bucket; label: string; tone: "gray" | "sage" | "amber" | "red" | "dark"; help: string; when?: string }

export function postView(p: Post, now = Date.now()): PostView {
  if (p.results.some((r) => r.target === BUFFER_RESERVATION))
    return { bucket: "problema", label: "Por revisar", tone: "amber", help: "No recibimos la confirmación. Abre Buffer y mira si aparece en la cola antes de volver a intentarlo, para no publicarla dos veces." };
  const sent = [...p.results].reverse().find((r) => r.ok && serviceOf(r.target));
  if (sent) {
    // what Buffer reported after the fact beats anything we assumed when we sent it
    const d = [...p.results].reverse().find((r) => r.target === DELIVERY);
    if (d?.ok) return { bucket: "publicada", label: "Publicada (confirmada)", tone: "dark", when: d.at, help: d.detail };
    if (d && d.detail.startsWith("No se publicó")) return { bucket: "problema", label: "No se publicó", tone: "red", help: d.detail };
    return Date.parse(sent.at) > now
      ? { bucket: "programada", label: "Programada", tone: "sage", when: sent.at, help: "Buffer la publicará a esa hora." }
      : { bucket: "programada", label: "Enviada, sin confirmar", tone: "amber", when: sent.at, help: "Todavía no sabemos si salió. Toca «Comprobar estado» o mira el perfil." };
  }
  const last = p.results[p.results.length - 1];
  if (p.status === "publicado") return { bucket: "publicada", label: last?.mode === "demo" ? "Publicada (demostración)" : "Publicada", tone: "dark", when: last?.at, help: last?.mode === "demo" ? "Fue una simulación: no salió nada a internet." : "" };
  if (p.status === "aprobado" && last && !last.ok) return { bucket: "problema", label: "No se publicó", tone: "red", help: last.detail };
  if (p.status === "aprobado" && p.demo && p.scheduledFor) return { bucket: "programada", label: "Programada (demostración)", tone: "sage", help: "Es un ejemplo: no saldrá nada a internet." };
  if (p.status === "aprobado") return { bucket: "borrador", label: "Aprobada, sin enviar", tone: "amber", help: "Ábrela para publicarla o programarla." };
  if (p.status === "pendiente") return { bucket: "borrador", label: "Espera aprobación", tone: "amber", help: "Ábrela para revisarla y confirmarla." };
  return { bucket: "borrador", label: "Borrador", tone: "gray", help: "Todavía no se ha enviado a ningún lado." };
}

/** Date + time chosen by Cecilia, read as Panamá time (UTC-5 all year). */
export const panamaDate = (date: string, time: string) => new Date(`${date}T${time}:00-05:00`);
export const panamaToday = (now = Date.now()) => new Date(now - 5 * 3600_000).toISOString().slice(0, 10);
export const fmtPanama = (iso: string) => new Date(iso).toLocaleString("es-PA", { timeZone: "America/Panama", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Suggested captions written from what Cecilia tells us. Nothing is invented about the project: only the type and place she chose appear. */
export function suggestCaption(type: string, place: string, turn: number): string {
  const what = type && type !== "Otro" ? type.toLowerCase() : "proyecto";
  const at = place.trim() ? ` en ${place.trim()}` : "";
  const tag = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, "").split(" ").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  const tags = ["#AMBIENTAR", "#ArquitecturaSostenible", "#Panamá", type && type !== "Otro" ? `#${tag(type)}` : "", place.trim() ? `#${tag(place.split(",")[0])}` : ""].filter(Boolean).join(" ");
  const texts = [
    `Un vistazo a nuestro trabajo${what === "proyecto" && !at ? "" : `: ${what}${at}`}.\n\nDiseñamos espacios que respetan el entorno y se sienten propios.\n\n¿Tienes un proyecto en mente? Escríbenos.`,
    `Cada terreno pide algo distinto. Así pensamos este ${what}${at}: luz natural, ventilación y materiales con sentido.\n\nConversemos sobre el tuyo.`,
    `Detalles que hacen la diferencia en un ${what}${at}.\n\nEstética, innovación y sostenibilidad en equilibrio.\n\nEscríbenos para una consulta.`,
  ];
  return `${texts[turn % texts.length]}\n\n${tags}`.replace(/este (vivienda|construcción|remodelación)/g, "esta $1").replace(/un (vivienda|construcción|remodelación)/g, "una $1");
}
