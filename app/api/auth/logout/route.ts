import { NextResponse } from "next/server";
import { authMode } from "@/lib/auth/config";
import { SESSION_COOKIE } from "@/lib/auth/local";
import { supabaseConfigured, userClient } from "@/lib/auth/supabase";
import { siteUrl } from "@/lib/connect/store";

export const dynamic = "force-dynamic";
export async function POST() {
  if (authMode() === "supabase" && supabaseConfigured()) await userClient().auth.signOut().catch(() => null);
  const res = NextResponse.json({ ok: true, next: `${siteUrl()}/entrar` });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 }); res.cookies.set("amb_ws", "", { path: "/", maxAge: 0 });
  return res;
}
