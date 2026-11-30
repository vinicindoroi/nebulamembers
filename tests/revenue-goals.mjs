import assert from "node:assert/strict";
import { REVENUE_GOALS, revenueGoalProgress } from "../src/lib/revenue-goals.ts";
import { toMajor } from "../src/lib/stripe-sales.ts";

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
assert.equal(revenueGoalProgress(-100).percent, 0);
assert.equal(revenueGoalProgress(NaN).percent, 0);
assert.equal(revenueGoalProgress(toMajor(10_000_000, "brl")).index, 1);
assert.equal(revenueGoalProgress(toMajor(100_000, "jpy")).index, 1);
console.log("revenue-goals: five intervals, boundaries and currency units OK");