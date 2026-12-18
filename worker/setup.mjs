// Creates this computer's worker token. The token stays here; only its SHA-256 goes to the database.
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const file = path.join(os.homedir(), ".ambientar-worker.json");
if (!process.argv.includes("--i7")) {
  console.error("Run node worker/setup.mjs --i7 on the dedicated i7 only.");
  process.exit(2);
}
const conf = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { url: "https://ambientarpanama.com", token: randomBytes(32).toString("base64url") };
conf.role = "i7";
conf.host = os.hostname();
fs.writeFileSync(file, JSON.stringify(conf, null, 1), { mode: 0o600 });
const hash = createHash("sha256").update(conf.token).digest("hex");
console.log(`Saved ${file}\nRun this in the Supabase SQL editor:\ninsert into architecture.app_credentials values ('ambientar_worker','${hash}') on conflict (app) do update set key_hash=excluded.key_hash;`);
