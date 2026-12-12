import { NextResponse } from "next/server";
import { authMode, ownerEmail, normEmail, validEmail } from "@/lib/auth/config";
import { requestLink } from "@/lib/auth/local";
import { supabaseConfigured, userClient } from "@/lib/auth/supabase";
import { siteUrl } from "@/lib/connect/store";

export const dynamic = "force-dynamic";
// "Send me a sign-in link". The answer is IDENTICAL for approved and unapproved emails so the form cannot be used to discover who is a member.
export async function POST(req: Request) {
  const mode = authMode();
  if (mode === "open") return NextResponse.json({ error: "login_disabled" }, { status: 404 });
  const o = req.headers.get("origin"), h = req.headers.get("host");
  if (!o || !h || new URL(o).host !== h) return NextResponse.json({ error: "bad_origin" }, { status: 403 });
  const email = normEmail(((await req.json().catch(() => ({}))) as { email?: string }).email);
  const reply = (extra: Record<string, unknown> = {}) => NextResponse.json({ ok: true, message: "Si el correo está autorizado, enviamos un enlace de acceso.", ...extra }, { headers: { "Cache-Control": "no-store" } });
  if (!validEmail(email) || (mode === "supabase" && email !== ownerEmail())) return reply();
  if (mode === "local") {
    const r = requestLink(email);
    if (r) {
      const link = `${siteUrl()}/auth/confirm?token=${r.token}`;
      console.log(`[auth:local] sign-in link for ${email} (not emailed): ${link}`);   // local mode "delivers" by printing it in the server console
      if (process.env.AMBIENTAR_AUTH_DEV_LINKS === "on") return reply({ devLink: link });
    }
    return reply();
  }
  if (!supabaseConfigured()) return NextResponse.json({ error: "auth_not_configured" }, { status: 503 });
  // shouldCreateUser:false => only users that were provisioned (and given a membership) can ever receive a link
  await userClient().auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${siteUrl()}/auth/confirm` } }).catch(() => null);
  return reply();
}
