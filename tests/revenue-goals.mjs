import assert from "node:assert/strict";
import { REVENUE_GOALS, revenueGoalProgress, revenueInReais } from "../src/lib/revenue-goals.ts";
import { toMajor } from "../src/lib/stripe-sales.ts";
import { lifetimeRevenue, lifetimeCacheIsFresh, LIFETIME_CACHE_TTL_MS } from "../src/lib/stripe-lifetime.ts";

// Goals are evaluated in reais, not by relabelling a foreign-currency amount.
assert.equal(revenueInReais(12_414.30, "usd", 5), 62_071.50);
assert.equal(revenueGoalProgress(revenueInReais(20_000, "usd", 5)).index, 1);
assert.equal(revenueInReais(12_414.30, "brl", null), 12_414.30);
assert.equal(revenueInReais(12_414.30, "usd", null), null);
assert.equal(revenueInReais(12_414.30, "usd", 0), null);
assert.equal(revenueInReais(12_414.30, "usd", NaN), null);
assert.equal(revenueInReais(NaN, "brl", null), null);
console.log("revenue-goals: reais conversion uses a valid quote; unavailable quotes never fabricate progress");

// A stored total is shown at once and only renewed after its usable window.
const now = Date.parse("2026-11-30T06:00:00Z");
assert.equal(lifetimeCacheIsFresh(new Date(now - 1_000).toISOString(), now), true);
assert.equal(lifetimeCacheIsFresh(new Date(now - (LIFETIME_CACHE_TTL_MS - 1_000)).toISOString(), now), true);
assert.equal(lifetimeCacheIsFresh(new Date(now - LIFETIME_CACHE_TTL_MS).toISOString(), now), false);
assert.equal(lifetimeCacheIsFresh(new Date(now - LIFETIME_CACHE_TTL_MS - 1_000).toISOString(), now), false);
assert.equal(lifetimeCacheIsFresh(null, now), false);
assert.equal(lifetimeCacheIsFresh(undefined, now), false);
assert.equal(lifetimeCacheIsFresh("não é data", now), false);
console.log("revenue-goals: cached lifetime totals stay usable for six hours");

// Each user-defined interval, including its exact rollover boundary.
for (const [index, from, to] of [[0, 0, 100_000], [1, 100_000, 500_000], [2, 500_000, 1_000_000], [3, 1_000_000, 5_000_000], [4, 5_000_000, 10_000_000]]) {
  assert.deepEqual([REVENUE_GOALS[index]?.from, REVENUE_GOALS[index]?.to], [from, to]);
  assert.equal(revenueGoalProgress(from).index, index);
  assert.equal(revenueGoalProgress(from).percent, 0);
  const halfway = revenueGoalProgress((from + to) / 2);
  assert.equal(halfway.index, index);
  assert.equal(halfway.percent, 50);
  assert.equal(halfway.remaining, (to - from) / 2);
  assert.equal(revenueGoalProgress(to - 1).index, index);
}
assert.deepEqual(revenueGoalProgress(10_000_000).segments, [100, 100, 100, 100, 100]);
assert.equal(revenueGoalProgress(12_000_000).remaining, 0);
assert.equal(revenueGoalProgress(12_000_000).complete, true);
// The owner's reported historical BRL total exceeds all five milestones.
assert.deepEqual(revenueGoalProgress(12_567_128).segments, [100, 100, 100, 100, 100]);
assert.equal(revenueGoalProgress(12_567_128).complete, true);
assert.equal(revenueGoalProgress(12_567_128).remaining, 0);
assert.equal(revenueGoalProgress(-100).percent, 0);
assert.equal(revenueGoalProgress(NaN).percent, 0);
assert.equal(revenueGoalProgress(toMajor(10_000_000, "brl")).index, 1);
assert.equal(revenueGoalProgress(toMajor(100_000, "jpy")).index, 1);
console.log("revenue-goals: five intervals, boundaries and currency units OK");

// Lifetime includes old sales and every page, beyond the period reader's five-page cap.
const cursors = [];
const accumulated = await lifetimeRevenue(async (cursor) => {
  cursors.push(cursor);
  const index = cursor === null ? 0 : Number(cursor.slice(3)) + 1;
  return {
    data: [{ id: `ch_${index}`, status: "succeeded", paid: true, currency: "brl", amount: 2_000_000, amount_refunded: 0, created: 1 }],
    has_more: index < 6,
  };
});
assert.deepEqual(cursors, [null, "ch_0", "ch_1", "ch_2", "ch_3", "ch_4", "ch_5"]);
assert.deepEqual(accumulated, { currency: "brl", revenue: 14_000_000, orders: 7 });
assert.equal(revenueGoalProgress(toMajor(accumulated.revenue, "brl")).index, 1);

// Same net-sales and main-currency rules as the Dashboard; no cross-currency sums.
const net = await lifetimeRevenue(async () => ({ data: [
  { id: "a", status: "succeeded", amount: 10_000, amount_refunded: 2_000, currency: "usd", created: 1 },
  { id: "b", status: "succeeded", amount: 5_000, currency: "usd", created: 2 },
  { id: "c", status: "failed", amount: 90_000, currency: "usd" },
  { id: "d", status: "succeeded", amount: 1_000, amount_refunded: 1_000, currency: "usd" },
  { id: "e", status: "succeeded", amount: 99_000, currency: "brl" },
], has_more: false }));
assert.deepEqual(net, { currency: "usd", revenue: 13_000, orders: 2 });
assert.deepEqual(await lifetimeRevenue(async () => ({ data: [], has_more: false })), { currency: null, revenue: 0, orders: 0 });
await assert.rejects(lifetimeRevenue(async () => ({ data: [], has_more: true })));
await assert.rejects(lifetimeRevenue(async (cursor) => {
  if (cursor) throw new Error("Falha na segunda página");
  return { data: [{ id: "a", status: "succeeded", amount: 100, currency: "usd" }], has_more: true };
}));
console.log("revenue-goals: lifetime pagination, old sales, net totals and currency isolation OK");