import assert from "node:assert/strict";
import { mockHistory, mockSalesForRange } from "../src/lib/mock-sales.ts";
import { summarizeSales } from "../src/lib/stripe-sales.ts";

// Check every hour across several dates, including midnight and month/year edges.
for (const date of ["2026-12-12", "2027-01-01", "2027-03-01"]) {
  for (let hour = 0; hour < 24; hour++) {
    const now = Date.parse(`${date}T${String(hour).padStart(2, "0")}:00:00Z`) / 1000;
    for (const [days, min, max] of [[7, 20000, 25000], [30, 40000, 50000]]) {
      const from = now - days * 86400;
      const sales = mockSalesForRange(from, now, now);
      const summary = summarizeSales(sales);
      assert.equal(summary.avgTicket, 2100, "demo ticket must be US$21");
      assert.ok(summary.revenue >= min * 100 && summary.revenue <= max * 100, `${days}d revenue out of bounds at ${date} ${hour}h: ${summary.revenue / 100}`);
      assert.equal(summary.revenue, summary.orders * 2100);
      assert.ok(sales.every(s => s.created >= from && s.created <= now));
      assert.deepEqual(mockSalesForRange(from, now, now), sales);
    }
  }
}
const now = Math.floor(Date.now() / 1000);
const history = mockHistory(now - 30 * 86400, now);
assert.equal(history.summary.avgTicket, 2100);
assert.equal(history.series.reduce((sum, day) => sum + day.orders, 0), history.summary.orders);
assert.equal(history.series.reduce((sum, day) => sum + day.revenue, 0), history.summary.revenue);
console.log("mock-sales: ticket, 7d/30d ranges, timestamps and history consistency ok");