/**
 * Saúde da conta Stripe do aluno (contestações, estornos, alertas de fraude, saques).
 * Puro, para ser coberto por tests/stripe-health.mjs.
 */
import { toMajor } from "./stripe-sales.ts";

export type HealthStatus = "EXCELLENT" | "MONITORING" | "WARNING" | "CRITICAL";
export type Occurrence = { kind: "dispute" | "efw" | "refund"; id: string; created: number; amount: number; currency: string; reason: string; status: string };
export type Payout = { id: string; amount: number; currency: string; status: string; arrival: number; created: number };

/** Limite mensal de contestações dos programas das bandeiras (Visa/Mastercard). */
export const NETWORK_LIMIT = 100;
/** Faixas de taxa de contestação (%). */
export const DISPUTE_SAFE = 0.7;
export const DISPUTE_WARN = 0.9;

const OPEN = new Set(["needs_response", "under_review", "warning_needs_response", "warning_under_review"]);
const chargeId = (c: any): string | null => (typeof c === "string" ? c : c?.id ?? null);
const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : 0);

export function healthStatus(disputes: number, ratePct: number, payoutsOff: boolean): HealthStatus {
  if (payoutsOff || (ratePct >= DISPUTE_WARN && disputes >= 15)) return "CRITICAL";
  if (ratePct >= DISPUTE_SAFE && disputes >= 5) return "WARNING";
  if (ratePct >= DISPUTE_SAFE) return "MONITORING";
  return "EXCELLENT";
}

export function refundStatus(ratePct: number): HealthStatus {
  return ratePct > 15 ? "WARNING" : ratePct > 8 ? "MONITORING" : "EXCELLENT";
}

/** Vendas extras necessárias, sem novas contestações, para a taxa ficar abaixo de `targetPct`. */
export function salesToReach(disputes: number, sales: number, targetPct: number): number {
  if (disputes === 0 || targetPct <= 0) return 0;
  const needed = Math.floor((disputes * 100) / targetPct) + 1 - sales;
  return Math.max(0, needed);
}

/** Taxa de contestação se o aluno fizer `extra` vendas limpas a mais. */
export function simulatedRate(disputes: number, sales: number, extra: number): number {
  return pct(disputes, sales + Math.max(0, extra));
}

export type HealthInput = {
  monthStart: number;
  charges: any[] | null;
  disputes: any[] | null;
  efws: any[] | null;
  refunds: any[] | null;
  account: any | null;
};

export function computeHealth(i: HealthInput) {
  const charges = i.charges ?? [];
  const disputes = i.disputes ?? [];
  const efws = i.efws ?? [];
  const refunds = (i.refunds ?? []).filter((r) => r.status !== "failed" && r.status !== "canceled");

  const paid = charges.filter((c) => c.paid && c.status === "succeeded");
  const currency = (paid[0]?.currency ?? disputes[0]?.currency ?? "usd") as string;
  const same = (c: any) => (c.currency ?? currency) === currency;
  const salesCount = paid.length;
  const salesVolume = paid.filter(same).reduce((s, c) => s + toMajor(c.amount ?? 0, currency), 0);

  const monthDisputes = disputes.filter((d) => d.created >= i.monthStart);
  const disputesCount = monthDisputes.length;
  const disputeRate = pct(disputesCount, salesCount);
  const openDisputes = disputes.filter((d) => OPEN.has(d.status));
  const openVolume = openDisputes.filter(same).reduce((s, d) => s + toMajor(d.amount ?? 0, currency), 0);

  const refundedCharges = new Set(refunds.map((r) => chargeId(r.charge)).filter(Boolean));
  const refundRate = pct(refundedCharges.size, salesCount);
  const refundVolume = refunds.filter(same).reduce((s, r) => s + toMajor(r.amount ?? 0, currency), 0);

  const monthEfw = efws.filter((e) => e.created >= i.monthStart);
  const shielded = efws.filter((e) => !e.actionable).length;
  const shieldRate = efws.length ? pct(shielded, efws.length) : null;

  const payoutsOff = i.account ? i.account.payouts_enabled === false : false;

  const occurrences: Occurrence[] = [
    ...disputes.map((d) => ({ kind: "dispute" as const, id: d.id, created: d.created, amount: toMajor(d.amount ?? 0, d.currency ?? currency), currency: d.currency ?? currency, reason: d.reason ?? "", status: d.status ?? "" })),
    ...efws.map((e) => ({ kind: "efw" as const, id: e.id, created: e.created, amount: 0, currency, reason: e.fraud_type ?? "", status: e.actionable ? "actionable" : "shielded" })),
    ...refunds.map((r) => ({ kind: "refund" as const, id: r.id, created: r.created, amount: toMajor(r.amount ?? 0, r.currency ?? currency), currency: r.currency ?? currency, reason: r.reason ?? "", status: r.status ?? "" })),
  ].sort((a, b) => b.created - a.created).slice(0, 40);

  return {
    currency,
    salesCount,
    salesVolume,
    disputesCount,
    disputeRate,
    disputesLeft: Math.max(0, NETWORK_LIMIT - disputesCount),
    openDisputes: openDisputes.length,
    openVolume,
    refundsCount: refundedCharges.size,
    refundRate,
    refundVolume,
    efwMonth: monthEfw.length,
    efwTotal: efws.length,
    shielded,
    shieldRate,
    status: healthStatus(disputesCount, disputeRate, payoutsOff),
    refundStatus: refundStatus(refundRate),
    salesToSafe: salesToReach(disputesCount, salesCount, DISPUTE_SAFE),
    account: i.account
      ? {
          chargesEnabled: i.account.charges_enabled !== false,
          payoutsEnabled: i.account.payouts_enabled !== false,
          disabledReason: (i.account.requirements?.disabled_reason ?? null) as string | null,
          requirementsDue: ((i.account.requirements?.currently_due ?? []) as string[]).length,
        }
      : null,
    occurrences,
  };
}

export type BalanceRow = { currency: string; available: number; pending: number };

/** Saldos em unidades maiores, separados por moeda; disponível negativo reduz o total. */
export function finalBalances(balance: BalanceRow[], payouts: Payout[] | null) {
  if (!balance.length || payouts === null) return null;
  const totals = new Map<string, number>();
  for (const row of balance) {
    totals.set(row.currency, (totals.get(row.currency) ?? 0) + row.available + row.pending);
  }
  for (const payout of payouts) {
    if (payout.status !== "pending" && payout.status !== "in_transit") continue;
    totals.set(payout.currency, (totals.get(payout.currency) ?? 0) + payout.amount);
  }
  return [...totals].map(([currency, amount]) => ({ currency, amount }));
}

export function summarizeBalance(balance: any | null): BalanceRow[] {
  if (!balance) return [];
  const map = new Map<string, BalanceRow>();
  for (const [field, list] of [["available", balance.available], ["pending", balance.pending]] as const) {
    for (const b of (list ?? []) as any[]) {
      const cur = String(b.currency ?? "usd");
      const row = map.get(cur) ?? { currency: cur, available: 0, pending: 0 };
      row[field] += toMajor(b.amount ?? 0, cur);
      map.set(cur, row);
    }
  }
  return [...map.values()];
}

export function mapPayouts(list: any[] | null): Payout[] {
  return (list ?? [])
    .map((p) => ({ id: p.id, amount: toMajor(p.amount ?? 0, p.currency ?? "usd"), currency: String(p.currency ?? "usd"), status: String(p.status ?? ""), arrival: p.arrival_date ?? p.created, created: p.created }))
    .sort((a, b) => b.arrival - a.arrival);
}
