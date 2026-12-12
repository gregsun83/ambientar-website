import { createServerClient } from "@supabase/ssr";
import { type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export const supabaseEnv = () => ({
  url: process.env.AMBIENTAR_SUPABASE_URL,
  pub: process.env.AMBIENTAR_PUBLISHABLE_KEY,
  appKey: process.env.AMBIENTAR_APP_KEY,
});
export const supabaseConfigured = () => {
  const e = supabaseEnv();
  return Boolean(e.url && e.pub && e.appKey);
};

/** Client acting as the signed-in user (reads the session cookies). Used only to establish who the user is. */
export function userClient(): SupabaseClient {
  const e = supabaseEnv(), jar = cookies();
  return createServerClient(e.url!, e.pub!, { global: { headers: { "x-ambientar-key": e.appKey! } }, cookies: {
    getAll: () => jar.getAll(),
    setAll: (list) => { try { list.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch { /* called from a Server Component: the route handlers refresh the cookies */ } },
  } });
}

export async function workspaceCommand<T>(op: string, agency: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await userClient().rpc("ambientar_command", { p_op: op, p_agency: agency, p_args: args });
  if (error) throw new Error("Workspace request failed: " + error.code);
  return data as T;
}
