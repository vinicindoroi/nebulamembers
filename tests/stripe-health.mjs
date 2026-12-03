import assert from "node:assert/strict";
import { computeHealth, finalBalances, healthStatus, refundStatus, salesToReach, simulatedRate, summarizeBalance } from "../src/lib/stripe-health.ts";

// Status das contestações
assert.equal(healthStatus(0, 0, false), "EXCELLENT");
assert.equal(healthStatus(2, 0.8, false), "MONITORING");
assert.equal(healthStatus(6, 0.75, false), "WARNING");
assert.equal(healthStatus(20, 1.2, false), "CRITICAL");
assert.equal(healthStatus(0, 0, true), "CRITICAL"); // saques bloqueados
assert.equal(refundStatus(5), "EXCELLENT");
assert.equal(refundStatus(10), "MONITORING");
assert.equal(refundStatus(16), "WARNING");

// 7 contestações em 700 vendas = 1% → precisa passar de 1000 vendas para ficar < 0,7%
assert.equal(salesToReach(7, 700, 0.7), 301);
assert.equal(salesToReach(0, 10, 0.7), 0);
assert.ok(simulatedRate(7, 700, 301) < 0.7);

// Métricas do mês
const month = 1000;
const h = computeHealth({
  monthStart: month,
  charges: [
    { id: "c1", paid: true, status: "succeeded", amount: 1000, currency: "usd" },
    { id: "c2", paid: true, status: "succeeded", amount: 2000, currency: "usd" },
    { id: "c3", paid: false, status: "failed", amount: 500, currency: "usd" },
  ],
  disputes: [
    { id: "d1", created: 1500, amount: 1000, currency: "usd", status: "needs_response" },
    { id: "d0", created: 10, amount: 1000, currency: "usd", status: "lost" }, // mês anterior
  ],
  efws: [{ id: "e1", created: 1200, actionable: false }, { id: "e2", created: 1300, actionable: true }],
  refunds: [
    { id: "r1", charge: "c2", amount: 500, currency: "usd", status: "succeeded", created: 1400 },
    { id: "r2", charge: "c2", amount: 500, currency: "usd", status: "succeeded", created: 1450 },
    { id: "r3", charge: "c1", amount: 500, currency: "usd", status: "failed", created: 1460 },
  ],
  account: { payouts_enabled: true, charges_enabled: true },
});
assert.equal(h.salesCount, 2);
assert.equal(h.salesVolume, 30);
assert.equal(h.disputesCount, 1);
assert.equal(h.disputeRate, 50);
assert.equal(h.openDisputes, 1);
assert.equal(h.refundsCount, 1); // mesma cobrança conta uma vez; falho ignorado
assert.equal(h.refundVolume, 10);
assert.equal(h.shieldRate, 50);
assert.equal(h.disputesLeft, 99);

// Seções sem permissão não viram erro
const empty = computeHealth({ monthStart: 0, charges: null, disputes: null, efws: null, refunds: null, account: null });
assert.equal(empty.shieldRate, null);
assert.equal(empty.status, "EXCELLENT");

assert.deepEqual(summarizeBalance({ available: [{ currency: "usd", amount: 1500 }], pending: [{ currency: "usd", amount: 500 }] }), [{ currency: "usd", available: 15, pending: 5 }]);
const payout = (amount, status = "in_transit", currency = "brl") => ({ id: status, amount, currency, status, arrival: 0, created: 0 });
// Valores da captura: 14.556,92 + 2.780,75 - 852,93 = 16.484,74.
assert.equal(finalBalances([{ currency: "brl", available: -852.93, pending: 14556.92 }], [payout(2780.75)])?.[0]?.amount.toFixed(2), "16484.74");
assert.deepEqual(finalBalances([{ currency: "brl", available: 100, pending: 200 }], [payout(300)]), [{ currency: "brl", amount: 600 }]);
assert.deepEqual(finalBalances([{ currency: "brl", available: -500, pending: 100 }], [payout(50)]), [{ currency: "brl", amount: -350 }]);
assert.deepEqual(finalBalances([{ currency: "brl", available: 100, pending: 200 }], [payout(30, "pending"), payout(400, "paid"), payout(500, "failed"), payout(600, "canceled")]), [{ currency: "brl", amount: 330 }]);
assert.deepEqual(finalBalances([{ currency: "brl", available: 100, pending: 200 }, { currency: "usd", available: 10, pending: 20 }], [payout(50), payout(5, "in_transit", "usd")]), [{ currency: "brl", amount: 350 }, { currency: "usd", amount: 35 }]);
assert.equal(finalBalances([], []), null);
assert.equal(finalBalances([{ currency: "brl", available: 100, pending: 200 }], null), null);
console.log("stripe-health ok");
