// Test-only preload: answers Buffer's API inside the test server so nothing ever leaves this machine. Records each call in AMBIENTAR_MOCK_LOG.
import fs from "node:fs";
const real = globalThis.fetch;
const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
globalThis.fetch = async (input, init) => {
  const url = String(input?.url ?? input);
  if (!/^https:\/\/(api|uploads)\.buffer\.com/.test(url)) return real(input, init);
  const body = JSON.parse(init.body);
  fs.appendFileSync(process.env.AMBIENTAR_MOCK_LOG, JSON.stringify({ url, body }) + "\n");
  if (url.startsWith("https://uploads.")) return json({ id: "asset-1", status: "ready" });
  if (body.query.includes("deletePost")) return json({ data: { deletePost: { __typename: "DeletePostSuccess" } } });
  if (body.query.includes("post(input")) return json({ data: { post: { status: "sent", sentAt: "2026-12-16T15:00:00Z", externalLink: "https://www.instagram.com/p/demo/", error: null, metrics: [] } } });
  if (body.query.includes("createPost")) return json({ data: { createPost: body.variables.input.text.includes("RECHAZAR") ? { message: "no" } : { post: { id: "buf-1" } } } });
  if (body.query.includes("channels")) return json({ data: { channels: [{ id: "ch-1", name: "ambientar_arquitectura", service: "instagram", type: "business", isDisconnected: false }] } });
  return json({ data: { account: { organizations: [{ id: "org-1" }] } } });
};
