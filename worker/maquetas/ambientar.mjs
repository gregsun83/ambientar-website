// Ambientar's "Maqueta de ecoturismo" on the i7: an original animated site study, 42 s, vertical. No server, accounts or network.
// Narration is optional: if the local Piper voice cannot be used, the video is made with music and titles and says why.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { cleanMaqueta } from "../../lib/maqueta.mjs";
import { animate } from "./render.mjs";
import { finish, narrate } from "./finish.mjs";

const home = path.dirname(fileURLToPath(import.meta.url));

/** dir must be an empty working folder for this job. */
export async function renderSiteStudy(dir, input, report = () => {}, log = () => {}) {
  const wanted = cleanMaqueta(input);
  const base = JSON.parse(fs.readFileSync(path.join(home, `${wanted.landscape}.json`), "utf8"));
  const cfg = { ...base, captions: wanted.captions, script: base.script.map(([a, b], i) => [a, b, wanted.script[i]]) };
  let voices = [], note = "";
  if (wanted.narrate) {
    await report(2, "Grabando la voz");   // before the slow animation, so a long sentence is found early
    try { voices = await narrate(cfg, dir); }
    catch (e) {
      log(`voz no disponible: ${e.message}`);
      note = `Se hizo sin voz, con música y títulos. ${e.spanish ?? "La voz del equipo no respondió."}`;
    }
  }
  const raw = path.join(dir, "site-raw.mp4"), video = path.join(dir, "site.mp4"), cover = path.join(dir, "site.jpg");
  await animate(cfg, raw, (p, message) => report(4 + Math.floor(p * 0.68), message));
  await report(74, "Preparando audio y títulos");
  await finish(cfg, raw, video, voices, dir);
  await promisify(execFile)("ffmpeg", ["-loglevel", "error", "-y", "-ss", "1.2", "-i", video, "-frames:v", "1", "-q:v", "2", cover], { windowsHide: true });
  return { video, cover, width: 1080, height: 1920, seconds: 42, narrated: voices.length > 0, music: true, note };
}
