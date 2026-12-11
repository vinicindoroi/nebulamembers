import assert from "node:assert/strict";
import { trackerRange, customRangeError, deltaTone } from "../src/lib/funnel-tracker/period.ts";

const now = new Date(2026, 11, 11, 15, 30);
const today = trackerRange("today", "", "", now);
assert.equal(new Date(today.from).getHours(), 0);
assert.equal(new Date(today.compare.to).getDate(), 10);
assert.equal(new Date(today.compare.to).getHours(), 15);

const week = trackerRange("7d", "", "", now);
assert.equal(new Date(week.from).getDate(), 5);
assert.equal(new Date(week.compare.from).getDate(), 28); // 28/nov

assert.equal(trackerRange("custom", "", "", now), null);
assert.equal(trackerRange("custom", "2026-12-10", "2026-12-01", now), null);
const c = trackerRange("custom", "2026-12-01", "2026-12-03", now);
assert.equal(new Date(c.compare.from).getDate(), 28);
assert.equal(new Date(c.compare.to).getDate(), 30);
assert.equal(customRangeError("2026-12-01", ""), "Escolha a data inicial e a final.");
assert.equal(customRangeError("2026-12-01", "2026-12-01"), null);

assert.equal(deltaTone(10, undefined), null);
assert.deepEqual(deltaTone(12, 10), { rel: 20, diff: 2, good: true });
assert.equal(deltaTone(12, 10, true).good, false);
assert.equal(deltaTone(8, 10, true).good, true);
assert.equal(deltaTone(3, 0).rel, null);
console.log("funnel-tracker-period: ok");
