import { NextResponse } from "next/server";
import { asPublic } from "@/lib/studio/store";

export const dynamic = "force-dynamic";
const on = () => process.env.AMBIENTAR_DASHBOARD === "on";

// Website consultation requests. GET says whether the form can work; the site shows it only then, so it never looks available when it is not.
export async function GET() {
  const ready = on() && (await asPublic("inquiry_ready").then(() => true, () => false));
  return NextResponse.json({ ready }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(req: Request) {
  const o = req.headers.get("origin"), h = req.headers.get("host");
  if (!on() || !o || !h || new URL(o).host !== h) return NextResponse.json({ ok: false }, { status: 403 });
  const b = (await req.json().catch(() => null)) as Record<string, string> | null;
  if (b?.website) return NextResponse.json({ ok: true });   // honeypot field people never see
  if (!b?.name?.trim() || !b.contact?.trim() || b.consent !== "yes") return NextResponse.json({ ok: false }, { status: 400 });
  const ok = await asPublic("inquiry", { name: b.name, contact: b.contact, message: b.message, service: b.service, source: b.source }).then(() => true, () => false);
  return NextResponse.json({ ok }, { status: ok ? 200 : 503 });
}
