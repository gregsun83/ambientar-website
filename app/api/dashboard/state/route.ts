import { NextResponse } from "next/server";
import type { Cmd } from "@/lib/dash/reducers";
import { WS_COOKIE } from "@/lib/dash/access";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const TYPES = new Set(["setServiceScope", "addLead", "patchLead", "saveBrief", "setStage", "setFollowUp", "addAppointment", "removeAppointment", "markRead", "reply", "savePost", "deletePost", "requestApproval", "approve", "returnToDraft", "resetDemo"]);

// The browser reads its workspace here and changes it only by sending commands. The workspace/agency is derived on the server (access.ts), never taken from the request.
// `ingest` and `recordPublish` are NOT accepted from the browser: inbound messages come from webhooks / the demo simulator, publication results from the publish route.
export async function GET() {
  const g = await guard(); if ("res" in g) return g.res;
  return NextResponse.json({ workspace: g.a.ws, protected: g.a.protected, email: g.a.email, canDemo: g.a.canDemo, canApprove: g.a.canApprove, state: await repo.loadState(g.a) }, { headers: NO_STORE });
}

export async function POST(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  const body = (await req.json().catch(() => null)) as { cmd?: Cmd } | null, cmd = body?.cmd;
  if (!cmd || typeof cmd !== "object" || !TYPES.has((cmd as { t: string }).t)) return NextResponse.json({ error: "bad_command" }, { status: 400 });
  if (cmd.t === "resetDemo" && g.a.ws !== "demo") return NextResponse.json({ error: "demo_workspace_only" }, { status: 409 });
  if (cmd.t === "approve" && !g.a.canApprove) return NextResponse.json({ error: "owner_approval_required" }, { status: 403 });
  const out = await repo.runCommand(g.a, cmd);
  return NextResponse.json({ workspace: g.a.ws, state: out.state, id: out.id }, { headers: NO_STORE });
}

// Workspace view switch. OPEN (local demo) mode: demo or real by cookie. PROTECTED modes: the real workspace is the default for an approved member and can never be
// selected by the client; the cookie may only ask for the DEMO view, and only members of the demo agency get it.
export async function PUT(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  const b = (await req.json().catch(() => ({}))) as { workspace?: string };
  if (g.a.protected && b.workspace === "real") return NextResponse.json({ error: "real_workspace_is_derived" }, { status: 403 });
  if (g.a.protected && b.workspace === "demo" && !g.a.canDemo) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const value = b.workspace === "real" || b.workspace === "demo" || b.workspace === "default" ? b.workspace : "demo";
  const res = NextResponse.json({ ok: true, requested: value }, { headers: NO_STORE });
  // "real" clears the demo preference in protected modes (the default view is the real workspace)
  if (g.a.protected && value === "default") res.cookies.set(WS_COOKIE, "", { path: "/", maxAge: 0 }); else res.cookies.set(WS_COOKIE, value === "default" ? "demo" : value, { path: "/", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * 365 });
  return res;
}
