import { NextResponse } from "next/server";
import { allViews } from "@/lib/connect/accounts";
import { getWs } from "@/lib/dash/workspace";

export const dynamic = "force-dynamic";
// Public view of every account: states and capabilities, never a token.
export function GET() { return NextResponse.json({ workspace: getWs(), accounts: allViews(getWs()) }, { headers: { "Cache-Control": "no-store" } }); }
