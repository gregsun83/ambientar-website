import { NextResponse } from "next/server";
import { env, isProvider, realConfig } from "@/lib/connect/accounts";
import { isPlatform } from "@/lib/connect/platforms";
import { SOCIAL, connFromGrant, exchangeSocialCode, verifySocialState } from "@/lib/connect/oauth";
import { encryptSecret, exchangeCode, verifyState } from "@/lib/connect/email-oauth";
import { getWs } from "@/lib/dash/workspace";
import { encKey, mutate, siteUrl } from "@/lib/connect/store";

export const dynamic = "force-dynamic";
const WHO = { user: "cecilia", agency: "ambientar" };

// The platform returns here. Nothing is stored unless: the signed state matches, the nonce cookie matches, the grant holds what we need and nothing beyond what we asked,
// and a real account is behind it. Tokens are saved AES-256-GCM encrypted and never reach the browser.
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const base = siteUrl(), { id } = params;
  if (!isProvider(id) || id === "whatsapp") return NextResponse.json({ error: "unknown_provider" }, { status: 404 });
  const done = (code: string) => { const r = NextResponse.redirect(`${base}/dashboard/cuentas?c=${id}:${code}`, 303); r.cookies.set(`amb_oauth_${id}`, "", { path: `/api/dashboard/accounts/${id}`, maxAge: 0 }); return r; };
  if (getWs() !== "real") return done("use_real_workspace");
  const cfg = realConfig(id), key = encKey();
  if (!cfg.ready || !key) return done("setup_required");
  const q = new URL(req.url).searchParams;
  if (q.get("error")) return done("denied");
  const raw = (req.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(`amb_oauth_${id}=`))?.slice(`amb_oauth_${id}=`.length) ?? "";
  const [nonce, verifier] = raw.split(".");
  const code = q.get("code");

  if (id === "gmail") {
    const v = verifyState(q.get("state"), WHO, key);
    if (!v.ok || !nonce || nonce !== v.nonce || !verifier) return done("invalid_state");
    if (!code) return done("exchange_failed");
    const e = env();
    const r = await exchangeCode(fetch as never, { clientId: e.EMAIL_OAUTH_CLIENT_ID!, clientSecret: e.EMAIL_OAUTH_CLIENT_SECRET!, redirectUri: cfg.redirectUri, code, verifier });
    if (!r.ok) return done(r.reason);
    mutate("real", (db) => { db.conns.gmail = { gmail: { refresh: encryptSecret(r.refreshToken, key), at: new Date().toISOString(), email: e.AMBIENTAR_GMAIL_ADDRESS } }; });
    return done("connected");
  }
  if (!isPlatform(id)) return done("unsupported");
  const v = verifySocialState(id, q.get("state"), WHO, key);
  if (!v.ok || !nonce || nonce !== v.nonce || !verifier) return done("invalid_state");
  if (!code) return done("exchange_failed");
  const [idK, secK] = SOCIAL[id].clientEnv, e = env();
  const r = await exchangeSocialCode(id, fetch as never, { clientId: e[idK]!, clientSecret: e[secK]!, redirectUri: cfg.redirectUri, code, verifier: verifier === "-" ? undefined : verifier });
  if (!r.ok) return done(r.reason);
  const conn = connFromGrant(id, r.grant, key, "cecilia");
  mutate("real", (db) => { db.conns[id] = { social: conn }; });
  return done(conn.stage === "choose_page" ? "choose_page" : v.set === "messages" ? "connected_messages" : "connected");
}
