"use client";
import { useCallback, useEffect, useState } from "react";

// What the browser may know about a connected account. Never a token.
export type ProviderId = "facebook" | "instagram" | "tiktok" | "youtube" | "whatsapp" | "gmail";
/** available = works now · review = authorized, awaiting platform approval · off = permission not granted · send_only = can send but not receive · n/a = this account type cannot do it here */
export type CapState = "available" | "review" | "off" | "send_only" | "n/a";
export interface AccountView {
  id: ProviderId; label: string; group: "social" | "messaging";
  /** none = not connected · demo = simulated account (nothing real behind it) · real = authorized with the platform */
  mode: "none" | "demo" | "real";
  state: "setup" | "not_connected" | "choose_page" | "connected" | "expired";
  /** Server settings that are still missing for a REAL connection (names only). */
  ready: boolean; missing: string[]; redirectUri: string; demoAllowed: boolean; reviewApproved: boolean;
  account?: { name: string; handle?: string }; pages?: { id: string; name: string }[];
  scopes: string[]; connectedAt?: string; expiresAt?: string | null;
  publish: CapState; messages: CapState;
  /** Media a post needs to use this account for publishing. */
  media: "imagen" | "video" | "texto";
  requested: { scope: string; why: string; set: "publish" | "messages" }[];
  notes: string[]; liveSend: boolean; livePublish: boolean;
}

export function useAccounts() {
  const [accounts, setAccounts] = useState<AccountView[] | null>(null);
  const [error, setError] = useState("");
  const [workspace, setWorkspace] = useState<"demo" | "real">("demo");
  const reload = useCallback(async () => {
    try {
      const r = await fetch("/api/dashboard/accounts", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as { accounts: AccountView[]; workspace: "demo" | "real" }; setAccounts(j.accounts); setWorkspace(j.workspace); setError("");
    } catch { setError("No se pudo leer el estado de las cuentas."); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { accounts, error, reload, workspace };
}
