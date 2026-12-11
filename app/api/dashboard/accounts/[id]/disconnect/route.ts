import { NextResponse } from "next/server";
import { env, isProvider } from "@/lib/connect/accounts";
import { isPlatform } from "@/lib/connect/platforms";
import { SOCIAL, decryptSecret, revokeSocial } from "@/lib/connect/oauth";
import { revokeToken } from "@/lib/connect/email-oauth";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";
import { encKey } from "@/lib/connect/store";

export const dynamic = "force-dynamic";
// Disconnect: best-effort revocation with the platform (real accounts only), then the stored connection is deleted regardless.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const g = await guard(req); if ("res" in g) return g.res;
  const { id } = params;
  if (!isProvider(id)) return NextResponse.json({ error: "unknown_provider" }, { status: 404 });
  const conn = (await repo.conns(g.a))[id], key = encKey() ?? undefined;
  let revoked = false, manual = false;
  if (conn && !conn.demo) {
    if (isPlatform(id) && conn.social) {
      const c = conn.social, e = env(), [idK, secK] = SOCIAL[id].clientEnv;
      const r = await revokeSocial(id, fetch as never, { clientId: e[idK], clientSecret: e[secK], accessToken: decryptSecret(c.token, key) ?? undefined, refreshToken: decryptSecret(c.refresh, key) ?? undefined, userToken: decryptSecret(c.userToken, key) ?? undefined, accountId: c.account.id });
      revoked = r.revoked; manual = r.manual;
    } else if (id === "gmail" && conn.gmail) {
      const t = decryptSecret(conn.gmail.refresh, key); revoked = t ? await revokeToken(fetch as never, t) : false;
    } else if (id === "whatsapp") manual = true;   // credentials live in the server env: remove them there
  }
  await repo.mutateConns(g.a, (c) => { delete c[id]; });
  return NextResponse.json({ ok: true, revoked, manual, demo: !!conn?.demo });
}
