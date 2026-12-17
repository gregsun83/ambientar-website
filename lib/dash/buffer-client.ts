"use client";
import { useEffect, useState } from "react";
import { useMeta, useWorkspace } from "./store";

/** Is Cecilia's Instagram (through Buffer) ready, and which other channels did she connect? "unavailable" = no real connection in this view. */
export interface BufferStatus { state: "loading" | "connected" | "manual" | "none" | "error" | "unavailable"; channels: Record<string, { name: string; automatic: boolean }> }
export function useBuffer(): BufferStatus {
  const ws = useWorkspace(), meta = useMeta();
  const [status, setStatus] = useState<BufferStatus>({ state: "loading", channels: {} });
  const live = ws === "real" && meta.protected;
  useEffect(() => {
    if (!live) { setStatus({ state: "unavailable", channels: {} }); return; }
    let on = true;
    setStatus({ state: "loading", channels: {} });
    fetch("/api/dashboard/buffer", { cache: "no-store" }).then(async (r) => {
      if (!r.ok) throw new Error();
      const j = (await r.json()) as { name: string | null; automatic: boolean; channels?: BufferStatus["channels"] };
      if (on) setStatus({ state: !j.name ? "none" : j.automatic ? "connected" : "manual", channels: j.channels ?? {} });
    }).catch(() => { if (on) setStatus({ state: "error", channels: {} }); });
    return () => { on = false; };
  }, [live]);
  return status;
}
