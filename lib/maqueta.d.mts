export const MAQUETA_TEMPLATE: "ambientar-aip-v1";
export const LANDSCAPES: readonly ["selva", "playa"];
export const SCENE_COUNT: number;
export const MAX_CAPTION: number;
export const MAX_LINE: number;
export function cleanMaqueta(input: unknown): { template: string; landscape: "selva" | "playa"; narrate: boolean; captions: string[][]; script: string[] };
