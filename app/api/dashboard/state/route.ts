import { NextResponse } from "next/server";
import { loadState, runCommand } from "@/lib/dash/db";
import type { Cmd } from "@/lib/dash/reducers";
import { getWs, WS_COOKIE } from "@/lib/dash/workspace";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const TYPES = new Set(["addLead", "patchLead", "saveBrief", "setStage", "setFollowUp", "addAppointment", "removeAppointment", "markRead", "reply", "savePost", "deletePost", "requestApproval", "approve", "returnToDraft", "resetDemo"]);

// The browser reads the workspace's state here and changes it only by sending commands. `ingest` and `recordPublish` are NOT accepted from the browser:
// inbound messages arrive through webhooks / the demo simulator and publication results are recorded by the publish route.
export function GET() { const ws = getWs(); return NextResponse.json({ workspace: ws, state: loadState(ws) }, { headers: NO_STORE }); }

export async function POST(req: Request) {
  const ws = getWs();
  const body = (await req.json().catch(() => null)) as { cmd?: Cmd } | null;
  const cmd = body?.cmd;
  if (!cmd || typeof cmd !== "object" || !TYPES.has((cmd as { t: string }).t)) return NextResponse.json({ error: "bad_command" }, { status: 400 });
  if (cmd.t === "resetDemo" && ws !== "demo") return NextResponse.json({ error: "demo_workspace_only" }, { status: 409 });
  const out = runCommand(ws, cmd);
  return NextResponse.json({ workspace: ws, state: out.state, id: out.id }, { headers: NO_STORE });
}

// Workspace switch (cookie). The real workspace starts empty and never receives demo data.
export async function PUT(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { workspace?: string };
  const ws = b.workspace === "real" ? "real" : "demo";
  const res = NextResponse.json({ workspace: ws, state: loadState(ws) }, { headers: NO_STORE });
  res.cookies.set(WS_COOKIE, ws, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  return res;
}
