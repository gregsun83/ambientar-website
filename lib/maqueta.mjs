// "Maqueta de ecoturismo": the rules shared by the website (which authorizes a request) and the i7 worker (which renders it).
export const MAQUETA_TEMPLATE = "ambientar-aip-v1";
export const LANDSCAPES = ["selva", "playa"];
export const SCENE_COUNT = 10;          // narrated scenes; the captions have one more pair for the closing card
export const MAX_CAPTION = 34, MAX_LINE = 110;

const clean = (s) => (typeof s === "string" ? s.replace(/[{}\\\s]+/g, " ").trim() : "");
function line(value, max, what) {
  const s = clean(value);
  if (!s) throw new Error(`Falta ${what}.`);
  if (s.length > max) throw new Error(`Acorta ${what}: máximo ${max} letras.`);
  return s;
}

/** Keeps only the known fields. Throws a message Cecilia can act on. */
export function cleanMaqueta(input) {
  if (!LANDSCAPES.includes(input?.landscape)) throw new Error("Elige selva o playa.");
  const { captions, script } = input;
  if (!Array.isArray(captions) || captions.length !== SCENE_COUNT + 1 || !Array.isArray(script) || script.length !== SCENE_COUNT)
    throw new Error("Faltan textos de la maqueta. Vuelve a abrir el formulario.");
  return {
    template: MAQUETA_TEMPLATE, landscape: input.landscape, narrate: input.narrate === true,
    captions: captions.map((pair, i) => [0, 1].map((j) => line(pair?.[j], MAX_CAPTION, `el texto ${j + 1} de la escena ${i + 1}`))),
    script: script.map((s, i) => line(s, MAX_LINE, `la narración de la escena ${i + 1}`)),
  };
}
