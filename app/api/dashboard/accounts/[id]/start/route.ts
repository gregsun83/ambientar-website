import { NextResponse } from "next/server";
import { env, isProvider, realConfig } from "@/lib/connect/accounts";
import { isPlatform } from "@/lib/connect/platforms";
import { SOCIAL, buildSocialAuthUrl, newPkce, signSocialState, type PermSet } from "@/lib/connect/oauth";
import { buildAuthUrl, signState } from "@/lib/connect/email-oauth";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";
import { demoAccountsAllowed, encKey, siteUrl } from "@/lib/connect/store";

export const dynamic = "force-dynamic";

// "Conectar": sends Cecilia to the platform's own consent screen (real), or to the clearly-labelled simulated one (demo).
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const g = await guard();
  if ("res" in g) return NextResponse.redirect(`${siteUrl()}/entrar`, 303);   // signed out: nothing starts, nothing is stored
  const a = g.a, WHO = { user: a.userId, agency: a.agency };   // the OAuth state is bound to THIS user and agency
  const base = siteUrl(), { id } = params;
  if (!isProvider(id)) return NextResponse.json({ error: "unknown_provider" }, { status: 404 });
  const q = new URL(req.url).searchParams;
  const set: PermSet = q.get("set") === "messages" ? "messages" : "publish";
  const back = (code: string) => NextResponse.redirect(`${base}/dashboard/cuentas?c=${id}:${code}`, 303);
  const ws = a.ws;
  // demo accounts belong to the demo workspace, real accounts to the real one: the two never mix
  if (q.get("demo") === "1") return ws !== "demo" ? back("use_demo_workspace") : demoAccountsAllowed() ? NextResponse.redirect(`${base}/dashboard/cuentas/demo/${id}?set=${set}`, 303) : back("demo_off");

  if (ws !== "real") return back("use_real_workspace");
  const cfg = realConfig(id), key = encKey();
  if (!cfg.ready || !key) return back("setup_required");
  const cookie = (name: string, value: string, path: string) => ({ name, value, httpOnly: true, secure: base.startsWith("https"), sameSite: "lax" as const, path, maxAge: 600 });
  if (id === "whatsapp") {
    // WhatsApp Cloud API uses server credentials: "connect" verifies them with a read-only call.
    const e = env();
    try {
      const r = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(e.WHATSAPP_PHONE_NUMBER_ID!)}?fields=verified_name,display_phone_number`, { headers: { Authorization: `Bearer ${e.WHATSAPP_ACCESS_TOKEN}` } });
      const j = (await r.json().catch(() => ({}))) as { verified_name?: string; display_phone_number?: string };
      if (!r.ok || !j.verified_name) return back("exchange_failed");
      await repo.mutateConns(a, (c) => { c.whatsapp = { whatsapp: { name: j.verified_name!, number: j.display_phone_number, at: new Date().toISOString() } }; });
      return back("connected");
    } catch { return back("network"); }
  }
  if (id === "gmail") {
    const { state, nonce } = signState({ user: WHO.user, agency: WHO.agency }, key);
    const pk = newPkce();
    const res = NextResponse.redirect(buildAuthUrl({ clientId: env().EMAIL_OAUTH_CLIENT_ID!, redirectUri: cfg.redirectUri, state, challenge: pk.challenge }), 303);
    const c = cookie("amb_oauth_gmail", `${nonce}.${pk.verifier}`, "/api/dashboard/accounts/gmail"); res.cookies.set(c);
    return res;
  }
  if (!isPlatform(id)) return back("unsupported");
  const { state, nonce } = signSocialState(id, WHO, key, Date.now(), 10 * 60_000, set);
  const pk = SOCIAL[id].pkce ? newPkce() : null;
  const res = NextResponse.redirect(buildSocialAuthUrl(id, { clientId: env()[SOCIAL[id].clientEnv[0]]!, redirectUri: cfg.redirectUri, state, challenge: pk?.challenge, set }), 303);
  res.cookies.set(cookie(`amb_oauth_${id}`, `${nonce}.${pk?.verifier ?? "-"}`, `/api/dashboard/accounts/${id}`));
  return res;
}
