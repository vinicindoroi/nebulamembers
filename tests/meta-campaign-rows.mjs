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
// TRACKLY mechanism: Meta ID embedded in UTMs ("Nome|ID_spot"), ad/adset ids via utm_content/utm_medium
const c = buildRow({ id: "120250724447880585", name: "[CBO] - [GROK] CTV 057", status: "ACTIVE" }, undefined, { name: "CA", currency: "USD" });
attributeSales([c], [{ campaign: "[CBO] - [GROK] - [29/11] CTV 057 LEVA|120250724447880585_spot", amount: 20 }, { campaign: "Outro nome", utms: "120250724447880585", amount: 3 }, { campaign: "[CBO] - [GROK] CTV 057|999", amount: 1 }]);
assert.equal(c.sales, 3); assert.equal(c.revenue, 24);
const ad = buildRow({ id: "120250724447890585", name: "CTV 057", status: "ACTIVE" }, undefined, { name: "CA", currency: "USD" });
attributeSales([ad], [{ campaign: "x|120250724447880585_spot", utms: "x|120250724447880585_spot CTV 057|120250724447890585", amount: 9 }]);
assert.equal(ad.sales, 1);
console.log("attribution ok");
// Mixed-currency accounts: BRL spend is converted to the Stripe currency (USD) before totals, never summed raw
const { convertRows, pickDisplayCurrency } = await import("../src/lib/meta/campaign-rows.ts");
const brl = buildRow({ id: "1", name: "BRL", status: "ACTIVE", daily_budget: "50000" }, { spend: "709.12" }, { name: "E-Parking", currency: "BRL" });
const usd = buildRow({ id: "2", name: "USD", status: "ACTIVE" }, { spend: "171" }, { name: "CA", currency: "USD" });
assert.equal(pickDisplayCurrency([brl, usd], "usd"), "USD");
assert.equal(pickDisplayCurrency([brl, usd], null), "BRL");
const conv = convertRows([brl, usd], "USD", { BRL: 0.2 });
assert.deepEqual(conv.missing, []);
assert.ok(Math.abs(sumRows([brl, usd]).spend - (709.12 * 0.2 + 171)) < 1e-9);
assert.equal(brl.currency, "USD"); assert.equal(brl.native_budget, 500); assert.ok(Math.abs(brl.budget - 100) < 1e-9);
const eur = buildRow({ id: "3", name: "EUR", status: "ACTIVE" }, { spend: "10" }, { name: "CA", currency: "EUR" });
assert.deepEqual(convertRows([eur], "USD", {}).missing, ["EUR"]); assert.equal(eur.spend, 10);
console.log("currency conversion ok");
