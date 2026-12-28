// Rendering on the dedicated i7 with FFmpeg: branded vertical/square/wide videos and carousel slides from Cecilia's own photos and clips.
// Photos are shown complete over a soft blurred copy of themselves, so the architecture is never cropped or altered.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const FORMATS = { "9:16": [1080, 1920], "4:5": [1080, 1350], "1:1": [1080, 1080], "16:9": [1920, 1080] };
const OFFGRID = process.env.OFFGRID_DIR || "F:/OFFGRID_AI";
// Prefer the client's locally installed licensed brand fonts. Windows fonts are fallbacks.
function localFont(env, names, fallback) {
  if (process.env[env] && fs.existsSync(process.env[env])) return process.env[env];
  const dirs = ["C:/Windows/Fonts", path.join(process.env.LOCALAPPDATA || "", "Microsoft/Windows/Fonts")];
  for (const dir of dirs) {
    try {
      const match = fs.readdirSync(dir).find(f => names.some(n => f.toLowerCase().replace(/[^a-z0-9]/g, "").startsWith(n)) && /[.](ttf|otf)$/i.test(f));
      if (match) return path.join(dir, match);
    } catch { /* optional font directory */ }
  }
  return fallback;
}
const FONT_SERIF = localFont("AMBIENTAR_FONT_SERIF", ["comfortaa"], "C:/Windows/Fonts/georgia.ttf");
const FONT_SANS = localFont("AMBIENTAR_FONT_SANS", ["akzentica", "axzentica"], "C:/Windows/Fonts/segoeui.ttf");
const FONT_SUBTITLE = localFont("AMBIENTAR_FONT_SUBTITLE", ["balgin"], FONT_SANS);
const FONT_ACCENT = localFont("AMBIENTAR_FONT_ACCENT", ["beautysalon"], FONT_SERIF);
const profile = JSON.parse(fs.readFileSync(new URL("../lib/brand/ambientar.json", import.meta.url), "utf8"));
const ffColor = (hex) => `0x${hex.slice(1)}`;
const INK = ffColor(profile.palette[0].hex), PAPER = ffColor(profile.palette[4].hex), SAGE = ffColor(profile.palette[1].hex);
const PHOTO_S = 3.6, END_S = 2.8, FADE = 0.6, CLIP_MAX = 6;

export const run = (cmd, args, cwd, timeout = 15 * 60_000) => new Promise((ok, no) =>
  execFile(cmd, args, { cwd, timeout, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (e, out, err) => (e ? no(new Error(`${path.basename(cmd)}: ${String(err || e.message).trim().split("\n").slice(-4).join(" | ")}`)) : ok(out))));
export const probe = async (file) => JSON.parse(await run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]));

let encoderCache;
/** NVENC when the graphics card accepts it, otherwise the processor. */
export async function encoder() {
  if (!encoderCache) encoderCache = run("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=s=640x360:d=0.2", "-c:v", "h264_nvenc", "-f", "null", "-"]).then(() => "h264_nvenc", () => "libx264");
  return encoderCache;
}

