import assert from "node:assert/strict";
import {
  FLOW_TEMPLATES,
  buildAiImplementationPrompt,
  buildCodeSnippets,
  delayToMs,
  evaluateCondition,
  extractContactFromPayload,
  extractTemplateVariables,
  interpolateTemplate,
  renderEmailHtml,
  resolveNextNodeId,
} from "../src/lib/mailmkt/core.ts";

// 1. Interpolação com fallback
assert.equal(
  interpolateTemplate("Oi {{nome|cliente}}, seu pedido de {{produto}}!", { nome: "Ana", produto: "Kit VIP" }),
  "Oi Ana, seu pedido de Kit VIP!",
);
assert.equal(
  interpolateTemplate("Oi {{nome|cliente}}!", { nome: "" }),
  "Oi cliente!",
);

// 2. Renderização visual HTML segura (escapando injeção de HTML no nome)
const rendered = renderEmailHtml({
  body: "Olá {{nome}}!\n\nBem-vindo.",
  bodyMode: "visual",
  preheader: "Preheader {{nome}}",
  ctaLabel: "Acessar",
  ctaUrl: "https://nebula.com/go?u={{id}}",
  vars: { nome: "<script>alert(1)</script>", id: "42" },
});
assert.equal(rendered.html.includes("<script>alert(1)</script>"), false);
assert.equal(rendered.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"), true);
assert.equal(rendered.html.includes("https://nebula.com/go?u=42"), true);

// HTML authored by the member keeps its structure and recipient variables.
const customHtml = renderEmailHtml({
  bodyMode: "html",
  body: '<table><tr><td><h1>Olá {{nome|cliente}}</h1><a href="{{checkout_url}}">Acessar</a></td></tr></table>',
  vars: { nome: "Ana", checkout_url: "https://nebulamembers.online" },
});
assert.equal(customHtml.html, '<table><tr><td><h1>Olá Ana</h1><a href="https://nebulamembers.online">Acessar</a></td></tr></table>');
assert.equal(customHtml.text, "Olá Ana Acessar");

// 3. Conversão de delays
assert.equal(delayToMs(15, "minutes"), 15 * 60_000);
assert.equal(delayToMs(2, "hours"), 2 * 3_600_000);
assert.equal(delayToMs(3, "days"), 3 * 86_400_000);

// 4. Avaliação de condições e ramificação Sim/Não
assert.equal(evaluateCondition({ label: "VIP", variable: "valor", operator: "gt", value: "100" }, { valor: "197" }), true);
assert.equal(evaluateCondition({ label: "VIP", variable: "valor", operator: "gt", value: "100" }, { valor: "49" }), false);

const condNodes = [
  { id: "c1", type: "condition", position: { x: 0, y: 0 }, data: { label: "Check", variable: "tag", operator: "contains", value: "vip" } },
  { id: "yes", type: "email", position: { x: 0, y: 100 }, data: { label: "Sim", subject: "S", bodyMode: "visual", body: "B" } },
  { id: "no", type: "email", position: { x: 200, y: 100 }, data: { label: "Não", subject: "N", bodyMode: "visual", body: "B" } },
];
const condEdges = [
  { id: "e1", source: "c1", target: "yes", sourceHandle: "true" },
  { id: "e2", source: "c1", target: "no", sourceHandle: "false" },
];
assert.equal(resolveNextNodeId("c1", condNodes, condEdges, { tag: "cliente-vip" }), "yes");
assert.equal(resolveNextNodeId("c1", condNodes, condEdges, { tag: "padrao" }), "no");

// 5. Extração de contato de webhooks variados (Stripe / Plano / Custom)
const c1 = extractContactFromPayload({ email: "  TEST@Example.COM ", nome: "Lucas Pereira", produto: "Lingerie" });
assert.equal(c1.email, "test@example.com");
assert.equal(c1.name, "Lucas Pereira");
assert.equal(c1.variables.primeiro_nome, "Lucas");
assert.equal(c1.variables.produto, "Lingerie");

const cStripe = extractContactFromPayload({
  data: { object: { customer_details: { email: "buyer@stripe.com", name: "Carla" } } },
});
assert.equal(cStripe.email, "buyer@stripe.com");
assert.equal(cStripe.name, "Carla");

// 6. Templates e extração de variáveis + snippets + prompt IA
const cartTpl = FLOW_TEMPLATES.find((t) => t.id === "abandoned-cart");
assert.ok(cartTpl);
const vars = extractTemplateVariables(cartTpl.nodes);
assert.equal(vars.includes("nome"), true);
assert.equal(vars.includes("produto"), true);
assert.equal(vars.includes("checkout_url"), true);

const snippets = buildCodeSnippets({
  webhookUrl: "https://app.nebula.com/api/public/mailmkt/flow-123",
  variables: vars,
});
assert.equal(snippets.fetchSnippet.includes("x-mailmkt-secret"), true);

const prompt = buildAiImplementationPrompt({
  flowName: cartTpl.name,
  triggerEvent: cartTpl.triggerEvent,
  webhookUrl: "https://app.nebula.com/api/public/mailmkt/flow-123",
  variables: vars,
  context: "abandoned_cart",
});
assert.equal(prompt.includes("checkout_url"), true);
// A integração nunca deve inserir uma credencial recebida em instruções ou código.
const credentialSafety = { webhookUrl: "https://example.com/api/public/mailmkt/flow-123", webhookSecret: "test-only-private-value", variables: vars };
const safeSnippets = buildCodeSnippets(credentialSafety);
const safePrompt = buildAiImplementationPrompt({ ...credentialSafety, flowName: "Fluxo", triggerEvent: "custom.event", context: "checkout" });
for (const output of [safeSnippets.fetchSnippet, safeSnippets.workerSnippet, safeSnippets.curlSnippet, safePrompt]) {
  assert.equal(output.includes(credentialSafety.webhookSecret), false);
  assert.equal(output.includes("MAILMKT_WEBHOOK_SECRET"), true);
}

console.log("mailmkt: ok");
