export const instagramHandle = "ambientar_arquitectura";
export type BufferChannel = { id: string; name: string; service: string; type: string; isDisconnected: boolean };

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

export async function findInstagram(key: string) {
  const { account } = await bufferQuery<{ account: { organizations: { id: string }[] } }>(key, "{ account { organizations { id } } }");
  for (const org of account.organizations) {
    const { channels } = await bufferQuery<{ channels: BufferChannel[] }>(key,
      "query($input: ChannelsInput!) { channels(input: $input) { id name service type isDisconnected } }",
      { input: { organizationId: org.id, filter: { isLocked: false } } });
    const channel = channels.find(c => c.service === "instagram" && !c.isDisconnected && c.name.replace(/^@/, "").toLowerCase() === instagramHandle);
    if (channel) return { org: org.id, channel: channel.id, name: instagramHandle, automatic: channel.type !== "profile" };
  }
  return null;
}
