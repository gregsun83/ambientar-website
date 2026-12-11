import { isPlatform, type Platform } from "./platforms";
import { SOCIAL, capabilities, connFromGrant, connectionState, scopesFor, socialConfig, type Grant, type PermSet } from "./oauth";
import { emailOAuthConfig } from "./email-oauth";
import type { Workspace } from "../dash/db";
import { demoAccountsAllowed, encKey, liveSendEnabled, livePublishEnabled, readDb, siteUrl, type StoredConn } from "./store";

export type ProviderId = Platform | "whatsapp" | "gmail";
export const PROVIDER_IDS: readonly ProviderId[] = ["facebook", "instagram", "whatsapp", "gmail", "tiktok", "youtube"];
export const isProvider = (x: unknown): x is ProviderId => typeof x === "string" && (PROVIDER_IDS as readonly string[]).includes(x);
export const LABEL: Record<ProviderId, string> = { facebook: "Facebook (Página)", instagram: "Instagram", whatsapp: "WhatsApp Business", gmail: "Correo (Gmail)", tiktok: "TikTok", youtube: "YouTube" };
const GROUP: Record<ProviderId, "social" | "messaging"> = { facebook: "social", instagram: "social", tiktok: "social", youtube: "social", whatsapp: "messaging", gmail: "messaging" };
/** Posts here are portfolio photos: TikTok and YouTube only take video. */
const MEDIA: Record<ProviderId, "imagen" | "video" | "texto"> = { facebook: "imagen", instagram: "imagen", tiktok: "video", youtube: "video", whatsapp: "texto", gmail: "texto" };

export const env = (): Record<string, string | undefined> => ({ ...process.env, INTEGRATION_ENC_KEY: encKey() ?? undefined });
const reviewApproved = (p: string) => (process.env.SOCIAL_REVIEW_APPROVED ?? "").split(",").map((x) => x.trim().toLowerCase()).includes(p);

/** Server settings a REAL connection needs, by provider (names only, never values). */
export function realConfig(id: ProviderId): { ready: boolean; missing: string[]; redirectUri: string } {
  const base = siteUrl(), e = env();
  if (isPlatform(id)) { const c = socialConfig(id, e, base); return { ready: c.ready, missing: c.missing, redirectUri: `${base}/api/dashboard/accounts/${id}/callback` }; }
  if (id === "gmail") { const c = emailOAuthConfig(e, base); return { ready: c.ready, missing: c.missing, redirectUri: `${base}/api/dashboard/accounts/gmail/callback` }; }
  const missing = ["WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ACCESS_TOKEN"].filter((k) => !e[k]);
  return { ready: missing.length === 0, missing, redirectUri: "(sin redirección: se verifica con las credenciales del servidor)" };
}

const ES_WHY: Record<string, string> = {
  pages_show_list: "Ver qué páginas administra AMBIENTAR para elegir la página del negocio", pages_manage_posts: "Publicar en esa página las publicaciones aprobadas", pages_read_engagement: "Confirmar una publicación y leer su enlace",
  pages_messaging: "Leer y responder los mensajes de Messenger de la página en la bandeja",
  instagram_business_basic: "Mostrar qué cuenta profesional se conectó", instagram_business_content_publish: "Publicar en esa cuenta las publicaciones aprobadas",
  instagram_business_manage_messages: "Leer y responder mensajes directos en la bandeja", instagram_business_manage_comments: "Leer comentarios de las publicaciones",
  "user.info.basic": "Mostrar qué cuenta de TikTok se conectó", "video.upload": "Enviar un video aprobado a los borradores de TikTok", "video.publish": "Publicar un video aprobado (privado hasta que TikTok audite la app)",
  "https://www.googleapis.com/auth/youtube.upload": "Subir videos aprobados al canal (privados hasta que Google audite el proyecto)", "https://www.googleapis.com/auth/youtube.readonly": "Mostrar qué canal se conectó y confirmar un video subido",
};
const ES_GATES: Record<Platform, string[]> = {
  instagram: ["Requiere una cuenta profesional de Instagram (empresa o creador).", "La imagen se descarga desde un enlace público https.", "Meta puede exigir revisión de la app para algunos permisos."],
  facebook: ["Requiere una página de Facebook administrada por AMBIENTAR.", "Solo se publica en la página, nunca en un perfil personal."],
  tiktok: ["Hasta que TikTok audite la app, las publicaciones por API solo pueden ser PRIVADAS.", "Solo acepta video: no sirve para publicaciones de imagen."],
  youtube: ["Hasta que Google audite el proyecto, los videos subidos por API quedan PRIVADOS.", "Solo acepta video: no sirve para publicaciones de imagen."],
};

