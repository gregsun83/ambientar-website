import assert from "node:assert/strict";
import { trialSlots, STRATEGY } from "../lib/dash/architecture-guide.ts";
const now = Date.parse("2026-12-18T00:00:00Z");
for (const s of STRATEGY) {
  const slots = trialSlots(s.days, s.time, now);
  assert.ok(slots.length > 0 && slots.every(t => Date.parse(t) > now));
  assert.deepEqual([...slots].sort(), slots);
  for (const slot of slots) {
    const local = new Date(Date.parse(slot) - 5 * 3600000);
    assert.ok((s.days as readonly number[]).includes(local.getUTCDay()));
    assert.equal(local.toISOString().slice(11,16), s.time);
  }
}
assert.deepEqual(trialSlots([2], "18:00", Date.parse("2026-12-16T00:00:00Z"))[0], "2026-12-16T23:00:00.000Z");
console.log("Architecture trial schedule checks passed");
