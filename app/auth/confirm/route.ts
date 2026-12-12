import { NextResponse, type NextRequest } from "next/server";
import { authMode } from "@/lib/auth/config";
import { SESSION_COOKIE, SESSION_MAX_AGE, consumeLink, membershipsOfEmail, sessionValue } from "@/lib/auth/local";
import { supabaseConfigured, userClient } from "@/lib/auth/supabase";
import { siteUrl } from "@/lib/connect/store";

export const dynamic = "force-dynamic";
// The one-time link lands here. Local mode: a single-use token -> signed session cookie. Supabase mode: token_hash -> verifyOtp -> Supabase session cookies.
export async function GET(req: NextRequest) {
  const base = siteUrl(), fail = () => NextResponse.redirect(`${base}/entrar?error=link`, 303), q = req.nextUrl.searchParams;
  const mode = authMode();
  if (mode === "local") {
    const t = q.get("token"); const email = t ? consumeLink(t) : null;
    if (!email || membershipsOfEmail(email).length === 0) return fail();
    const res = NextResponse.redirect(`${base}/dashboard`, 303);
    res.cookies.set(SESSION_COOKIE, sessionValue(email), { httpOnly: true, sameSite: "lax", secure: base.startsWith("https"), path: "/", maxAge: SESSION_MAX_AGE });
    return res;
  }
  if (mode === "supabase" && supabaseConfigured()) {
    const code = q.get("code");
    if (code) {
      const { error } = await userClient().auth.exchangeCodeForSession(code);
      return error ? fail() : NextResponse.redirect(`${base}/dashboard`, 303);
    }
    const hash = q.get("token_hash"); if (!hash) return fail();
    const { error } = await userClient().auth.verifyOtp({ type: "email", token_hash: hash });
    return error ? fail() : NextResponse.redirect(`${base}/dashboard`, 303);   // membership is checked on every request; a user without one sees nothing
  }
  return fail();
}