function prepareFonts(dir) {
  fs.copyFileSync(FONT_SERIF, path.join(dir, "serif.ttf"));
  fs.copyFileSync(FONT_SANS, path.join(dir, "sans.ttf"));
  fs.copyFileSync(FONT_SUBTITLE, path.join(dir, "subtitle.ttf"));
  fs.copyFileSync(FONT_ACCENT, path.join(dir, "accent.ttf"));
}
/** Wrap to a width in characters; text goes through a file so no quoting or escaping is needed. */
export function wrap(text, width) {
  const lines = [""];
  for (const w of String(text).replace(/\s+/g, " ").trim().split(" ")) {
    const last = lines[lines.length - 1];
    if (last && (last + " " + w).length > width) lines.push(w); else lines[lines.length - 1] = last ? `${last} ${w}` : w;
  }
  return lines.join("\n");
}
const PRESETS = {
  editorial: { font: "serif", titleY: "h*0.80-text_h", accent: PAPER },
  technical: { font: "sans", titleY: "h*0.74-text_h", accent: ffColor(profile.palette[2].hex) },
  material: { font: "serif", titleY: "h*0.76-text_h", accent: "0xE5D2D3" },
};
const presetFor = (id) => Object.hasOwn(PRESETS, id) ? PRESETS[id] : PRESETS.editorial;
let textN = 0;
function text(dir, value, { font = "serif", size, color = "white", x = "(w-text_w)/2", y, box = true, width = 26 }) {
  const name = `t${++textN}.txt`;
  fs.writeFileSync(path.join(dir, name), wrap(value, width));
  return `drawtext=fontfile=${font}.ttf:textfile=${name}:expansion=none:fontsize=${size}:fontcolor=${color}:line_spacing=${Math.round(size * 0.3)}:text_align=C:x=${x}:y=${y}` +
    (box ? `:box=1:boxcolor=${INK}@0.92:boxborderw=${Math.round(size * 0.45)}` : "");
}
const frame = (W, H) => `split=2[a][b];[a]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=30:2,eq=brightness=-0.12[bg];[b]scale=${W}:${H}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1`;
const unit = (W, H) => Math.min(W, H) / 1080;

/** Small persistent brand line and optional labels, placed clear of the phone interface. */
function brand(dir, W, H, { conceptual, label }) {
  const u = unit(W, H), out = [text(dir, "AMBIENTAR", { size: Math.round(30 * u), y: Math.round(H * 0.06), box: true })];
  if (label) out.push(text(dir, label, { font: "sans", size: Math.round(44 * u), y: Math.round(H * 0.12) }));
  if (conceptual) out.push(text(dir, "Visualización conceptual", { font: "sans", size: Math.round(28 * u), x: "w-text_w-30", y: `h-${Math.round(H * 0.05)}` }));
  return out;
}
function endCard(dir, W, H, cta) {
  const u = unit(W, H);
  return [
    text(dir, "AMBIENTAR", { size: Math.round(96 * u), color: INK, y: "h/2-text_h-30", box: false }),
    text(dir, "Arquitectura sostenible · Panamá", { font: "subtitle", size: Math.round(36 * u), color: INK, y: "h/2+20", box: false, width: 40 }),
    text(dir, cta || "Escríbenos para una consulta", { font: "sans", size: Math.round(38 * u), color: PAPER, y: `h/2+${Math.round(150 * u)}`, width: 30 }),
  ];
}

async function narrationTrack(dir, script) {
  const sentences = String(script).replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean).slice(0, 12) ?? [];
  const py = `${OFFGRID}/post/venv/Scripts/python.exe`, voz = fileURLToPath(new URL("./voz.py", import.meta.url)), cues = [];
  let at = 0.4;
  for (const [i, s] of sentences.entries()) {
    const wav = `v${i}.wav`;
    await run(py, ["-I", voz, wav, s], dir);
    const d = Number((await probe(path.join(dir, wav))).format.duration);
    cues.push({ wav, text: s, start: at, end: at + d });
    at += d + 0.25;
  }
  return { cues, length: at + 0.4 };
}

/**
 * items: [{ path, video }]. options: { format, title, subtitle, cta, narration, music, beforeAfter, conceptual }.
 * Writes reel.mp4 and cover.jpg inside dir and returns their paths with what was used.
 */
