export const instagramHandle = "ambientar_arquitectura";
export type BufferChannel = { id: string; name: string; service: string; type: string; isDisconnected: boolean };
export type Channels = Partial<Record<"instagram" | "facebook" | "tiktok" | "youtube", { id: string; name: string; automatic: boolean }>>;

export async function bufferQuery<T>(key: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch("https://api.buffer.com", {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) throw new Error("Buffer no aceptó la solicitud. Revisa la clave y sus permisos.");
  const result = await response.json();
  if (result.errors?.length || !result.data) throw new Error("Buffer no pudo verificar la solicitud.");
  return result.data;
}

/** Ambientar's channels in the owner's Buffer. The Instagram one must be @ambientar_arquitectura, which proves this is her account. */
export async function findChannels(key: string) {
  const { account } = await bufferQuery<{ account: { organizations: { id: string }[] } }>(key, "{ account { organizations { id } } }");
  for (const org of account.organizations) {
    const { channels } = await bufferQuery<{ channels: BufferChannel[] }>(key,
      "query($input: ChannelsInput!) { channels(input: $input) { id name service type isDisconnected } }",
      { input: { organizationId: org.id, filter: { isLocked: false } } });
    const live = channels.filter((c) => !c.isDisconnected);
    const ig = live.find((c) => c.service === "instagram" && c.name.replace(/^@/, "").toLowerCase() === instagramHandle);
    if (!ig) continue;
    const found: Channels = { instagram: { id: ig.id, name: instagramHandle, automatic: ig.type !== "profile" } };
    for (const s of ["facebook", "tiktok", "youtube"] as const) {
      const c = live.find((x) => x.service === s);
      if (c) found[s] = { id: c.id, name: c.name, automatic: c.type !== "profile" && c.type !== "group" };
    }
    return { org: org.id, channel: ig.id, name: instagramHandle, automatic: ig.type !== "profile", channels: found };
  }
  return null;
}
