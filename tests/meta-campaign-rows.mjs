import assert from "node:assert/strict";
const { buildRow, pickAction, fromMinor, sumRows } = await import("../src/lib/meta/campaign-rows.ts");
// aliases of the same purchase are counted once
assert.equal(pickAction([{ action_type: "purchase", value: "3" }, { action_type: "omni_purchase", value: "3" }], ["purchase", "omni_purchase"]), 3);
assert.equal(fromMinor("5000"), 50);
assert.equal(fromMinor("0"), null);
const row = buildRow({ id: "1", name: "C", status: "ACTIVE", daily_budget: "2500" }, { spend: "100.5", actions: [{ action_type: "purchase", value: "2" }], action_values: [{ action_type: "purchase", value: "300" }] }, { name: "CA", currency: "BRL" });
assert.equal(row.budget, 25); assert.equal(row.sales, 2); assert.equal(row.revenue, 300); assert.equal(row.spend, 100.5);
assert.equal(sumRows([row, row]).spend, 201);
console.log("meta-campaign-rows ok");
const { attributeSales } = await import("../src/lib/meta/campaign-rows.ts");
const a = buildRow({ id: "120", name: "[CBO] Teste  A", status: "ACTIVE" }, undefined, { name: "CA", currency: "USD" });
const b = buildRow({ id: "121", name: "Outra", status: "ACTIVE" }, undefined, { name: "CA", currency: "USD" });
const cov = attributeSales([a, b], [{ campaign: "120", amount: 10 }, { campaign: "[cbo] teste a", amount: 5 }, { campaign: "x", amount: 7 }, { campaign: null, amount: 1 }]);
assert.equal(a.sales, 2); assert.equal(a.revenue, 15); assert.equal(b.sales, 0);
assert.deepEqual(cov, { totalPaid: 4, attributed: 2, unattributed: 2, totalRevenue: 23 });
console.log("attribution ok");