export async function renderVideo(dir, items, o, onProgress = () => {}) {
  const [W, H] = FORMATS[o.format] ?? FORMATS["9:16"], u = unit(W, H);
  prepareFonts(dir);
  const voice = o.narration?.trim() ? await narrationTrack(dir, o.narration) : { cues: [], length: 0 };
  const segments = [];
  for (const [i, it] of items.entries()) {
    let seconds = PHOTO_S;
    if (it.video) seconds = Math.min(CLIP_MAX, Math.max(1.5, Number((await probe(it.path)).format.duration) || PHOTO_S));
    segments.push({ ...it, seconds });
  }
  // narration longer than the pictures: hold the photos longer rather than cutting the voice
  const base = segments.reduce((n, s) => n + s.seconds, 0) + END_S - FADE * segments.length;
  if (voice.length > base) { const photos = segments.filter((s) => !s.video), extra = (voice.length - base) / Math.max(1, photos.length); for (const p of photos) p.seconds += extra; }
  const enc = await encoder();
  const venc = enc === "h264_nvenc" ? ["-c:v", enc, "-preset", "p5", "-rc", "vbr", "-cq", "24", "-b:v", "0", "-maxrate", "8M", "-bufsize", "16M"] : ["-c:v", enc, "-preset", "veryfast", "-crf", "23"];
  const out = async (name, inputArgs, filter, seconds) => {
    await run("ffmpeg", ["-y", "-v", "error", ...inputArgs, "-filter_complex", filter, "-map", "[v]", "-t", seconds.toFixed(2), "-r", "30", ...venc, "-pix_fmt", "yuv420p", "-an", name], dir);
  };
  const parts = [];
  for (const [i, s] of segments.entries()) {
    onProgress(10 + Math.round((60 * i) / segments.length), `Preparando escena ${i + 1} de ${segments.length}`);
    const layers = brand(dir, W, H, { conceptual: o.conceptual, label: o.beforeAfter ? (i === 0 ? "ANTES" : i === segments.length - 1 ? "DESPUÉS" : "") : "" });
    if (i === 0 && o.title) { const p = presetFor(o.template); layers.push(text(dir, o.title, { font: p.font, color: p.accent, size: Math.round(64 * u), y: `h*0.70-text_h`, width: 24 })); }
    if (i === 0 && o.subtitle && !voice.cues.length) layers.push(text(dir, o.subtitle, { font: "sans", size: Math.round(38 * u), y: "h*0.73", width: 34 }));
    // a gentle push-in on photos; clips keep their own movement
    const zoom = s.video ? "" : `,scale=${W * 2}:${H * 2},zoompan=z='1+0.05*on/${Math.round(s.seconds * 30)}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=30`;
    const input = s.video ? ["-t", s.seconds.toFixed(2), "-i", s.path] : ["-loop", "1", "-framerate", "30", "-t", s.seconds.toFixed(2), "-i", s.path];
    const name = `s${i}.mp4`;
    await out(name, input, `[0:v]fps=30,${frame(W, H)}${zoom},format=yuv420p,${layers.join(",")}[v]`, s.seconds);
    parts.push({ name, seconds: s.video ? Number((await probe(path.join(dir, name))).format.duration) : s.seconds });
  }
  await out("end.mp4", ["-f", "lavfi", "-i", `color=c=${PAPER}:s=${W}x${H}:r=30:d=${END_S}`], `[0:v]drawbox=x=iw/2-90:y=ih/2-4:w=180:h=4:color=${SAGE}:t=fill,${endCard(dir, W, H, o.cta).join(",")}[v]`, END_S);
  parts.push({ name: "end.mp4", seconds: END_S });

  onProgress(75, "Uniendo escenas y sonido");
  const args = ["-y", "-v", "error"], filters = [];
  for (const p of parts) args.push("-i", p.name);
  let prev = "0:v", offset = 0;
  for (let i = 1; i < parts.length; i++) {
    offset += parts[i - 1].seconds - FADE;
    filters.push(`[${prev}][${i}:v]xfade=transition=fade:duration=${FADE}:offset=${offset.toFixed(3)}[x${i}]`);
    prev = `x${i}`;
  }
  const total = offset + parts[parts.length - 1].seconds;
  const subs = voice.cues.map((c) => `${text(dir, c.text, { font: "sans", size: Math.round(42 * u), y: "h*0.78-text_h/2", width: 30 })}:enable='between(t,${c.start.toFixed(2)},${c.end.toFixed(2)})'`);
  filters.push(`[${prev}]${subs.length ? subs.join(",") : "null"}[v]`);

  let n = parts.length;
  const audio = [];
  let music = false;
  if (o.music) {
    onProgress(78, "Creando música original");
    await run("python", ["-I", `${OFFGRID}/tools/audio_synth.py`, "music", "ambient", "music.wav", "--dur", String(Math.ceil(total))], dir);
    args.push("-i", "music.wav");
    filters.push(`[${n}:a]volume=${voice.cues.length ? 0.18 : 0.6},afade=t=out:st=${Math.max(0, total - 1.5).toFixed(2)}:d=1.5[m]`);
    audio.push("[m]"); n++; music = true;
  }
  for (const [i, c] of voice.cues.entries()) {
    args.push("-i", c.wav);
    filters.push(`[${n}:a]adelay=${Math.round(c.start * 1000)}:all=1[n${i}]`);
    audio.push(`[n${i}]`); n++;
  }
  if (audio.length) filters.push(`${audio.join("")}amix=inputs=${audio.length}:normalize=0:dropout_transition=0,apad,aresample=48000[a]`);
  else { args.push("-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"); filters.push(`[${n}:a]anull[a]`); }
  await run("ffmpeg", [...args, "-filter_complex", filters.join(";"), "-map", "[v]", "-map", "[a]", "-t", total.toFixed(2), ...venc, "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-ac", "2", "-movflags", "+faststart", "reel.mp4"], dir);
  await run("ffmpeg", ["-y", "-v", "error", "-ss", "1.2", "-i", "reel.mp4", "-frames:v", "1", "-q:v", "3", "cover.jpg"], dir);
  return { video: path.join(dir, "reel.mp4"), cover: path.join(dir, "cover.jpg"), seconds: total, width: W, height: H, encoder: enc, narrated: voice.cues.length > 0, music };
}

