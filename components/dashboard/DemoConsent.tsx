"use client";
import { useRouter } from "next/navigation";
import { useAccounts } from "@/lib/dash/accounts-client";
import { DemoBadge, btn, btnGhost, card } from "./ui";

/** A SIMULATED platform consent screen. It stands in for the real one (Meta, TikTok, Google) when that platform is not configured yet. */
export function DemoConsent({ id, set }: { id: string; set: "publish" | "messages" }) {
  const { accounts } = useAccounts();
  const router = useRouter();
  const a = accounts?.find((x) => x.id === id);
  if (!a) return null;
  const perms = a.requested.filter((r) => set === "messages" || r.set === "publish");
  async function allow() {
    const r = await fetch(`/api/dashboard/accounts/${id}/demo`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ set }) });
    const j = (await r.json().catch(() => ({}))) as { code?: string };
    router.push(`/dashboard/cuentas?c=${id}:${r.ok ? j.code : "failed"}`);
  }
  return (
    <div className={`${card} mx-auto max-w-lg space-y-4`} data-testid="demo-consent">
      <DemoBadge>Pantalla simulada · no es {a.label}</DemoBadge>
      <h1 className="font-serif text-2xl">AMBIENTAR quiere acceder a tu cuenta de {a.label}</h1>
      <p className="text-sm text-charcoal/70">Así se vería la pantalla de autorización de la plataforma. En la conexión real, esta pantalla es la de la propia plataforma y tú eliges qué permitir. Aquí no se contacta a ninguna plataforma y no se crea ninguna credencial real.</p>
      <ul className="space-y-1 text-sm">{perms.map((p) => <li key={p.scope} className="rounded-lg bg-parchment px-3 py-2"><code className="text-xs">{p.scope.replace("https://www.googleapis.com/auth/", "")}</code><br />{p.why}</li>)}</ul>
      <div className="flex gap-3"><button type="button" className={btn} onClick={allow} data-testid="demo-allow">Permitir (demo)</button><button type="button" className={btnGhost} onClick={() => router.push(`/dashboard/cuentas?c=${id}:denied`)} data-testid="demo-deny">Cancelar</button></div>
    </div>
  );
}
