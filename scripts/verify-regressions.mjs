// Runs the two earlier end-to-end checks against the current build. Usage (after `NEXT_DIST_DIR=.next-build next build`): node scripts/verify-regressions.mjs
import path from "node:path";
import { run, start, tmp } from "./harness.mjs";
let bad = 0;
const open = { AMBIENTAR_AUTH_MODE: "open", AMBIENTAR_DB_FILE: path.join(tmp, "open.db") };
let s = await start(3211, open); bad += await run("scripts/verify-persistence.mjs", ["write", s.base]); await s.stop();
s = await start(3211, open); bad += await run("scripts/verify-persistence.mjs", ["read", s.base]); await s.stop();
const db = path.join(tmp, "auth.db");
s = await start(3212, { AMBIENTAR_AUTH_MODE: "local", AMBIENTAR_AUTH_DEV_LINKS: "on", AMBIENTAR_DB_FILE: db, META_APP_ID: "fake-id", META_APP_SECRET: "fake-secret", META_VERIFY_TOKEN: "fake" });
bad += await run("scripts/verify-auth.mjs", [s.base, db]); await s.stop();
console.log(bad ? "REGRESSIONS FAILED" : "REGRESSIONS-OK"); process.exit(bad ? 1 : 0);
