import { NextResponse } from "next/server";
import { allViews } from "@/lib/connect/accounts";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";

export const dynamic = "force-dynamic";
// Public view of every account of THIS user's workspace: states and capabilities, never a token.
export async function GET() {
  const g = await guard(); if ("res" in g) return g.res;
  return NextResponse.json({ workspace: g.a.ws, protected: g.a.protected, accounts: allViews(await repo.conns(g.a)) }, { headers: { "Cache-Control": "no-store" } });
}
