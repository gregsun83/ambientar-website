"use client";
import { useEffect, useState } from "react";
import { useMeta, useWorkspace } from "./store";

/** Is Cecilia's Instagram (through Buffer) ready? "unavailable" = this view has no real connection (demo data or local open mode). */
export interface BufferStatus { state: "loading" | "connected" | "manual" | "none" | "error" | "unavailable" }
export function useBuffer(): BufferStatus {
  const ws = useWorkspace(), meta = useMeta();
  const [state, setState] = useState<BufferStatus["state"]>("loading");
  const live = ws === "real" && meta.protected;
  useEffect(() => {
    if (!live) { setState("unavailable"); return; }
    let on = true;
    setState("loading");
    fetch("/api/dashboard/buffer", { cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error();
      const j = (await r.json()) as { name: string | null; automatic: boolean };
      if (on) setState(!j.name ? "none" : j.automatic ? "connected" : "manual");
    }).catch(() => { if (on) setState("error"); });
    return () => { on = false; };
  }, [live]);
  return { state };
}
