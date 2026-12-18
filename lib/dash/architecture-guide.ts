export const STRATEGY = [
  { platform: "Instagram", format: "Carrusel de detalles o Reel de un proyecto", idea: "Muestra una decisión de diseño y cómo beneficia al espacio.", days: [2, 4], time: "18:00" },
  { platform: "Facebook", format: "Álbum o video de proyecto", idea: "Explica el proceso y termina con una invitación a consultar.", days: [2, 6], time: "12:30" },
  { platform: "TikTok", format: "Video vertical breve", idea: "Responde una pregunta sobre diseño, permisos o remodelación.", days: [3, 5], time: "18:30" },
  { platform: "YouTube", format: "Short o recorrido en video", idea: "Muestra un recorrido real o explica una decisión de diseño.", days: [6], time: "10:00" },
] as const;

/** Panama has UTC-5 year-round. Return trial slots strictly after the supplied time. */
export function trialSlots(days: readonly number[], time: string, now: number): string[] {
  const [hour, minute] = time.split(":").map(Number);
  const local = new Date(now - 5 * 3600000);
  const start = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hour + 5, minute);
  return Array.from({ length: 8 }, (_, i) => start + i * 86400000)
    .filter(t => t > now && days.includes(new Date(t - 5 * 3600000).getUTCDay()))
    .slice(0, 2).map(t => new Date(t).toISOString());
}
