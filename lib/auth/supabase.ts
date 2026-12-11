import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

// Hosted path. Env names follow Tony's project: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (browser-safe), SUPABASE_SECRET_KEY (server only).
// NOT connected to any project yet: nothing in this repo contains a URL or a key.
export const supabaseEnv = () => ({ url: process.env.NEXT_PUBLIC_SUPABASE_URL, pub: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, secret: process.env.SUPABASE_SECRET_KEY });
export const supabaseConfigured = () => { const e = supabaseEnv(); return !!(e.url && e.pub && e.secret); };

/** Client acting as the signed-in user (reads the session cookies). Used only to establish who the user is. */
export function userClient(): SupabaseClient {
  const e = supabaseEnv(), jar = cookies();
  return createServerClient(e.url!, e.pub!, { cookies: {
    getAll: () => jar.getAll(),
    setAll: (list) => { try { list.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch { /* called from a Server Component: the route handlers refresh the cookies */ } },
  } });
}
/** Service-role client: bypasses RLS, so EVERY query made with it must be scoped by an agency id derived from the verified session. */
export function adminClient() {
  const e = supabaseEnv();
  return createClient(e.url!, e.secret!, { db: { schema: "architecture" }, auth: { persistSession: false, autoRefreshToken: false } });
}
