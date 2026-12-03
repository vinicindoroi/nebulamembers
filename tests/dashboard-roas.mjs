import assert from "node:assert/strict";
import { dashboardInvestment, dashboardRoas, dashboardSpendRange } from "../src/lib/meta/dashboard-roas.ts";

assert.equal(dashboardRoas(54, 18), 3);
assert.equal(dashboardRoas(0, 18), 0);
assert.equal(dashboardRoas(54, 0), null);
assert.equal(dashboardRoas(54, null), null);
assert.equal(dashboardInvestment([{ spend: 100, currency: "BRL" }, { spend: 18, currency: "USD" }], "USD", { BRL: 0.2 }), 38);
assert.equal(dashboardInvestment([{ spend: 100, currency: "BRL" }], "USD", {}), null);
assert.deepEqual(dashboardSpendRange("today", new Date(2026, 11, 3, 2)), { from: "2026-12-03", to: "2026-12-03" });
assert.deepEqual(dashboardSpendRange(7, new Date(2026, 11, 3, 2)), { from: "2026-11-27", to: "2026-12-03" });
console.log("dashboard-roas ok");