import assert from "node:assert/strict";
import { dashboardInvestment, dashboardRoas, dashboardSpendRange, dashboardStripeRoas } from "../src/lib/meta/dashboard-roas.ts";
import { money, moneyMajor } from "../src/components/stripe/format.ts";

assert.equal(dashboardRoas(54, 18), 3);
assert.equal(dashboardRoas(0, 18), 0);
assert.equal(dashboardRoas(54, 0), null);
assert.equal(dashboardRoas(54, null), null);
assert.equal(dashboardInvestment([{ spend: 100, currency: "BRL" }, { spend: 18, currency: "USD" }], "USD", { BRL: 0.2 }), 38);
assert.equal(dashboardInvestment([{ spend: 100, currency: "BRL" }], "USD", {}), null);
assert.deepEqual(dashboardSpendRange("today", new Date(2026, 11, 3, 2)), { from: "2026-12-03", to: "2026-12-03" });
assert.deepEqual(dashboardSpendRange(7, new Date(2026, 11, 3, 2)), { from: "2026-11-27", to: "2026-12-03" });
console.log("dashboard-roas ok");
assert.ok(Math.abs(dashboardStripeRoas(5400, 21.33, "USD") - 2.531645569620253) < 1e-10);
assert.equal(dashboardStripeRoas(0, 21.33, "USD"), 0);
assert.equal(dashboardStripeRoas(5400, 0, "USD"), null);
assert.equal(dashboardStripeRoas(5400, null, "USD"), null);
assert.equal(dashboardStripeRoas(5400, 1800, "JPY"), 3);
assert.equal(moneyMajor(21.33, "USD"), money(2133, "USD"));
assert.notEqual(moneyMajor(21.33, "USD"), money(21.33, "USD"));
console.log("Stripe minor units versus Meta major units ok");{
  const { dashboardRevenueMajor } = await import("../src/lib/meta/dashboard-roas.ts");
  const assert = (await import("node:assert/strict")).default;
  assert.equal(dashboardRevenueMajor(10000, "USD", [{ key: "brl", revenue: 50000 }], { BRL: 0.2 }), 200);
  assert.equal(dashboardRevenueMajor(10000, "USD", [{ key: "brl", revenue: 50000 }], {}), null);
  console.log("revenue-other-currencies ok");
}
