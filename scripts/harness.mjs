// Starts the BUILT app (NEXT_DIST_DIR=.next-build) on a test port with a throwaway database. Local only.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
export const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "amb-verify-"));
export async function start(port, env = {}, nodeArgs = []) {
  const base = `http://localhost:${port}`;
  const child = spawn(process.execPath, [...nodeArgs, "node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    env: { ...process.env, NEXT_DIST_DIR: ".next-build", AMBIENTAR_DASHBOARD: "on", AMBIENTAR_SITE_URL: base, AMBIENTAR_DATA: "sqlite", AMBIENTAR_SESSION_SECRET: "local-test-secret-not-used-anywhere-else", INTEGRATION_ENC_KEY: Buffer.alloc(32, 7).toString("base64"), ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; child.stdout.on("data", (d) => (log += d)); child.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 120; i++) {
    try { await fetch(base + "/entrar"); return { base, child, log: () => log, stop: () => new Promise((r) => { child.on("exit", r); child.kill(); }) }; }
    catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  child.kill(); throw new Error("server did not start:\n" + log);
}
export const run = (script, args = []) => new Promise((r) => { const c = spawn(process.execPath, [script, ...args], { stdio: "inherit" }); c.on("exit", r); });
