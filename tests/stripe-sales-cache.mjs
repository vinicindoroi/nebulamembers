import assert from "node:assert/strict";
import { reusableSalesSnapshot, sliceSalesSnapshot } from "../src/lib/stripe-sales-cache.ts";
const now = 1800000000;
const snapshot = {
  connection_version: "connection-a", from_ts: now - 7 * 86400, to_ts: now - 30,
  updated_at: new Date((now - 30) * 1000).toISOString(),
  payload: { truncated: false, checkoutRead: true, sales: [
    { created: now - 86401, amount: 1500, currency: "usd", country: "BR", campaign: "previous" },
    { created: now - 100, amount: 2000, currency: "usd", country: "BR", campaign: "120250724447880585", utms: "utm_campaign=120250724447880585_spot" },
  ] },
};
assert.equal(reusableSalesSnapshot(snapshot, "connection-a", now - 86400, now, now), true);
assert.deepEqual(sliceSalesSnapshot(snapshot, now - 86400, now).sales.map(s => s.amount), [2000]);
assert.equal(sliceSalesSnapshot(snapshot, now - 86400, now).sales[0]?.utms, "utm_campaign=120250724447880585_spot");
assert.equal(reusableSalesSnapshot(snapshot, "another-account", now - 86400, now, now), false);
assert.equal(reusableSalesSnapshot(snapshot, "connection-a", snapshot.from_ts - 1, now, now), false);
assert.equal(reusableSalesSnapshot({ ...snapshot, to_ts: now - 1000 }, "connection-a", now - 86400, now, now), false);
assert.equal(reusableSalesSnapshot({ ...snapshot, updated_at: new Date((now - 300) * 1000).toISOString() }, "connection-a", now - 86400, now, now), false);
assert.equal(reusableSalesSnapshot({ ...snapshot, payload: { ...snapshot.payload, truncated: true } }, "connection-a", now - 86400, now, now), false);
console.log("Stripe shared range cache tests passed");