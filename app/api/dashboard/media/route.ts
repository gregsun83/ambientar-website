import { NextResponse } from "next/server";
import { guard } from "@/lib/dash/guard";
import { MAX_PHOTO_BYTES, saveMedia } from "@/lib/dash/media";

export const dynamic = "force-dynamic";
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Body: the JPEG itself (the browser resizes the photo before sending it). */
export async function POST(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES) return fail("La foto es demasiado grande.", 413);
  const bytes = Buffer.from(await req.arrayBuffer());
  if (bytes.length > MAX_PHOTO_BYTES) return fail("La foto es demasiado grande.", 413);
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return fail("Sube una foto (imagen).", 415);
  try { return NextResponse.json({ url: await saveMedia(g.a, bytes) }); }
  catch { return fail("No se pudo guardar la foto. Inténtalo de nuevo o avisa a Greg.", 500); }
}