export function viewOf(id: ProviderId, conn: StoredConn | undefined, now = Date.now()) {
  const cfg = realConfig(id);
  const demo = !!conn?.demo;
  let state: "setup" | "not_connected" | "choose_page" | "connected" | "expired" = cfg.ready || demoAccountsAllowed() ? "not_connected" : "setup";
  let account: { name: string; handle?: string } | undefined, pages: { id: string; name: string }[] | undefined, scopes: string[] = [], connectedAt: string | undefined, expiresAt: string | null | undefined;
  let publish: "available" | "review" | "off" | "send_only" | "n/a" = isPlatform(id) ? "off" : "n/a";
  let messages: "available" | "review" | "off" | "send_only" | "n/a" = id === "gmail" ? "off" : id === "whatsapp" ? "off" : isPlatform(id) && SOCIAL[id].messagingRequired.length ? "off" : "n/a";
  const rev = demo || reviewApproved(id);

  if (conn?.social && isPlatform(id)) {
    const c = conn.social;
    const st = connectionState({ configured: true, conn: c, reviewApproved: rev, now });
    state = st.state === "choose_page" ? "choose_page" : st.state === "expired" ? "expired" : "connected";
    scopes = c.scopes; connectedAt = c.at; expiresAt = c.refresh ? c.refreshExpiresAt : c.expiresAt;
    if (c.stage === "choose_page") pages = (c.pages ?? []).map((p) => ({ id: p.id, name: p.name }));
    else account = { name: c.account.name, handle: c.account.handle };
    if (state === "connected") {
      const caps = capabilities(id, c.scopes);
      publish = caps.publish ? (rev ? "available" : "review") : "off";
      if (SOCIAL[id].messagingRequired.length) messages = caps.messages ? (rev ? "available" : "review") : "off";
    }
  } else if (conn?.whatsapp) {
    state = "connected"; account = { name: conn.whatsapp.name, handle: conn.whatsapp.number }; connectedAt = conn.whatsapp.at; messages = "available"; scopes = ["whatsapp_business_messaging"];
  } else if (conn?.gmail) {
    state = "connected"; account = { name: conn.gmail.email ?? "Cuenta de Gmail autorizada" }; connectedAt = conn.gmail.at; messages = "send_only"; scopes = ["gmail.send"];
  }
  const requested = isPlatform(id)
    ? [...scopesFor(id, "publish").map((scope) => ({ scope, set: "publish" as const })), ...SOCIAL[id].messagingScopes.map((scope) => ({ scope, set: "messages" as const }))].map((r) => ({ ...r, why: ES_WHY[r.scope] ?? SOCIAL[id].why[r.scope] ?? "" }))
    : id === "gmail" ? [{ scope: "gmail.send", set: "messages" as const, why: "Enviar tus respuestas desde tu cuenta. No lee tu correo." }]
    : [{ scope: "whatsapp_business_messaging", set: "messages" as const, why: "Recibir y responder mensajes del número de WhatsApp Business." }];
  const notes = isPlatform(id) ? ES_GATES[id] : id === "gmail" ? ["Solo permite ENVIAR respuestas. Los correos entrantes no llegan a la bandeja con este permiso."] : ["WhatsApp Business Platform (Cloud API). Para recibir mensajes hay que registrar el webhook en Meta. Fuera de las 24 h hay que usar plantillas aprobadas."];
  return {
    id, label: LABEL[id], group: GROUP[id], mode: conn ? (demo ? "demo" : "real") : "none", state, ready: cfg.ready, missing: cfg.missing, redirectUri: cfg.redirectUri, demoAllowed: demoAccountsAllowed(), reviewApproved: reviewApproved(id),
    account, pages, scopes, connectedAt, expiresAt, publish, messages, media: MEDIA[id], requested, notes, liveSend: liveSendEnabled(), livePublish: livePublishEnabled(),
  };
}
export const allViews = (ws: Workspace) => { const d = readDb(ws); return PROVIDER_IDS.map((id) => viewOf(id, d.conns[id])); };

// ---------------------------------------------------------------- demo accounts: a simulated platform consent, clearly flagged and never calling any platform
const DEMO_PAGES = [{ id: "demo-page-1", name: "AMBIENTAR Panamá (página demo)", token: "demo-token-1" }, { id: "demo-page-2", name: "Cecilia Tejada Arquitectura (página demo)", token: "demo-token-2" }];
export function demoGrant(id: Platform, set: PermSet): Grant {
  const scopes = scopesFor(id, set);
  const base = { accessToken: "demo-token", expiresAt: null as string | null, scopes };
  if (id === "facebook") return { ...base, account: { id: DEMO_PAGES[0].id, name: DEMO_PAGES[0].name }, pages: DEMO_PAGES.map((p) => ({ id: p.id, name: p.name, token: p.token })), userToken: "demo-user-token" };
  if (id === "instagram") return { ...base, account: { id: "demo-ig", name: "@ambientar.demo", handle: "ambientar.demo" } };
  if (id === "tiktok") return { ...base, refreshToken: "demo-refresh", account: { id: "demo-tt", name: "AMBIENTAR (TikTok demo)" } };
  return { ...base, refreshToken: "demo-refresh", account: { id: "demo-yt", name: "AMBIENTAR (canal demo)" } };
}
export const demoConnFor = (id: Platform, set: PermSet, key: string) => connFromGrant(id, demoGrant(id, set), key, "cecilia");
