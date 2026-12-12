import { NextResponse } from "next/server";
import { authMode, ownerEmail } from "@/lib/auth/config";
import { userClient, supabaseConfigured } from "@/lib/auth/supabase";
import { siteUrl } from "@/lib/connect/store";
export const dynamic = "force-dynamic";
export async function GET() {
  if (authMode() !== "supabase" || !supabaseConfigured()) return new Response("Unavailable", { status: 503 });
  const { data, error } = await userClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: siteUrl() + "/auth/confirm", queryParams: { login_hint: ownerEmail(), prompt: "select_account" } },
  });
  if (error || !data.url) return NextResponse.redirect(siteUrl() + "/entrar?error=google", 303);
  return NextResponse.redirect(data.url, 303);
}
