// Captions and campaign ideas from the local language model (llama.cpp on this computer, loopback only). No templates: if the model
// cannot run, the job fails and says so.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const OFFGRID = process.env.OFFGRID_DIR || "F:/OFFGRID_AI";
const PORT = Number(process.env.AMBIENTAR_LLM_PORT || 18439);
const OWN = `http://127.0.0.1:${PORT}`;
// A llama.cpp server that already runs on this computer (same model family) is used first, so the model is not loaded twice.
const SHARED = process.env.AMBIENTAR_LLM_SHARED_URL || "";
let BASE = OWN;
function findQwen() {
  const dir = `${OFFGRID}/models`;
  try {
    const models = fs.readdirSync(dir).filter((n) => /qwen.*[.]gguf$/i.test(n) && !/mmproj/i.test(n));
    const rank = (n) => (/qwen3/i.test(n) ? 4 : 0) + (/8b/i.test(n) ? 2 : 0) + (/q4_k_m/i.test(n) ? 1 : 0);
    models.sort((a, b) => rank(b) - rank(a) || a.localeCompare(b));
    return models.length ? path.join(dir, models[0]) : "";
  } catch { return ""; }
}
export const MODEL = process.env.AMBIENTAR_LLM_MODEL || findQwen();
let child = null, idle = null;

const healthy = (url = BASE) => fetch(`${url}/health`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
export function stop() { clearTimeout(idle); child?.kill(); child = null; }

async function ensure() {
  if (SHARED && await healthy(SHARED)) { BASE = SHARED; return; }
  BASE = OWN;
  if (await healthy()) return;
  const bin = ["llama-cuda", "llama-vulkan", "llama-cpu"].map((dir) => `${OFFGRID}/${dir}/llama-server.exe`).find((p) => fs.existsSync(p));
  if (!bin || !MODEL || !fs.existsSync(MODEL)) throw new Error("No está instalado el modelo de texto en este equipo.");
  child = spawn(bin, ["-m", MODEL, "--host", "127.0.0.1", "--port", String(PORT), "-c", "6144", "-np", "1", "-ngl", process.env.AMBIENTAR_LLM_GPU_LAYERS || "0", "--jinja"], { stdio: "ignore", windowsHide: true });
  child.on("exit", () => { child = null; });
  for (let i = 0; i < 150; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (await healthy()) return;
    if (!child) break;
  }
  stop();
  throw new Error("El modelo de texto no pudo arrancar (memoria ocupada). Se puede reintentar.");
}

export async function ask(system, user) {
  await ensure();
  clearTimeout(idle);
  try {
    // streamed: the model is slow on this computer and a single long response would hit the HTTP client's header timeout
    const r = await fetch(`${BASE}/v1/chat/completions`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(20 * 60_000),
      body: JSON.stringify({ messages: [{ role: "system", content: system }, { role: "user", content: user }], temperature: 0.5, max_tokens: 3000, stream: true, response_format: { type: "json_object" }, chat_template_kwargs: { enable_thinking: false } }),
    });
    if (!r.ok) throw new Error("El modelo de texto devolvió un error.");
    let content = "", buffer = "";
    const decoder = new TextDecoder();
    for await (const piece of r.body) {
      buffer += decoder.decode(piece, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) if (line.startsWith("data: {")) content += JSON.parse(line.slice(6)).choices?.[0]?.delta?.content ?? "";
    }
    const from = content.indexOf("{"), to = content.lastIndexOf("}");
    if (from < 0 || to <= from) throw new Error("El modelo no devolvió un texto utilizable. Inténtalo de nuevo.");
    return JSON.parse(content.slice(from, to + 1));
  } finally { if (child) idle = setTimeout(stop, 3 * 60_000); }   // free the memory when nobody is asking
}

