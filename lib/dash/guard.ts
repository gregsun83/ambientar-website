import { NextResponse } from "next/server";
import { getAccess, type Access } from "./access";

/** Every dashboard API starts here: a verified session with membership (or the local open demo), and for writes a same-origin request. */
export async function guard(req?: Request): Promise<{ a: Access } | { res: NextResponse }> {
  const a = await getAccess();
  if (!a) return { res: NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } }) };
  if (req && a.protected && req.method !== "GET" && req.method !== "HEAD") {
    const o = req.headers.get("origin"), h = req.headers.get("host");
    if (!o || !h || new URL(o).host !== h) return { res: NextResponse.json({ error: "bad_origin" }, { status: 403 }) };
  }
  return { a };
}
