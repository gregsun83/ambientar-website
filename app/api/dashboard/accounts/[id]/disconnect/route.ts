import { NextResponse } from "next/server";
import { env, isProvider } from "@/lib/connect/accounts";
import { isPlatform } from "@/lib/connect/platforms";
import { SOCIAL, decryptSecret, revokeSocial } from "@/lib/connect/oauth";
import { revokeToken } from "@/lib/connect/email-oauth";
import { getWs } from "@/lib/dash/workspace";
import { encKey, mutate, readDb } from "@/lib/connect/store";

export const dynamic = "force-dynamic";
// Disconnect: best-effort revocation with the platform (real accounts only), then the stored connection is deleted regardless.
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const { id } = params;
  if (!isProvider(id)) return NextResponse.json({ error: "unknown_provider" }, { status: 404 });
  const ws = getWs(), conn = readDb(ws).conns[id], key = encKey() ?? undefined;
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
  mutate(ws, (db) => { delete db.conns[id]; });
  return NextResponse.json({ ok: true, revoked, manual, demo: !!conn?.demo });
}
