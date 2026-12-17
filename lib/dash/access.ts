import { cookies } from "next/headers";
import { AGENCY_DEMO, AGENCY_REAL, authMode, normEmail } from "../auth/config";
import { membershipsOfEmail, readSession } from "../auth/local";
import { workspaceCommand, supabaseConfigured, userClient } from "../auth/supabase";
import type { Workspace } from "./db";

/** Who is calling and which dataset they may touch. Derived on the SERVER from the verified session and membership: nothing here comes from the request body. */
export interface Access { ws: Workspace; agency: string; userId: string; email: string | null; protected: boolean; canDemo: boolean; canReal: boolean; canApprove: boolean }
export const WS_COOKIE = "amb_ws";
export const agencyOf = (ws: Workspace) => (ws === "real" ? AGENCY_REAL : AGENCY_DEMO);
/** Used by provider webhooks, which authenticate by signature instead of a session. Real data only. */
export const systemAccess = (): Access => ({ ws: "real", agency: AGENCY_REAL, userId: "webhook", email: null, protected: true, canDemo: false, canReal: true, canApprove: false });

async function identity(): Promise<{ userId: string; email: string; members: { agency: string; role: string }[] } | null> {
  if (authMode() === "local") {
    const s = readSession(); if (!s) return null;
    const members = membershipsOfEmail(s.email);          // membership is re-read on every request: removing a member revokes access immediately
    return members.length ? { userId: s.email, email: s.email, members } : null;
  }
  if (!supabaseConfigured()) return null;
  const { data } = await userClient().auth.getUser();     // getUser() validates the token with Supabase; the cookie alone is never trusted
  const u = data.user; if (!u) return null;
  type Member = { agency_id: string; role: string };
  const members = [];
  for (const agency of [AGENCY_REAL, AGENCY_DEMO]) {
    const rows = await workspaceCommand<Member[]>("membership", agency).catch(() => []);
    if (rows.length) {
      members.push(...rows.map(row => ({ agency: row.agency_id, role: row.role })));
      break;
    }
  }
  return members.length ? { userId: u.id, email: normEmail(u.email), members } : null;
}

export async function getAccess(): Promise<Access | null> {
  if (authMode() === "open") {
    const ws: Workspace = cookies().get(WS_COOKIE)?.value === "real" ? "real" : "demo";
    return { ws, agency: agencyOf(ws), userId: "open", email: null, protected: false, canDemo: true, canReal: true, canApprove: true };
  }
  const id = await identity(); if (!id) return null;
  const canReal = id.members.some((m) => m.agency === AGENCY_REAL), canDemo = id.members.some((m) => m.agency === AGENCY_DEMO);
  // Default is the real workspace. The cookie can only ask for the DEMO view, and only if the user is a member of the demo agency. "real" in a cookie is ignored.
  const wantDemo = cookies().get(WS_COOKIE)?.value === "demo" && canDemo;
  const ws: Workspace | null = wantDemo ? "demo" : canReal ? "real" : canDemo ? "demo" : null;
  if (!ws) return null;
  const canApprove = id.members.some((m) => m.agency === agencyOf(ws) && m.role === "owner");   // only the owner approves a publication
  return { ws, agency: agencyOf(ws), userId: id.userId, email: id.email, protected: true, canDemo, canReal, canApprove };
}
