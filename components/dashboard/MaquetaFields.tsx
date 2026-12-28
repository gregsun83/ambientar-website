"use client";
import selva from "@/worker/maquetas/selva.json";
import playa from "@/worker/maquetas/playa.json";
import { MAX_CAPTION, MAX_LINE, SCENE_COUNT } from "@/lib/maqueta.mjs";
import { input } from "./ui";

export type Landscape = "selva" | "playa";
export interface MaquetaText { captions: string[][]; script: string[] }
const fromConfig = (c: typeof selva): MaquetaText => ({ captions: c.captions.map((p) => [...p]), script: c.script.map((s) => String(s[2])) });
export const defaultMaqueta = (): Record<Landscape, MaquetaText> => ({ selva: fromConfig(selva), playa: fromConfig(playa) });

/** Post text proposed with each landscape (from the pilot's scripts). Cecilia edits it before saving the draft. */
export const MAQUETA_CAPTION: Record<Landscape, string> = {
  selva: "¿Cruzarías una quebrada con maletas cada vez que llegas a tu cabaña? Ahora imagina ese recorrido con ropa de cama, provisiones y lluvia.\n\nEn esta maqueta cambiamos las tres cabañas de orilla. Así podemos comparar dos recorridos antes de dibujar un solo plano definitivo. En un terreno real aún habría que estudiar cómo cambia el cauce, qué se permite y cuánto cuesta cada alternativa.\n\n¿Tienes un terreno para un proyecto ecoturístico? Escríbenos en ambientarpanama.com para evaluar tu idea.\n\nMaqueta conceptual de Ambientar. No representa una obra construida.",
  playa: "¿Qué verías desde tu terraza si todos tuvieran que pasar frente a ella para llegar a la playa?\n\nEn este ejercicio movemos las cabañas y llevamos el sendero por detrás. La vista, la privacidad y el acceso se estudian juntos. La marea que ves es ilustrativa. Cada terreno requiere su propia evaluación.\n\n¿Tienes un terreno para un proyecto ecoturístico? Escríbenos en ambientarpanama.com para evaluar tu idea.\n\nMaqueta conceptual de Ambientar. No representa una obra construida.",
};

const time = (s: number) => `0:${String(Math.floor(s)).padStart(2, "0")}`;

export function MaquetaFields({ landscape, setLandscape, text, setText, narrate, setNarrate }: {
  landscape: Landscape; setLandscape: (v: Landscape) => void; text: MaquetaText; setText: (v: MaquetaText) => void; narrate: boolean; setNarrate: (v: boolean) => void;
}) {
  const starts = (landscape === "playa" ? playa : selva).script.map((s) => Number(s[0]));
  return (
    <div className="space-y-4" data-testid="maqueta-fields">
      <fieldset><legend className="mb-1 text-sm font-medium">Paisaje</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["selva", "playa"] as const).map((l) => <button key={l} type="button" aria-pressed={landscape === l} onClick={() => setLandscape(l)} data-testid={`maqueta-${l}`}
            className={`min-h-14 rounded-xl border-2 text-sm font-medium ${landscape === l ? "border-olive bg-sage/15" : "border-warmGray/50"}`}>{l === "selva" ? "Selva" : "Playa"}</button>)}
        </div></fieldset>
      <p className="text-sm text-charcoal/70">Video vertical de 42 segundos con maqueta animada y música original. No necesitas subir fotos. Los rótulos pequeños sobre la maqueta y «ambientarpanama.com» no cambian.</p>
      <label className="flex min-h-9 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5 shrink-0 accent-olive" checked={narrate} onChange={(e) => setNarrate(e.target.checked)} data-testid="maqueta-narrate" />
        Narración en español (si la voz falla, el video sale con música y títulos)</label>
      <ol className="space-y-2">
        {text.captions.map((pair, i) => <li key={`${landscape}-${i}`} className="space-y-2 rounded-xl bg-parchment p-3">
          <p className="text-sm font-semibold">{i < SCENE_COUNT ? `Escena ${i + 1} · ${time(starts[i])}` : "Cierre"}</p>
          {pair.map((line, j) => <input key={j} className={input} value={line} maxLength={MAX_CAPTION} aria-label={`Texto en pantalla ${j + 1}, ${i < SCENE_COUNT ? `escena ${i + 1}` : "cierre"}`}
            onChange={(e) => setText({ ...text, captions: text.captions.map((p, n) => (n === i ? p.map((v, m) => (m === j ? e.target.value : v)) : p)) })} />)}
          {i < SCENE_COUNT && <label className="block text-xs text-charcoal/70">Narración
            <textarea className={`${input} mt-1 min-h-16`} value={text.script[i]} maxLength={MAX_LINE}
              onChange={(e) => setText({ ...text, script: text.script.map((v, n) => (n === i ? e.target.value : v)) })} /></label>}
        </li>)}
      </ol>
    </div>
  );
}
