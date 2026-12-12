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
      assert.ok(summary.avgTicket >= 2000 && summary.avgTicket <= 2500, "demo ticket must stay in US$20–25");
      assert.ok(sales.every(s => s.amount >= 2000 && s.amount <= 2500));
      assert.ok(summary.revenue >= min * 100 && summary.revenue <= max * 100, `${days}d revenue out of bounds at ${date} ${hour}h: ${summary.revenue / 100}`);
      assert.equal(summary.revenue, sales.reduce((sum, sale) => sum + sale.amount, 0));
      const daysWithSales = new Map();
      for (const sale of sales) {
        const day = new Date(sale.created * 1000).toISOString().slice(0, 10);
        daysWithSales.set(day, (daysWithSales.get(day) ?? 0) + sale.amount);
      }
      assert.ok(new Set(daysWithSales.values()).size >= days - 1, "daily revenue must fluctuate");
      const completeDays = [...daysWithSales.entries()].slice(1, -1).map(([, revenue]) => revenue);
      assert.ok(Math.max(...completeDays) / Math.min(...completeDays) > 1.2, "daily fluctuation must be noticeable");
      assert.ok(sales.every(s => s.created >= from && s.created <= now));
      assert.deepEqual(mockSalesForRange(from, now, now), sales);
      assert.ok(summary.countries.length >= 8, "demo sales must reach multiple countries");
      const shares = summary.countries.map(country => country.orders / summary.orders);
      assert.ok(Math.max(...shares) - Math.min(...shares) > 0.12, "countries must not all have nearly equal shares");
      assert.ok(new Set(summary.countries.map(country => country.orders)).size >= 6, "country order counts must vary");
      assert.equal(summary.countries.reduce((sum, country) => sum + country.revenue, 0), summary.revenue);
      if (days === 30) {
        assert.deepEqual(sales.filter(sale => sale.created >= now - 7 * 86400), mockSalesForRange(now - 7 * 86400, now, now), "country assignments must agree across periods");
      }
    }
  }
}
const now = Math.floor(Date.now() / 1000);
const history = mockHistory(now - 30 * 86400, now);
assert.ok(history.summary.avgTicket >= 2000 && history.summary.avgTicket <= 2500);
assert.ok(new Set(history.series.map(day => day.revenue / day.orders)).size > 10, "daily average ticket must vary");
assert.equal(history.series.reduce((sum, day) => sum + day.orders, 0), history.summary.orders);
assert.equal(history.series.reduce((sum, day) => sum + day.revenue, 0), history.summary.revenue);
console.log("mock-sales: ticket, 7d/30d ranges, timestamps and history consistency ok");