/** Calendar year in the member's local time, ending now rather than inventing future results. */
export function retrospectiveRange(now: Date) {
  const start = new Date(2026, 0, 1);
  const end = new Date(2027, 0, 1);
  return { from: Math.floor(start.getTime() / 1000), to: Math.floor(Math.min(now.getTime(), end.getTime() - 1) / 1000), offset: -now.getTimezoneOffset() };
}
export function canExportRetrospective(hasSummary: boolean, truncated: boolean) {
  return hasSummary && !truncated;
}

export function retrospectiveWindows(from: number, to: number) {
  const windows: { from: number; to: number }[] = [];
  for (let cursor = from; cursor <= to; cursor += 30 * 86400) {
    windows.push({ from: cursor, to: Math.min(to, cursor + 30 * 86400 - 1) });
  }
  return windows;
}

/** Merge disjoint windows; never add money in different currencies. */
export function mergeRetrospective(parts: import("./stripe-sales").SalesSummary[]): import("./stripe-sales").SalesSummary {
  const active = parts.filter((p) => p.orders > 0);
  const currency = active[0]?.currency ?? null;
  if (active.some((p) => p.currency !== currency)) throw new Error("A moeda principal mudou durante o ano. Não é possível combinar os resultados com segurança.");
  const ranked = (rows: import("./stripe-sales").Ranked[]) => {
    const map = new Map<string, import("./stripe-sales").Ranked>();
    for (const row of rows) {
      const prev = map.get(row.key) ?? { key: row.key, orders: 0, revenue: 0 };
      map.set(row.key, { key: row.key, orders: prev.orders + row.orders, revenue: prev.revenue + row.revenue });
    }
    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  };
  const revenue = active.reduce((s, p) => s + p.revenue, 0);
  const orders = active.reduce((s, p) => s + p.orders, 0);
  const countries = ranked(active.flatMap((p) => p.countries));
  const campaigns = ranked(active.flatMap((p) => p.campaigns));
  return { currency, revenue, orders, avgTicket: orders ? Math.round(revenue / orders) : 0, countries, campaigns, topCountry: countries[0] ?? null, topCampaign: campaigns[0] ?? null, withoutCampaign: active.reduce((s, p) => s + p.withoutCampaign, 0), otherCurrencies: ranked(active.flatMap((p) => p.otherCurrencies)) };
}
