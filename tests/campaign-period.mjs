import assert from "node:assert/strict";
import { campaignPeriodRange } from "../src/lib/campaign-period.ts";
const now = new Date(2026, 11, 2, 20, 36);
assert.deepEqual(campaignPeriodRange("custom", "2026-11-10", "2026-11-29", now), { from: "2026-11-10", to: "2026-11-29" });
assert.deepEqual(campaignPeriodRange("today", undefined, undefined, now), { from: "2026-12-02", to: "2026-12-02" });
assert.deepEqual(campaignPeriodRange("yesterday", undefined, undefined, now), { from: "2026-12-01", to: "2026-12-01" });
assert.deepEqual(campaignPeriodRange("7d", undefined, undefined, now), { from: "2026-11-26", to: "2026-12-02" });
assert.deepEqual(campaignPeriodRange("30d", undefined, undefined, now), { from: "2026-11-03", to: "2026-12-02" });
console.log("Campaign custom period tests passed");