import assert from "node:assert/strict";
import {
  deriveAutomationMetrics, evalAutomationCondition, automationPeriodRange, automationFrequencyMs,
  automationApplyToLevel, automationStatusMatches, automationWithinWindow, computeAutomationAmount,
} from "../src/lib/automation/core.ts";

const metrics = deriveAutomationMetrics({ spend: 100, revenue: 150, sales: 3, clicks: 20, impressions: 1000, ic: 5, budget: 50 });
assert.equal(metrics.cpa, 100 / 3);
assert.equal(metrics.roas, 1.5);
assert.equal(metrics.profit, 50);
assert.equal(metrics.roi, 0.5);
assert.ok(Math.abs(metrics.margin - 100 / 3) < 1e-9);
assert.equal(metrics.cpc, 5);
assert.equal(metrics.ctr, 2);
assert.equal(metrics.cpm, 100);
assert.equal(metrics.cpi, 20);
assert.equal(deriveAutomationMetrics({ spend: 0, revenue: 0, sales: 0, clicks: 0, impressions: 0, ic: 0, budget: null }).roas, null);

assert.equal(evalAutomationCondition(10, { metric: "spend", operator: "gte", value: 10, value_max: null }), true);
assert.equal(evalAutomationCondition(9, { metric: "spend", operator: "gte", value: 10, value_max: null }), false);
assert.equal(evalAutomationCondition(5, { metric: "roas", operator: "between", value: 6, value_max: 4 }), true);
assert.equal(evalAutomationCondition(null, { metric: "roas", operator: "lt", value: 1, value_max: null }), false);

const noonUtc = new Date("2026-12-03T12:00:00Z");
assert.deepEqual(automationPeriodRange("today", noonUtc), { from: "2026-12-03", to: "2026-12-03" });
assert.deepEqual(automationPeriodRange("yesterday", noonUtc), { from: "2026-12-02", to: "2026-12-02" });
assert.deepEqual(automationPeriodRange("7d", noonUtc), { from: "2026-11-27", to: "2026-12-03" });
assert.equal(automationFrequencyMs("15min"), 900000);
assert.equal(automationFrequencyMs("daily"), 86400000);

assert.deepEqual(automationApplyToLevel("paused_adsets"), { level: "adset", wantActive: false });
assert.equal(automationStatusMatches("PAUSED", false), true);
assert.equal(automationStatusMatches("ACTIVE", false), false);
assert.equal(automationStatusMatches("WITH_ISSUES", null), true);

// 01:30 UTC = 22:30 em Brasília; janela que cruza a meia-noite.
assert.equal(automationWithinWindow("22:00", "02:00", new Date("2026-12-03T01:30:00Z")), true);
assert.equal(automationWithinWindow("08:00", "18:00", new Date("2026-12-03T01:30:00Z")), false);
assert.equal(automationWithinWindow(null, null, noonUtc), true);

assert.equal(computeAutomationAmount("increase_budget", 50, 20, "percent", null, 55), 55);
assert.equal(computeAutomationAmount("decrease_budget", 50, 10, "fixed", 45, null), 45);
assert.equal(computeAutomationAmount("set_budget", 50, 70, "fixed", null, null), 70);
assert.equal(computeAutomationAmount("set_bid", 2, 150, "percent", null, null), 3);
assert.equal(computeAutomationAmount("pause", 50, 20, "percent", null, null), null);
console.log("automation-core: ok");
