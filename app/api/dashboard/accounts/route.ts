import { NextResponse } from "next/server";
import { allViews } from "@/lib/connect/accounts";

export const dynamic = "force-dynamic";
// Public view of every account: states and capabilities, never a token.
export function GET() { return NextResponse.json({ accounts: allViews() }, { headers: { "Cache-Control": "no-store" } }); }
