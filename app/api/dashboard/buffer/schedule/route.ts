import { NextResponse } from "next/server";
import { bufferQuery } from "@/lib/connect/buffer";
import { decryptSecret } from "@/lib/connect/oauth";
import { encKey, siteUrl } from "@/lib/connect/store";
import { isVideo, mediaOf, panamaDate, serviceOf, SERVICE_LABEL } from "@/lib/dash/publishing";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";

export const maxDuration = 60;
const fail = (error: string, status: number) => NextResponse.json({error}, {status});

export async function POST(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  if (!g.a.protected || g.a.ws !== "real") return fail("Solo disponible en el espacio real.", 403);
  const body = await req.json().catch(() => null);
  const post = (await repo.loadState(g.a)).posts.find(p => p.id === body?.postId);
  const service = post?.targets.length === 1 ? serviceOf(post.targets[0]) : undefined;
  if (!post || !service || post.demo || post.status !== "aprobado" || !post.approvedAt) return fail("Aprueba la publicación y elige una red.", 409);
  const now = body.now === true;   // "Publicar ahora": no date or time needed
  if (!now && !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time)) return fail("Elige una hora de Panamá.", 400);
  const due = now ? new Date() : panamaDate(post.scheduledFor, body.time);
  if (!now && !(due.getTime() > Date.now())) return fail("Elige una fecha y hora futuras.", 400);
  const account = (await repo.conns(g.a)).buffer?.buffer;
  const key = decryptSecret(account?.token, encKey() ?? undefined);
  const channel = account?.channels?.[service] ?? (service === "instagram" && account ? { id: account.channel, automatic: account.automatic } : undefined);
  if (!account || !key || !channel) return fail(`${SERVICE_LABEL[service]} no está conectado. Revisa Cuentas conectadas.`, 409);
  if (!channel.automatic) return fail("Esa cuenta es personal y no admite publicación automática.", 409);

  const media = mediaOf(post), video = media.some(isVideo);
  if (!media.length || media.length > 10 || (video && media.length > 1)) return fail("Elige un video, o entre 1 y 10 fotos.", 400);
  if (service === "youtube" && !video) return fail("YouTube solo admite videos.", 400);
  const story = service === "instagram" && body.story === true;
  if (story && media.length > 1) return fail("Una historia lleva una sola foto o video.", 400);
  const urls: URL[] = [];
  for (const m of media) {
    let u: URL;
    try { u = new URL(m, m.startsWith("/api/media/") ? siteUrl() : undefined); } catch { return fail("Usa un enlace público a la foto.", 400); }
    if (u.protocol !== "https:" || u.username || u.password || !/\.(jpg|jpeg|png|mp4|mov)$/i.test(u.pathname)) return fail("Usa enlaces HTTPS a imágenes JPG/PNG o videos MP4.", 400);
    urls.push(u);
  }
  const assets: ({ image: { id: string } } | { video: { id: string } })[] = [];
  try {
    for (const u of urls) {
      const upload = await fetch("https://uploads.buffer.com/uploads/url", {method:"POST",redirect:"error", signal:AbortSignal.timeout(22000),
        headers:{Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"wait=15"},
        body:JSON.stringify({url:u.href,metadata:{filename:u.pathname.split("/").pop(),organizationId:account.org}})});
      const asset = await upload.json();
      const movie = isVideo(u.pathname);
      // a video may still be processing on Buffer's side; createPost decides
      if (!asset.id || asset.status === "failed" || (!movie && (upload.status !== 200 || asset.status === "processing"))) return fail("Buffer aún no pudo preparar el archivo. Intenta de nuevo en un minuto.", 422);
      // Buffer takes no cover image for a video, only the frame to use (Instagram reels and TikTok). Our cover is the frame at 1.2 s.
      const frame = (service === "instagram" && body.story !== true) || service === "tiktok" ? { metadata: { thumbnailOffset: 1200 } } : {};
      assets.push(movie ? { video: { id: asset.id, ...frame } } : { image: { id: asset.id } });
    }
  } catch { return fail("No se pudo subir el archivo a Buffer. No se publicó nada; puedes reintentar.", 502); }

  const title = (post.title || "AMBIENTAR").slice(0, 90);
  const metadata = service === "instagram" ? { instagram: { type: story ? "story" : video ? "reel" : "post", shouldShareToFeed: !story } }
    : service === "facebook" ? { facebook: { type: video ? "reel" : "post" } }
    : service === "youtube" ? { youtube: { title, categoryId: "27", privacy: "public" } }
    : video ? undefined : { tiktok: { title } };

  const claim = await repo.runCommand(g.a,{t:"reserveBuffer",id:post.id,approvedAt:post.approvedAt});
  if (!claim.id) return fail("La aprobación cambió o esta publicación ya se envió a Buffer.",409);
  let result;
  try {
    const data = await bufferQuery<{createPost:{post?:{id:string};message?:string}}>(key,
      "mutation($input:CreatePostInput!){createPost(input:$input){... on PostActionSuccess{post{id}} ... on MutationError{message}}}",
      {input:{channelId:channel.id,text:post.caption,schedulingType:"automatic",...(now ? {mode:"shareNow"} : {mode:"customScheduled",dueAt:due.toISOString()}),assets, ...(metadata ? {metadata} : {})}});
    result = data.createPost;
  } catch { return fail("Resultado incierto. Comprueba la cola de Buffer antes de volver a programar.",502); }
  const accepted = Boolean(result.post?.id);
  const detail = !accepted ? "Buffer rechazó la publicación" + (result.message ? ": " + result.message.slice(0, 200) : ". Revisa el canal y el contenido.")
    : (now ? "Enviada a Buffer para publicarse ahora." : "Programada en Buffer para "+post.scheduledFor+" a las "+body.time+" (Panamá).") + " ID: "+result.post?.id;
  const out = await repo.runCommand(g.a,{t:"finishBuffer",id:post.id,ok:accepted,detail,due:due.toISOString()});
  return NextResponse.json({state:out.state,message:detail,ok:accepted});
}
