// Local rehearsal server for walkthroughs and the guide screenshots: built app, throwaway database, Buffer MOCKED. Prints a one-time sign-in link.
// Usage (after `NEXT_DIST_DIR=.next-build next build`): node scripts/demo-server.mjs [port]
import path from "node:path";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { start, tmp } from "./harness.mjs";
const port = Number(process.argv[2] ?? 3220), log = path.join(tmp, "buffer.jsonl");
fs.writeFileSync(log, "");
const s = await start(port, { AMBIENTAR_AUTH_MODE: "local", AMBIENTAR_AUTH_DEV_LINKS: "on", AMBIENTAR_DB_FILE: path.join(tmp, "demo.db"), AMBIENTAR_MOCK_LOG: log, AMBIENTAR_SITE_URL: "https://panel.test", AMBIENTAR_WORKER_TOKEN: "local-test-worker-token-0123456789" },
  ["--import", pathToFileURL(path.resolve("scripts/mock-buffer.mjs")).href]);
const r = await fetch(s.base + "/api/auth/request", { method: "POST", headers: { "content-type": "application/json", origin: s.base }, body: JSON.stringify({ email: "ambientar.pty@gmail.com" }) });
const link = new URL((await r.json()).devLink);
console.log("SIGNIN " + s.base + link.pathname + link.search);
console.log("MOCKLOG " + log);
console.log("WORKER AMBIENTAR_WORKER_URL=" + s.base + " AMBIENTAR_WORKER_TOKEN=local-test-worker-token-0123456789 node worker/worker.mjs");
