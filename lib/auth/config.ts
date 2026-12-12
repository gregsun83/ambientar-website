// How this server authenticates and where it keeps data. Chosen ONLY by server env, never by the browser.
//  open     : no login; the workspace is chosen by a cookie. LOCAL DEMO ONLY (the current walkthrough). Never use on a reachable server.
//  local    : owner sign-in by one-time magic link against SQLite membership. For local testing of the production rules without a cloud project.
//  supabase : Supabase Auth magic link + agency_members in Postgres. The hosted path (not connected to any project yet).
export type AuthMode = "open" | "local" | "supabase";
export type DataDriver = "sqlite" | "supabase";
export const authMode = (): AuthMode => { if (process.env.VERCEL) return "supabase"; const v = process.env.AMBIENTAR_AUTH_MODE; return v === "local" || v === "supabase" ? v : "open"; };
export const dataDriver = (): DataDriver => (process.env.AMBIENTAR_DATA === "supabase" ? "supabase" : "sqlite");
export const isProtected = () => authMode() !== "open";
/** The one approved owner. Overridable for tests; the default is the address Greg approved for Cecilia. */
export const ownerEmail = () => (process.env.AMBIENTAR_OWNER_EMAIL || "ambientar.pty@gmail.com").trim().toLowerCase();
export const AGENCY_REAL = "ambientar";
export const AGENCY_DEMO = "ambientar_demo";
export const normEmail = (e: unknown) => (typeof e === "string" ? e.trim().toLowerCase() : "");
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;
