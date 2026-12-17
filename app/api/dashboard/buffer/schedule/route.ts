import { NextResponse } from "next/server";
import { bufferQuery } from "@/lib/connect/buffer";
import { decryptSecret } from "@/lib/connect/oauth";
import { encKey, siteUrl } from "@/lib/connect/store";
import { panamaDate } from "@/lib/dash/publishing";
import { guard } from "@/lib/dash/guard";
import { repo } from "@/lib/dash/repo";

export const maxDuration = 60;
const fail = (error: string, status: number) => NextResponse.json({error}, {status});

export async function POST(req: Request) {
  const g = await guard(req); if ("res" in g) return g.res;
  if (!g.a.protected || g.a.ws !== "real") return fail("Solo disponible en el espacio real.", 403);
  const body = await req.json().catch(() => null);
  const post = (await repo.loadState(g.a)).posts.find(p => p.id === body?.postId);
  if (!post || post.demo || post.status !== "aprobado" || !post.approvedAt || post.targets.join() !== "Instagram (Buffer)") return fail("Aprueba la publicación para Instagram (Buffer).", 409);
  const now = body.now === true;   // "Publicar ahora": no date or time needed
  if (!now && !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time)) return fail("Elige una hora de Panamá.", 400);
  const due = now ? new Date() : panamaDate(post.scheduledFor, body.time);
  if (!now && !(due.getTime() > Date.now())) return fail("Elige una fecha y hora futuras.", 400);
  const account = (await repo.conns(g.a)).buffer?.buffer;
  const key = decryptSecret(account?.token, encKey() ?? undefined);
  if (!account?.automatic || !key) return fail("Conecta la cuenta profesional desde Cuentas conectadas.", 409);
  let image: URL;
  try { image = new URL(post.imageUrl, post.imageUrl.startsWith("/api/media/") ? siteUrl() : undefined); } catch { return fail("Usa un enlace público a la foto.", 400); }
  if (image.protocol !== "https:" || image.username || image.password || !/\.(jpg|jpeg|png)$/i.test(image.pathname)) return fail("Usa un enlace HTTPS a una imagen JPG o PNG.", 400);
  let assetId: string;
  try {
    const upload = await fetch("https://uploads.buffer.com/uploads/url", {method:"POST",redirect:"error", signal:AbortSignal.timeout(22000),
      headers:{Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"wait=15"},
      body:JSON.stringify({url:image.href,metadata:{name:image.pathname.split("/").pop(),organizationId:account.org}})});
    const asset = await upload.json();
    if (upload.status !== 200 || !asset.id || asset.status === "processing" || asset.status === "failed") return fail("Buffer aún no pudo preparar la foto. Revisa el enlace e intenta de nuevo.", 422);
    assetId = asset.id;
  } catch { return fail("No se pudo subir la foto a Buffer.", 502); }
  const claim = await repo.runCommand(g.a,{t:"reserveBuffer",id:post.id,approvedAt:post.approvedAt});
  if (!claim.id) return fail("La aprobación cambió o esta publicación ya se envió a Buffer.",409);
  let result;
  try {
    const data = await bufferQuery<{createPost:{post?:{id:string};message?:string}}>(key,
      "mutation($input:CreatePostInput!){createPost(input:$input){... on PostActionSuccess{post{id}} ... on MutationError{message}}}",
      {input:{channelId:account.channel,text:post.caption,schedulingType:"automatic",...(now ? {mode:"shareNow"} : {mode:"customScheduled",dueAt:due.toISOString()}),assets:[{image:{id:assetId}}],metadata:{instagram:{type:"post"}}}});
    result = data.createPost;
  } catch { return fail("Resultado incierto. Comprueba la cola de Buffer antes de volver a programar.",502); }
  const accepted = Boolean(result.post?.id);
  const detail = !accepted ? "Buffer rechazó la publicación. Revisa el canal y el contenido." : now ? "Enviada a Buffer para publicarse ahora. ID: "+result.post?.id : "Programada en Buffer para "+post.scheduledFor+" a las "+body.time+" (Panamá). ID: "+result.post?.id;
  const out = await repo.runCommand(g.a,{t:"finishBuffer",id:post.id,ok:accepted,detail,due:due.toISOString()});
  return NextResponse.json({state:out.state,message:detail,ok:accepted});
}
