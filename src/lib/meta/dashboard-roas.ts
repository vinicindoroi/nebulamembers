import type { MetaPeriod } from "./core";
import { toMajor } from "../stripe-sales.ts";

export function dashboardSpendRange(period: MetaPeriod, now = new Date()) {
  const date = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const start = new Date(now);
  start.setDate(start.getDate() - (period === "today" ? 0 : period - 1));
  return { from: date(start), to: date(now) };
}

/** Only complete, same-currency investment may be divided into Stripe revenue. */
export function dashboardRoas(revenue: number, spend: number | null): number | null {
  return spend !== null && Number.isFinite(spend) && spend > 0 && Number.isFinite(revenue) && revenue >= 0 ? revenue / spend : null;
}

export function dashboardStripeRoas(revenueMinor: number, spendMajor: number | null, currency: string | null) {
  return currency ? dashboardRoas(toMajor(revenueMinor, currency), spendMajor) : null;
}

export function dashboardInvestment(rows: { spend: number; currency?: string | null }[], currency: string, rates: Record<string, number | null>) {
  let spend = 0;
  for (const row of rows) {
    if (!row.currency) return null;
    const rate = row.currency.toUpperCase() === currency.toUpperCase() ? 1 : rates[row.currency.toUpperCase()];
    if (rate == null || !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(row.spend) || row.spend < 0) return null;
    spend += row.spend * rate;
  }
  return spend;
}
/** Revenue in the main currency plus other Stripe currencies converted; null when any rate is missing. */
export function dashboardRevenueMajor(mainMinor: number, currency: string, others: { key: string; revenue: number }[], rates: Record<string, number | null> | undefined) {
  let total = toMajor(mainMinor, currency);
  for (const o of others) {
    const rate = rates?.[o.key.toUpperCase()];
    if (rate == null || !Number.isFinite(rate) || rate <= 0) return null;
    total += toMajor(o.revenue, o.key) * rate;
  }
  return total;
}
