import assert from "node:assert/strict";
import { resolveConversionSteps } from "../src/lib/funnel-tracker/conversion-steps.ts";

const s = (key, label = key) => ({ key, label });

// Funil SPOTIFY: "Compra_Aprovada" é o pagamento aprovado.
const spotify = ["inicio", "avaliacao", "vsl_pitch", "checkout", "deu_dados", "compra_aprovada"].map((k) => s(k));
assert.deepEqual(resolveConversionSteps(spotify), { paidKey: "compra_aprovada", generatedKey: "checkout" });

// Padrão da plataforma continua igual.
const padrao = ["chegou", "checkout", "pagamento_iniciado", "pagamento_aprovado"].map((k) => s(k));
assert.deepEqual(resolveConversionSteps(padrao), { paidKey: "pagamento_aprovado", generatedKey: "pagamento_iniciado" });

// Outros nomes livres.
assert.equal(resolveConversionSteps([s("chegou"), s("checkout"), s("venda", "Venda Paga")]).paidKey, "venda");
assert.equal(resolveConversionSteps([s("chegou"), s("purchase")]).paidKey, "purchase");
assert.equal(resolveConversionSteps([s("chegou"), s("pix_pago"), s("upsell")]).paidKey, "pix_pago");

// Sem nome reconhecível: a última etapa é o pagamento aprovado.
assert.deepEqual(resolveConversionSteps([s("chegou"), s("checkout"), s("obrigado")]), { paidKey: "obrigado", generatedKey: "checkout" });

// "Pagamento iniciado" nunca é tratado como aprovado.
assert.equal(resolveConversionSteps([s("chegou"), s("pagamento_iniciado"), s("pagamento_aprovado")]).generatedKey, "pagamento_iniciado");
assert.deepEqual(resolveConversionSteps([]), { paidKey: null, generatedKey: "pagamento_aprovado" });

console.log("funnel-tracker-conversion ok");