/** One JPEG slide per photo (title on the first) plus a closing brand slide. */
export async function renderCarousel(dir, items, o, onProgress = () => {}) {
  const [W, H] = FORMATS[o.format] ?? FORMATS["4:5"], u = unit(W, H), files = [];
  prepareFonts(dir);
  const preset = presetFor(o.template);
  const shots = items.slice(0, 9);                       // Instagram carousels hold 10: nine photos and the closing slide
  for (const [i, it] of shots.entries()) {
    onProgress(10 + Math.round((70 * i) / shots.length), `Diapositiva ${i + 1} de ${shots.length + 1}`);
    const layers = brand(dir, W, H, { conceptual: o.conceptual, label: o.beforeAfter ? (i === 0 ? "ANTES" : i === shots.length - 1 ? "DESPUÉS" : "") : "" });
    const slideText = String(o.slideTexts || "").split(/\r?\n/)[i]?.trim().slice(0, 120);
    const heading = i === 0 ? (o.title || slideText) : slideText;
    if (heading) layers.push(text(dir, heading, { font: preset.font, color: preset.accent, size: Math.round(62 * u), y: preset.titleY, width: 24 }));
    if (i === 0 && o.subtitle) layers.push(text(dir, o.subtitle, { font: "sans", size: Math.round(36 * u), y: "h*0.83", width: 36 }));
    const name = `slide-${i + 1}.jpg`;
    await run("ffmpeg", ["-y", "-v", "error", "-i", it.path, "-filter_complex", `[0:v]${frame(W, H)},${layers.join(",")}[v]`, "-map", "[v]", "-frames:v", "1", "-q:v", "3", name], dir);
    files.push(path.join(dir, name));
  }
  const last = `slide-${files.length + 1}.jpg`;
  await run("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", `color=c=${PAPER}:s=${W}x${H}:d=1`, "-vf", endCard(dir, W, H, o.cta).join(","), "-frames:v", "1", "-q:v", "3", last], dir);
  files.push(path.join(dir, last));
  return { slides: files, width: W, height: H };
}
