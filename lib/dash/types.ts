// Cecilia's dashboard data model. Everything here is stored in the browser (localStorage) in this milestone.
// Items with `demo: true` are examples seeded for the walkthrough and are always labelled as such in the UI.

export const STAGES = [
  { id: "nuevo", label: "Nuevo" },
  { id: "contactado", label: "Contactado" },
  { id: "cita", label: "Consulta o visita agendada" },
  { id: "propuesta_prep", label: "Propuesta en preparación" },
  { id: "propuesta_enviada", label: "Propuesta enviada" },
  { id: "ganado", label: "Ganado" },
  { id: "perdido", label: "Perdido" },
] as const;
export type StageId = (typeof STAGES)[number]["id"];
export const stageLabel = (id: StageId) => STAGES.find((s) => s.id === id)?.label ?? id;

export const PROJECT_TYPES = ["Vivienda nueva", "Remodelación", "Construcción modular", "Local comercial", "Eco-lodge o turismo", "Análisis integral de proyecto", "Otro"] as const;
export const LAND_STATUS = [
  { id: "", label: "Sin definir" },
  { id: "terreno", label: "Tiene terreno" },
  { id: "planos", label: "Tiene planos" },
  { id: "ambos", label: "Tiene terreno y planos" },
  { id: "ninguno", label: "No tiene terreno ni planos" },
] as const;
export type LandStatus = (typeof LAND_STATUS)[number]["id"];

export type Channel = "web" | "whatsapp" | "instagram" | "facebook" | "email";
export const CHANNEL_LABEL: Record<Channel, string> = { web: "Formulario web", whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook Messenger", email: "Correo" };

export interface ProjectBrief {
  type: string;
  location: string;
  land: LandStatus;
  areaM2: string;     // approximate, free text so "~180" or "150-200" is allowed
  budget: string;     // approximate, free text with currency
  startDate: string;  // YYYY-MM-DD
}
export interface Appointment { id: string; kind: "consulta" | "visita"; at: string; place: string; note: string }
export interface Lead {
  id: string; name: string; contact: string; channel: Channel;
  stage: StageId; brief: ProjectBrief; appointments: Appointment[];
  followUp: string;        // YYYY-MM-DD
  notes: string; createdAt: string; updatedAt: string;
  /** Provider conversation id when the lead came from a connected account (dedupe key for inbound messages). */
  externalThread?: string; demo?: boolean;
  activity: { at: string; text: string }[];
}
export interface Message { id: string; from: "cliente" | "cecilia"; text: string; at: string; delivery?: "borrador_demo" | "enviado" | "recibido"; }
export interface Conversation { id: string; leadId: string; channel: Channel; messages: Message[]; unread: boolean; accountId?: string; demo?: boolean }

export type PostStatus = "borrador" | "pendiente" | "aprobado" | "publicado";
export const POST_STATUS_LABEL: Record<PostStatus, string> = { borrador: "Borrador", pendiente: "Pendiente de aprobación", aprobado: "Aprobado", publicado: "Publicado" };
export interface PostResult { target: string; ok: boolean; mode: "demo" | "real"; at: string; detail: string; url?: string | null }
export interface Post {
  id: string; title: string; caption: string; imageUrl: string; projectId: string;
  targets: string[];           // connected account ids (e.g. "facebook", "instagram")
  scheduledFor: string;        // YYYY-MM-DD, optional
  status: PostStatus; approvedAt?: string; results: PostResult[]; demo?: boolean; updatedAt: string;
}
export interface PortfolioProject { id: string; name: string; summary: string; image: string; demo: true }

export interface DashState { v: 1; leads: Lead[]; conversations: Conversation[]; posts: Post[]; portfolio: PortfolioProject[]; seenInbound: string[] }
