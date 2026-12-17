import { readMedia } from "@/lib/dash/media";

export const dynamic = "force-dynamic";

// Public on purpose: Buffer downloads the photo from here. The id is a random UUID.
export async function GET(_: Request, { params }: { params: { id: string } }) {
  if (process.env.AMBIENTAR_DASHBOARD !== "on") return new Response("Not found", { status: 404 });
  const bytes = await readMedia(params.id);
  if (!bytes) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
