import { cookies } from "next/headers";
import type { Workspace } from "./db";

export const WS_COOKIE = "amb_ws";
/** Which dataset this request works on. Defaults to the demo workspace so the walkthrough keeps working. Never inferred from the body. */
export function getWs(): Workspace { return cookies().get(WS_COOKIE)?.value === "real" ? "real" : "demo"; }
