import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { titles } from "./titulos.mjs";

const home = path.dirname(fileURLToPath(import.meta.url));
const run = promisify(execFile);
const quiet = { windowsHide: true, timeout: 5 * 60_000 };

/** One Piper recording per scene, sped up at most 32 % to fit. Throws if the voice is missing or a sentence is too long. */
export async function narrate(cfg, dir) {
  const og = process.env.OFFGRID_DIR || "F:/OFFGRID_AI";
  const py = path.join(og, "post/venv/Scripts/python.exe"), script = path.join(og, "tools/piper_say.py");
  if (!fs.existsSync(py) || !fs.existsSync(script)) throw new Error("piper no instalado");
  const voices = [];
  for (const [i, [start, end, text]] of cfg.script.entries()) {
    const wav = path.join(dir, `voz${i}.wav`);
    await run(py, ["-I", script, "es_MX-claude-high", wav, text], { ...quiet, cwd: dir });
    const duration = Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", wav], quiet)).stdout.trim());
    const rate = Math.max(1, duration / (end - start));
    if (!Number.isFinite(rate) || rate > 1.32) throw Object.assign(new Error(`frase ${i + 1} dura ${duration}s`), { spanish: `Acorta la narración de la escena ${i + 1}.` });
    voices.push({ wav, rate, start });
  }
  return voices;
}

export async function finish(cfg, raw, out, voices, dir) {
  const args = ["-loglevel", "error", "-y", "-i", raw, "-i", path.join(home, "fondo.m4a")];
  const filter = [], labels = [];
  fs.writeFileSync(path.join(dir, "sub.ass"), titles(cfg));
  fs.cpSync(path.join(home, "fonts"), path.join(dir, "fonts"), { recursive: true });
  for (const [i, v] of voices.entries()) {
    args.push("-i", v.wav);
    filter.push(`[${i + 2}:a]atempo=${v.rate},loudnorm=I=-16:TP=-2:LRA=7,aresample=48000,adelay=${Math.round(v.start * 1000)}:all=1[v${i}]`);
    labels.push(`[v${i}]`);
  }
  filter.push(`[1:a]loudnorm=I=${labels.length ? "-27" : "-16"}:TP=-2:LRA=8,aresample=48000,afade=t=out:st=40.6:d=1.4[m]`);
  filter.push(`[m]${labels.join("")}amix=inputs=${1 + labels.length}:normalize=0:duration=first,alimiter=limit=0.95:level=0[a]`);
  args.push("-filter_complex", filter.join(";"), "-map", "0:v", "-map", "[a]", "-vf", "ass=sub.ass:fontsdir=fonts",
    // capped bitrate keeps the 42 s file well under the dashboard's 80 MB limit
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-maxrate", "6M", "-bufsize", "12M", "-threads", "6", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", "42", "-movflags", "+faststart", out);
  await run("ffmpeg", args, { ...quiet, timeout: 15 * 60_000, cwd: dir });
}
