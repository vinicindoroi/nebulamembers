import { chargeToSale } from "./stripe-sales.ts";

/** A cached lifetime total stays usable for this long before a background refresh. */
export const LIFETIME_CACHE_TTL_MS = 6 * 60 * 60_000;

/** True when a cached total is recent enough to show without re-reading Stripe. */
export function lifetimeCacheIsFresh(
  updatedAt: string | null | undefined,
  nowMs: number,
  ttlMs: number = LIFETIME_CACHE_TTL_MS,
) {
  if (!updatedAt) return false;
  const at = Date.parse(updatedAt);
  if (!Number.isFinite(at)) return false;
  return at <= nowMs + 60_000 && nowMs - at < ttlMs;
}

type ChargePage = { data: Array<{ id: string }>; has_more: boolean };

/** Read every charge page, retaining only currency totals rather than the full history. */
export async function lifetimeRevenue(readPage: (cursor: string | null) => Promise<ChargePage>) {
  const totals = new Map<string, { currency: string; revenue: number; orders: number }>();
  let cursor: string | null = null;
  for (;;) {
    const page = await readPage(cursor);
    for (const charge of page.data) {
      const sale = chargeToSale(charge);
      if (!sale) continue;
      const total = totals.get(sale.currency) ?? { currency: sale.currency, revenue: 0, orders: 0 };
      total.revenue += sale.amount;
      total.orders++;
      totals.set(sale.currency, total);
    }
    if (!page.has_more) break;
    const next = page.data.at(-1)?.id;
    if (!next || next === cursor) throw new Error("Não foi possível ler todo o faturamento da Stripe.");
    cursor = next;
  }
  const currencies = [...totals.values()].sort((a, b) => b.orders - a.orders || b.revenue - a.revenue);
  return currencies[0] ?? { currency: null, revenue: 0, orders: 0 };
}