const brand = JSON.parse(fs.readFileSync(new URL("../lib/brand/ambientar.json", import.meta.url), "utf8"));
const SYSTEM = `Eres la redactora de AMBIENTAR, estudio de arquitectura sostenible en Panamá (diseño, remodelación, permisos y acompañamiento en obra).
Escribes en español claro de Panamá, cálido y profesional. Cuando se pida inglés, escribe inglés natural.
Identidad editorial: ${brand.artDirection} Mantén un tono coherente con esta identidad.
Reglas estrictas: usa SOLO los datos que te den. No inventes proyectos terminados, clientes, testimonios, precios, plazos, premios, medidas, resultados ni certificaciones.
Si es una idea o visualización, no la presentes como obra construida. Responde SOLO con JSON válido.`;
const PLATFORM_NOTES = {
  instagram: "Instagram: gancho en la primera línea, 3 párrafos cortos, máximo 1200 caracteres, 5 a 8 hashtags.",
  facebook: "Facebook: tono conversacional, máximo 900 caracteres, 2 o 3 hashtags.",
  tiktok: "TikTok: muy breve y directo, máximo 300 caracteres, 3 a 5 hashtags.",
  youtube: "YouTube Shorts: incluye un título de máximo 80 caracteres y una descripción breve.",
};
const clip = (v, n) => String(v ?? "").slice(0, n);
const tags = (v) => (Array.isArray(v) ? v : String(v ?? "").split(/[\s,]+/)).map((t) => clip(t, 40).replace(/^#?/, "#").replace(/\s+/g, "")).filter((t) => t.length > 1).slice(0, 10);

/** input: { brief, type, place, audience, goal, tone, platforms[], lang: "es"|"en"|"both", count, startDate } */
export async function writeCopy(kind, input, call = ask) {
  const platforms = (Array.isArray(input.platforms) && input.platforms.length ? input.platforms : ["instagram"]).filter((p) => PLATFORM_NOTES[p]);
  const langs = input.lang === "both" ? ["es", "en"] : [input.lang === "en" ? "en" : "es"];
  const facts = `Datos del proyecto (única fuente de hechos): ${clip(input.brief, 1500)}\nTipo: ${clip(input.type, 60) || "sin indicar"}\nLugar: ${clip(input.place, 80) || "sin indicar"}\nPúblico: ${clip(input.audience, 200) || "personas que piensan construir o remodelar"}\nObjetivo: ${clip(input.goal, 200) || "que escriban para una consulta"}\nTono: ${clip(input.tone, 80) || "cercano y elegante"}`;
  if (kind === "captions") {
    const pieces = [];
    for (const platform of platforms) for (const lang of langs) {
      const j = await call(SYSTEM, `${facts}\n\nEscribe UNA publicación para ${PLATFORM_NOTES[platform]}\nIdioma: ${lang === "en" ? "inglés" : "español"}.\nJSON: {"hook":"","caption":"","cta":"","hashtags":[""],"title":"","script":"guion hablado de 3 frases cortas para un video"}`);
      if (!j.caption) throw new Error("El modelo no escribió el texto. Inténtalo de nuevo.");
      pieces.push({ platform, lang, hook: clip(j.hook, 200), caption: clip(j.caption, 2000), cta: clip(j.cta, 200), hashtags: tags(j.hashtags), title: clip(j.title, 90), script: clip(j.script, 700) });
    }
    return { pieces };
  }
  const count = Math.min(12, Math.max(2, Number(input.count) || 4));
  const j = await call(SYSTEM, `${facts}\n\nPlanifica un calendario de ${count} publicaciones distintas (mezcla muestra de proyecto, consejo de diseño sostenible, proceso de obra o permisos, e invitación a consultar) para ${platforms.join(", ")}. Idioma: ${langs[0] === "en" ? "inglés" : "español"}.\nJSON: {"posts":[{"theme":"","format":"reel|carrusel|foto","hook":"","caption":"","hashtags":[""]}]}`);
  const list = (Array.isArray(j.posts) ? j.posts : []).filter((p) => p?.caption).slice(0, count);
  if (!list.length) throw new Error("El modelo no propuso publicaciones. Inténtalo de nuevo.");
  const start = /^\d{4}-\d{2}-\d{2}$/.test(input.startDate) ? Date.parse(input.startDate + "T12:00:00Z") : Date.now() + 86_400_000;
  const gap = Math.max(1, Math.round(28 / Math.max(4, list.length)));
  return { pieces: list.map((p, i) => ({ platform: platforms[i % platforms.length], lang: langs[0], theme: clip(p.theme, 120), format: clip(p.format, 20), hook: clip(p.hook, 200), caption: clip(p.caption, 2000), cta: "", hashtags: tags(p.hashtags), date: new Date(start + i * gap * 86_400_000).toISOString().slice(0, 10) })) };
}

/** Draft short, editable carousel copy using only the studio's supplied facts. */
export async function draftSlides(brief, count, call = ask) {
  const n = Math.min(9, Math.max(1, Number(count) || 1));
  const j = await call(SYSTEM, `Idea de Cecilia: ${clip(brief, 1000)}
Escribe ${n} frases breves para un carrusel de arquitectura. Una pregunta o título inicial y luego ideas claras, sin inventar detalles. Cada frase máximo 95 caracteres. Devuelve JSON {"slides":[""]}.`);
  const slides = (Array.isArray(j.slides) ? j.slides : []).slice(0, n).map(v => clip(v, 95).replace(/\s+/g, " ").trim());
  if (!slides.length || slides.some(v => !v)) throw new Error("No se pudo preparar el texto del carrusel.");
  return slides.join("\n");
}
