import { z } from "zod";

const quoteSchema = z.object({
  base: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rates: z.object({ BRL: z.number().positive().finite() }),
});
type Quote = { rate: number; date: string; source: string };
// Only settled public values are shared; never share pending Worker I/O.
const quotes = new Map<string, { value: Quote; expires: number }>();

export async function exchangeToBRL(currency: string): Promise<Quote | null> {
  const cached = quotes.get(currency);
  if (cached && cached.expires > Date.now()) return cached.value;
  try {
    const response = await fetch(`https://api.frankfurter.dev/v1/latest?base=${currency}&symbols=BRL`, {
      signal: AbortSignal.timeout(7_000),
    });
    if (!response.ok) return null;
    const result = quoteSchema.safeParse(await response.json());
    if (!result.success || result.data.base !== currency) return null;
    const age = Date.now() - Date.parse(`${result.data.date}T00:00:00Z`);
    if (!Number.isFinite(age) || age < -86_400_000 || age > 10 * 86_400_000) return null;
    const value = { rate: result.data.rates.BRL, date: result.data.date, source: "Frankfurter · BCE" };
    if (quotes.size >= 64) quotes.clear();
    quotes.set(currency, { value, expires: Date.now() + 6 * 60 * 60_000 });
    return value;
  } catch {
    return null;
  }
}
const pairQuotes = new Map<string, { rate: number; expires: number }>();
/** Settled public rate to convert 1 `from` into `to`; null when unavailable (never invented). */
export async function exchangeRate(from: string, to: string): Promise<number | null> {
  const f = from.toUpperCase(), t = to.toUpperCase();
  if (f === t) return 1;
  const key = `${f}:${t}`;
  const cached = pairQuotes.get(key);
  if (cached && cached.expires > Date.now()) return cached.rate;
  try {
    const response = await fetch(`https://api.frankfurter.dev/v1/latest?base=${f}&symbols=${t}`, { signal: AbortSignal.timeout(7_000) });
    if (!response.ok) return null;
    const json = await response.json() as { base?: string; rates?: Record<string, unknown> };
    const rate = Number(json.rates?.[t]);
    if (json.base !== f || !Number.isFinite(rate) || rate <= 0) return null;
    if (pairQuotes.size >= 64) pairQuotes.clear();
    pairQuotes.set(key, { rate, expires: Date.now() + 6 * 60 * 60_000 });
    return rate;
  } catch {
    return null;
  }
}
