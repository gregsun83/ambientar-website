import { NextResponse } from "next/server";
import { readDb } from "@/lib/connect/store";

export const dynamic = "force-dynamic";
// The browser asks for queued inbound messages (from connected accounts' webhooks or the demo simulator) and files them under the right lead.
export function GET() { return NextResponse.json({ events: readDb().inbox.slice(-50) }, { headers: { "Cache-Control": "no-store" } }); }
