export type MailTriggerType = "webhook" | "manual" | "stripe_paid" | "stripe_abandoned" | "form_submit";
export type MailNodeKind = "trigger" | "email" | "delay" | "condition" | "split";
export type DelayUnit = "minutes" | "hours" | "days" | "weeks";
export type ConditionOperator = "equals" | "not_equals" | "contains" | "gt" | "lt" | "exists";
export type IntegrationContext = "landing" | "checkout" | "abandoned_cart" | "saas_onboarding" | "n8n_generic";

export interface TriggerNodeData {
  label: string;
  triggerType: MailTriggerType;
  triggerEvent: string;
  conditionField?: string;
  conditionOperator?: ConditionOperator;
  conditionValue?: string;
  [key: string]: unknown;
}

export interface EmailNodeData {
  label: string;
  subject: string;
  preheader?: string;
  bodyMode: "visual" | "html";
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
  [key: string]: unknown;
}

export interface DelayNodeData {
  label: string;
  amount: number;
  unit: DelayUnit;
  [key: string]: unknown;
}

export interface ConditionNodeData {
  label: string;
  variable: string;
  operator: ConditionOperator;
  value: string;
  [key: string]: unknown;
}

export interface SplitNodeData {
  label: string;
  [key: string]: unknown;
}

export type MailNodeData = TriggerNodeData | EmailNodeData | DelayNodeData | ConditionNodeData | SplitNodeData;

export interface MailFlowNode {
  id: string;
  type: MailNodeKind;
  position: { x: number; y: number };
  data: MailNodeData;
}

export interface MailFlowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  label?: string;
}

export interface MailFlowRecord {
  id: string;
  user_id?: string;
  name: string;
  description: string;
  trigger_type: MailTriggerType;
  trigger_event: string;
  active: boolean;
  nodes: MailFlowNode[];
  edges: MailFlowEdge[];
  created_at?: string;
  updated_at?: string;
}

export const TRIGGER_LABELS: Record<MailTriggerType, string> = {
  webhook: "Webhook / API Externa",
  form_submit: "Formulário / Captura de Lead",
  stripe_abandoned: "Carrinho / Checkout Abandonado",
  stripe_paid: "Compra Aprovada",
  manual: "Disparo Manual / Lista",
};

export const DELAY_UNIT_LABELS: Record<DelayUnit, string> = {
  minutes: "Minuto(s)",
  hours: "Hora(s)",
  days: "Dia(s)",
  weeks: "Semana(s)",
};

export const CONDITION_OPERATOR_LABELS: Record<ConditionOperator, string> = {
  equals: "é igual a",
  not_equals: "é diferente de",
  contains: "contém",
  gt: "maior que (>)",
  lt: "menor que (<)",
  exists: "está preenchido",
};

export function delayToMs(amount: number, unit: DelayUnit): number {
  const safe = Math.max(1, Math.min(Number(amount) || 1, 365 * 24 * 60));
  if (unit === "minutes") return Math.min(safe, 43200) * 60_000;
  if (unit === "hours") return Math.min(safe, 2160) * 3_600_000;
  if (unit === "weeks") return Math.min(safe, 52) * 7 * 86_400_000;
  return Math.min(safe, 365) * 86_400_000;
}

export function formatDelaySummary(amount: number, unit: DelayUnit): string {
  const n = Math.max(1, Math.round(Number(amount) || 1));
  if (unit === "minutes") return n === 1 ? "1 minuto" : `${n} minutos`;
  if (unit === "hours") return n === 1 ? "1 hora" : `${n} horas`;
  if (unit === "weeks") return n === 1 ? "1 semana" : `${n} semanas`;
  return n === 1 ? "1 dia" : `${n} dias`;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function looksLikeHtmlDocument(raw: string): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return false;
  if (/^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) return true;
  return /<\/?(?:html|head|body|table|tbody|tr|td|th|div|section|article|header|footer|p|h[1-6]|a|img|style|strong|ul|ol|li|br)\b[^>]*>/i.test(
    trimmed,
  );
}

export function unescapeHtmlIfEscaped(raw: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  // Direct escaped HTML string pasted by user
  if (/^&lt;(?:!doctype|html|head|body|table|div|p|h[1-6]|section)\b/i.test(trimmed)) {
    return trimmed
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&");
  }
  // Escaped HTML previously wrapped inside a <p>...</p> by the visual renderer
  if (/&lt;(?:!doctype|html|head|body|table)\b/i.test(trimmed)) {
    const stripped = trimmed
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&");
    const startMatch = stripped.match(/<!doctype\s+html|<html[\s>]|<table[\s>]|<body[\s>]/i);
    if (startMatch && startMatch.index !== undefined) {
      const sliced = stripped.slice(startMatch.index);
      const endMatch = sliced.match(/<\/html>/i);
      return endMatch && endMatch.index !== undefined
        ? sliced.slice(0, endMatch.index + "</html>".length).trim()
        : sliced.trim();
    }
  }
  return raw;
}

/**
 * Interpolates {{key}} or {{key|fallback}} variables.
 */
export function interpolateTemplate(
  template: string,
  vars: Record<string, unknown>,
  options?: { htmlEscape?: boolean },
): string {
  if (!template) return "";
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)(?:\s*\|\s*([^}]*))?\s*\}\}/g, (_match, rawKey: string, fallback?: string) => {
    const key = rawKey.trim();
    const val = vars[key] ?? vars[key.toLowerCase()];
    const resolved =
      val !== undefined && val !== null && String(val).trim() !== ""
        ? String(val)
        : fallback !== undefined
        ? fallback.trim()
        : "";
    return options?.htmlEscape ? escapeHtml(resolved) : resolved;
  });
}

export function renderEmailHtml(params: {
  body: string;
  bodyMode?: "visual" | "html";
  preheader?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  vars: Record<string, unknown>;
}): { html: string; text: string } {
  const normalizedBody = unescapeHtmlIfEscaped(params.body ?? "");
  const isHtml = params.bodyMode === "html" || looksLikeHtmlDocument(normalizedBody);
  const vars = params.vars ?? {};
  const preheaderText = interpolateTemplate(params.preheader ?? "", vars);

  if (isHtml) {
    const html = interpolateTemplate(normalizedBody, vars, { htmlEscape: false });
    const text = html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return { html, text };
  }

  const plainBody = interpolateTemplate(normalizedBody, vars, { htmlEscape: false });
  const escapedParagraphs = plainBody
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.65;color:#1f2937;">${escapeHtml(p).replace(
          /\n/g,
          "<br/>",
        )}</p>`,
    )
    .join("\n");

  const ctaLabel = interpolateTemplate(params.ctaLabel ?? "", vars).trim();
  const ctaUrl = interpolateTemplate(params.ctaUrl ?? "", vars).trim();
  const safeHref = /^https?:\/\//i.test(ctaUrl) ? escapeHtml(ctaUrl) : "";

  const ctaBlock =
    ctaLabel && safeHref
      ? `<div style="margin:26px 0 8px 0;">
          <a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:8px;">
            ${escapeHtml(ctaLabel)}
          </a>
        </div>`
      : "";

  const preheaderHtml = preheaderText
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheaderText)}</div>`
    : "";

  const html = `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  ${preheaderHtml}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f5f7;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border-radius:12px;border:1px solid #e5e7eb;padding:32px;">
          <tr>
            <td>
              ${escapedParagraphs || '<p style="margin:0;color:#1f2937;">Olá!</p>'}
              ${ctaBlock}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = ctaLabel && safeHref ? `${plainBody}\n\n${ctaLabel}: ${ctaUrl}` : plainBody;
  return { html, text };
}

export function extractTemplateVariables(nodes: MailFlowNode[]): string[] {
  const found = new Set<string>();
  const regex = /\{\{\s*([a-zA-Z0-9_.-]+)(?:\s*\|[^}]*)?\s*\}\}/g;
  for (const node of nodes) {
    if (node.type === "email") {
      const d = node.data as EmailNodeData;
      for (const field of [d.subject, d.preheader, d.body, d.ctaLabel, d.ctaUrl]) {
        if (!field) continue;
        let m: RegExpExecArray | null;
        regex.lastIndex = 0;
        while ((m = regex.exec(field)) !== null) {
          found.add(m[1].trim());
        }
      }
    } else if (node.type === "condition") {
      const d = node.data as ConditionNodeData;
      if (d.variable?.trim()) found.add(d.variable.trim());
    }
  }
  return Array.from(found);
}

export function evaluateCondition(data: ConditionNodeData, vars: Record<string, unknown>): boolean {
  const key = (data.variable ?? "").trim();
  const raw = vars[key] ?? vars[key.toLowerCase()];
  const strVal = raw === undefined || raw === null ? "" : String(raw).trim();
  const target = (data.value ?? "").trim();

  switch (data.operator) {
    case "exists":
      return strVal.length > 0;
    case "equals":
      return strVal.toLowerCase() === target.toLowerCase();
    case "not_equals":
      return strVal.toLowerCase() !== target.toLowerCase();
    case "contains":
      return strVal.toLowerCase().includes(target.toLowerCase());
    case "gt": {
      const a = Number(strVal.replace(",", "."));
      const b = Number(target.replace(",", "."));
      return Number.isFinite(a) && Number.isFinite(b) && a > b;
    }
    case "lt": {
      const a = Number(strVal.replace(",", "."));
      const b = Number(target.replace(",", "."));
      return Number.isFinite(a) && Number.isFinite(b) && a < b;
    }
    default:
      return false;
  }
}

export function findStartNodeId(nodes: MailFlowNode[], edges: MailFlowEdge[]): string | null {
  const trigger = nodes.find((n) => n.type === "trigger");
  if (trigger) return trigger.id;
  const targets = new Set(edges.map((e) => e.target));
  const root = nodes.find((n) => !targets.has(n.id));
  return root?.id ?? nodes[0]?.id ?? null;
}

export function reachableNodeIds(nodes: readonly MailFlowNode[], edges: readonly MailFlowEdge[]): Set<string> {
  const trigger = nodes.find((n) => n.type === "trigger");
  const reachable = new Set<string>();
  if (!trigger) return reachable;
  const existing = new Set(nodes.map((n) => n.id));
  const queue = [trigger.id];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    for (const edge of edges) {
      if (edge.source === id && existing.has(edge.target) && !reachable.has(edge.target)) {
        queue.push(edge.target);
      }
    }
  }
  return reachable;
}

export function resolveNextNodeId(
  currentNodeId: string,
  nodes: MailFlowNode[],
  edges: MailFlowEdge[],
  vars: Record<string, unknown>,
): string | null {
  const current = nodes.find((n) => n.id === currentNodeId);
  if (!current) return null;

  const outgoing = edges.filter((e) => e.source === currentNodeId);
  if (outgoing.length === 0) return null;

  if (current.type === "trigger") {
    const td = current.data as TriggerNodeData;
    if (td.conditionField?.trim()) {
      const matched = evaluateCondition(
        {
          label: td.label,
          variable: td.conditionField.trim(),
          operator: td.conditionOperator ?? "equals",
          value: td.conditionValue ?? "",
        },
        vars,
      );
      if (!matched) return null;
    }
    return outgoing[0]?.target ?? null;
  }

  if (current.type === "split") {
    const variant = Math.random() < 0.5 ? "a" : "b";
    const matchedEdge =
      outgoing.find((e) => (e.sourceHandle ?? "").toLowerCase() === variant) ?? outgoing[0];
    return matchedEdge?.target ?? null;
  }

  if (current.type === "condition") {
    const passed = evaluateCondition(current.data as ConditionNodeData, vars);
    const want = passed ? "true" : "false";
    const matchedEdge =
      outgoing.find((e) => (e.sourceHandle ?? "").toLowerCase() === want) ??
      outgoing.find((e) => (e.label ?? "").toLowerCase() === (passed ? "sim" : "não")) ??
      (passed ? outgoing[0] : null);
    return matchedEdge?.target ?? null;
  }

  return outgoing[0]?.target ?? null;
}

/**
 * Extracts email, name and flat variables from arbitrary JSON webhooks (Stripe, Yampi, Kiwify, forms, custom).
 */
export function extractContactFromPayload(payload: Record<string, unknown>): {
  email: string;
  name: string;
  variables: Record<string, unknown>;
} {
  const dataObj = (payload.data && typeof payload.data === "object" ? payload.data : {}) as Record<string, unknown>;
  const nestedObj = (dataObj.object && typeof dataObj.object === "object" ? dataObj.object : {}) as Record<string, unknown>;
  const customerObj = (payload.customer && typeof payload.customer === "object" ? payload.customer : {}) as Record<string, unknown>;
  const customerDetails = (
    nestedObj.customer_details && typeof nestedObj.customer_details === "object" ? nestedObj.customer_details : {}
  ) as Record<string, unknown>;
  const varsObj = (
    payload.variables && typeof payload.variables === "object" ? payload.variables : {}
  ) as Record<string, unknown>;

  const rawEmail =
    payload.email ??
    payload.to ??
    customerObj.email ??
    customerDetails.email ??
    nestedObj.receipt_email ??
    nestedObj.customer_email ??
    dataObj.email ??
    varsObj.email ??
    "";

  const rawName =
    payload.name ??
    payload.nome ??
    payload.first_name ??
    customerObj.name ??
    customerDetails.name ??
    dataObj.name ??
    dataObj.nome ??
    varsObj.nome ??
    varsObj.name ??
    "";

  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  const name = typeof rawName === "string" ? rawName.trim() : "";

  const flatVars: Record<string, unknown> = {
    ...varsObj,
  };

  for (const [k, v] of Object.entries(payload)) {
    if (v !== null && v !== undefined && typeof v !== "object") {
      flatVars[k] = v;
    }
  }
  for (const [k, v] of Object.entries(customerObj)) {
    if (v !== null && v !== undefined && typeof v !== "object" && !(k in flatVars)) {
      flatVars[k] = v;
    }
  }

  const firstName = name ? name.split(/\s+/)[0] : "";
  if (email) flatVars.email = email;
  if (name) {
    flatVars.name = flatVars.name ?? name;
    flatVars.nome = flatVars.nome ?? name;
  }
  if (firstName) {
    flatVars.primeiro_nome = flatVars.primeiro_nome ?? firstName;
    flatVars.first_name = flatVars.first_name ?? firstName;
  }

  return { email, name, variables: flatVars };
}

export interface FlowTemplate {
  id: string;
  name: string;
  description: string;
  triggerType: MailTriggerType;
  triggerEvent: string;
  nodes: MailFlowNode[];
  edges: MailFlowEdge[];
}

export const FLOW_TEMPLATES: FlowTemplate[] = [
  {
    id: "abandoned-cart",
    name: "Recuperação de Carrinho",
    description: "Sequência de 2 e-mails automáticos para recuperar checkouts abandonados.",
    triggerType: "stripe_abandoned",
    triggerEvent: "cart.abandoned",
    nodes: [
      {
        id: "n-trigger",
        type: "trigger",
        position: { x: 240, y: 40 },
        data: { label: "Checkout Abandonado", triggerType: "stripe_abandoned", triggerEvent: "cart.abandoned" },
      },
      {
        id: "n-delay-1",
        type: "delay",
        position: { x: 240, y: 170 },
        data: { label: "Aguardar 15 minutos", amount: 15, unit: "minutes" },
      },
      {
        id: "n-email-1",
        type: "email",
        position: { x: 240, y: 300 },
        data: {
          label: "Email 1 — Lembrete",
          subject: "{{nome|Ei}}, você esqueceu {{produto|seu pedido}} no carrinho",
          preheader: "Seu link de pagamento ainda está reservado por algumas horas.",
          bodyMode: "visual",
          body: "Oi {{nome|tudo bem}}!\n\nNotamos que você começou a garantir {{produto|seu acesso}}, mas não chegou a finalizar o pagamento.\n\nDeixamos o seu carrinho separado caso tenha tido algum imprevisto na hora de pagar.",
          ctaLabel: "Finalizar minha compra agora",
          ctaUrl: "{{checkout_url|https://seusite.com/checkout}}",
        },
      },
      {
        id: "n-delay-2",
        type: "delay",
        position: { x: 240, y: 440 },
        data: { label: "Aguardar 24 horas", amount: 24, unit: "hours" },
      },
      {
        id: "n-email-2",
        type: "email",
        position: { x: 240, y: 570 },
        data: {
          label: "Email 2 — Última Chance",
          subject: "Últimas horas: condição especial para {{produto|você}}",
          preheader: "Use o cupom {{cupom|VOLTA10}} antes que expire.",
          bodyMode: "visual",
          body: "Oi {{nome|tudo bem}}?\n\nSeu carrinho ainda está aqui, mas vamos liberar sua vaga em breve.\n\nPara facilitar sua decisão hoje, liberamos o cupom {{cupom|VOLTA10}} no checkout abaixo.",
          ctaLabel: "Resgatar com desconto",
          ctaUrl: "{{checkout_url|https://seusite.com/checkout}}",
        },
      },
    ],
    edges: [
      { id: "e-1", source: "n-trigger", target: "n-delay-1" },
      { id: "e-2", source: "n-delay-1", target: "n-email-1" },
      { id: "e-3", source: "n-email-1", target: "n-delay-2" },
      { id: "e-4", source: "n-delay-2", target: "n-email-2" },
    ],
  },
  {
    id: "post-purchase",
    name: "Onboarding Pós-Compra",
    description: "Boas-vindas imediatas, guia de primeiros passos e oferta complementar.",
    triggerType: "stripe_paid",
    triggerEvent: "purchase.approved",
    nodes: [
      {
        id: "n-trigger",
        type: "trigger",
        position: { x: 240, y: 40 },
        data: { label: "Compra Aprovada", triggerType: "stripe_paid", triggerEvent: "purchase.approved" },
      },
      {
        id: "n-email-1",
        type: "email",
        position: { x: 240, y: 170 },
        data: {
          label: "Email 1 — Acesso Liberado",
          subject: "Bem-vindo(a), {{nome|parabéns}}! Seu acesso a {{produto|plataforma}} chegou",
          preheader: "Aqui estão seus próximos passos para começar agora.",
          bodyMode: "visual",
          body: "Olá {{nome|tudo bem}}!\n\nSua compra de {{produto|nosso produto}} foi confirmada com sucesso.\n\nClique no botão abaixo para acessar seu conteúdo agora mesmo.",
          ctaLabel: "Acessar meu produto",
          ctaUrl: "{{access_url|https://seusite.com/acesso}}",
        },
      },
      {
        id: "n-delay-1",
        type: "delay",
        position: { x: 240, y: 310 },
        data: { label: "Aguardar 2 dias", amount: 2, unit: "days" },
      },
      {
        id: "n-email-2",
        type: "email",
        position: { x: 240, y: 440 },
        data: {
          label: "Email 2 — Check-in + Upsell",
          subject: "{{nome|Oi}}, como estão sendo os primeiros dias?",
          preheader: "Dica rápida para acelerar seus resultados.",
          bodyMode: "visual",
          body: "Oi {{nome|por aqui}}!\n\nPassando só para saber se já conseguiu explorar tudo dentro de {{produto|sua área de membros}}.\n\nSe precisar de qualquer ajuda, basta responder este e-mail.",
          ctaLabel: "Continuar de onde parei",
          ctaUrl: "{{access_url|https://seusite.com/acesso}}",
        },
      },
    ],
    edges: [
      { id: "e-1", source: "n-trigger", target: "n-email-1" },
      { id: "e-2", source: "n-email-1", target: "n-delay-1" },
      { id: "e-3", source: "n-delay-1", target: "n-email-2" },
    ],
  },
  {
    id: "lead-magnet",
    name: "Captura de Lead / Boas-vindas",
    description: "Entrega imediata para novos leads vindos de landing pages ou formulários.",
    triggerType: "form_submit",
    triggerEvent: "lead.created",
    nodes: [
      {
        id: "n-trigger",
        type: "trigger",
        position: { x: 240, y: 40 },
        data: { label: "Novo Lead Capturado", triggerType: "form_submit", triggerEvent: "lead.created" },
      },
      {
        id: "n-email-1",
        type: "email",
        position: { x: 240, y: 170 },
        data: {
          label: "Email 1 — Entrega",
          subject: "{{nome|Aqui está}} o que você solicitou",
          preheader: "Seu acesso já está liberado neste e-mail.",
          bodyMode: "visual",
          body: "Oi {{nome|tudo bem}}!\n\nObrigado por se cadastrar. Conforme combinado, aqui está o link direto para acessar seu material.",
          ctaLabel: "Abrir material agora",
          ctaUrl: "{{link|https://seusite.com}}",
        },
      },
    ],
    edges: [{ id: "e-1", source: "n-trigger", target: "n-email-1" }],
  },
  {
    id: "blank",
    name: "Fluxo em Branco",
    description: "Comece do zero com um gatilho e um e-mail inicial.",
    triggerType: "webhook",
    triggerEvent: "custom.event",
    nodes: [
      {
        id: "n-trigger",
        type: "trigger",
        position: { x: 240, y: 40 },
        data: { label: "Webhook de Entrada", triggerType: "webhook", triggerEvent: "custom.event" },
      },
      {
        id: "n-email-1",
        type: "email",
        position: { x: 240, y: 180 },
        data: {
          label: "Primeiro E-mail",
          subject: "Olá, {{nome|visitante}}!",
          preheader: "",
          bodyMode: "visual",
          body: "Oi {{nome|tudo bem}}!\n\nEscreva aqui a mensagem do seu primeiro e-mail.",
        },
      },
    ],
    edges: [{ id: "e-1", source: "n-trigger", target: "n-email-1" }],
  },
];

export function buildSamplePayload(variables: string[]): Record<string, string> {
  const sample: Record<string, string> = {
    email: "cliente@exemplo.com",
    nome: "Maria Silva",
  };
  for (const v of variables) {
    if (v === "email" || v === "nome" || v === "name") continue;
    if (v.includes("url") || v.includes("link")) sample[v] = "https://seusite.com/checkout";
    else if (v.includes("valor") || v.includes("price") || v.includes("amount")) sample[v] = "197.00";
    else if (v.includes("cupom") || v.includes("coupon")) sample[v] = "VOLTA10";
    else if (v.includes("produto") || v.includes("product")) sample[v] = "Produto Premium";
    else sample[v] = `valor_${v}`;
  }
  return sample;
}

export function buildCodeSnippets(params: {
  webhookUrl: string;
  variables: string[];
}) {
  const sample = buildSamplePayload(params.variables);
  const bodyPretty = JSON.stringify(sample, null, 2);

  const fetchSnippet = `// Execute somente no servidor, com a chave cadastrada nos segredos do projeto
const secret = process.env["MAILMKT_WEBHOOK_SECRET"];
if (!secret) throw new Error("Configure MAILMKT_WEBHOOK_SECRET");
const response = await fetch("${params.webhookUrl}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-mailmkt-secret": secret
  },
  body: JSON.stringify(${bodyPretty.replace(/\n/g, "\n  ")})
});`;

  const curlSnippet = `curl -X POST "${params.webhookUrl}" \\
  -H "Content-Type: application/json" \\
  -H "x-mailmkt-secret: $MAILMKT_WEBHOOK_SECRET" \\
  -d '${JSON.stringify(sample)}'`;

  const workerSnippet = `// Exemplo para Cloudflare Worker / Next.js Route / Backend Node
export async function triggerMailMktFlow(customer: { email: string; nome?: string; [k: string]: unknown }) {
  const secret = process.env["MAILMKT_WEBHOOK_SECRET"];
  if (!secret) throw new Error("Configure MAILMKT_WEBHOOK_SECRET");
  const res = await fetch("${params.webhookUrl}", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-mailmkt-secret": secret,
    },
    body: JSON.stringify(customer),
  });
  if (!res.ok) throw new Error(\`MailMKT webhook falhou: \${res.status}\`);
  return res.json();
}`;

  return { fetchSnippet, curlSnippet, workerSnippet, sample };
}

export function buildAiImplementationPrompt(params: {
  flowName: string;
  triggerEvent: string;
  webhookUrl: string;
  variables: string[];
  context: IntegrationContext;
  extraNotes?: string;
}): string {
  const sample = buildSamplePayload(params.variables);
  const contextInstructions: Record<IntegrationContext, string> = {
    landing:
      "Quando o formulário for enviado com sucesso, envie o e-mail e nome do cliente por POST a partir do servidor ou de uma automação privada.",
    checkout:
      "Conecte logo após a confirmação de pagamento aprovado (ex: webhook `checkout.session.completed` da Stripe ou callback de aprovação do gateway). Extraia `email`, `nome`, `produto` e `valor` do pedido e envie o POST autenticado.",
    abandoned_cart:
      "Conecte quando o checkout confirmar o abandono do carrinho (por exemplo, `checkout.session.expired`), nunca apenas porque o cliente começou a preencher o formulário. Envie `email`, `nome`, `produto` e `checkout_url` para que o fluxo de recuperação dispare na hora programada.",
    saas_onboarding:
      "Conecte no hook/evento de criação de nova conta (signup). Assim que o usuário confirmar o cadastro, dispare o POST para iniciar a sequência de onboarding.",
    n8n_generic:
      "Configure um nó HTTP Request (ou webhook de saída) apontando para o endpoint abaixo com método POST e o header de autenticação.",
  };

  return `Você precisa integrar este projeto ao meu fluxo de e-mail marketing "${params.flowName}" (evento: \`${params.triggerEvent}\`) do Nebula MailMKT.

### 1. Onde conectar
${contextInstructions[params.context]}${params.extraNotes?.trim() ? `\nObservação adicional do usuário: ${params.extraNotes.trim()}` : ""}

### 2. Endpoint e Autenticação
- **Método:** \`POST\`
- **URL:** \`${params.webhookUrl}\`
- **Headers:**
  - \`Content-Type: application/json\`
  - \`x-mailmkt-secret\`: valor do segredo \`MAILMKT_WEBHOOK_SECRET\` cadastrado no projeto de origem.
- Solicite a chave por um formulário seguro de segredos. Não peça a chave no chat, não escreva o valor no código e não o registre em logs.
- Faça a chamada apenas no servidor ou numa automação privada; nunca no navegador e nunca com a chave na URL.

### 3. Payload JSON esperado
\`\`\`json
${JSON.stringify(sample, null, 2)}
\`\`\`

### 4. Regras de implementação
- Não use modelos de IA nem a API de IA do Lovable para disparar: faça apenas a requisição HTTP; o MailMKT usa o fluxo salvo e a conta Resend configurada.
- Verifique se o fluxo está ativo e se o remetente Resend está configurado. A escolha do evento nesta instrução não conecta o site automaticamente.
- O envio e a hospedagem estão sujeitos aos limites e custos dos respectivos serviços; não prometa custo total zero.
- Não bloqueie a navegação; trate falhas no servidor sem registrar headers de autenticação.
- Garanta que \`email\` seja válido e em minúsculo antes de enviar.
- Retorne um log claro no servidor caso o status HTTP seja diferente de \`2xx\`.
- Após implementar, me mostre exatamente em quais arquivos você conectou o disparo e como testar.`;
}

/**
 * Prompt autocontido para a IA do projeto do aluno implementar o fluxo inteiro
 * (corpo dos e-mails, atrasos e condições) no próprio código, com a conta de
 * e-mail do próprio projeto. Nada passa pelo Nebula.
 */
export type MailPromptTarget = "generic" | "worker-new" | "worker-checkout";

const WORKER_SECTION: Record<Exclude<MailPromptTarget, "generic">, string> = {
  "worker-new": `### Como implementar (Cloudflare Worker dedicado)
- Crie um Worker novo só para esta sequência (wrangler), em TypeScript, sem dependências pesadas.
- Fila no Cloudflare D1: tabela \`mail_queue\` (id, email, flow, step, vars JSON, next_run_at, status, attempts, last_error, UNIQUE(email, flow)). Crie a migração D1 e o binding no wrangler.toml.
- Exponha \`POST /enroll\` para registrar o contato quando o evento acontecer; proteja com um segredo no header \`Authorization: Bearer\` (secret \`MAIL_ENROLL_SECRET\`). Mostre como o checkout chama esse endpoint (ou use Service Binding se ambos estiverem na mesma conta).
- Cron Trigger \`* * * * *\` no wrangler.toml; o handler \`scheduled\` busca até 50 itens com next_run_at <= agora, envia o e-mail, avança para a próxima etapa e calcula o novo next_run_at. Use \`ctx.waitUntil\`.
- Envio via \`fetch("https://api.resend.com/emails")\` com \`env.RESEND_API_KEY\` (wrangler secret put RESEND_API_KEY). Nunca coloque a chave no código.
- Nunca use setTimeout, sleep ou Durable Object alarm por contato para esperas; o atraso é sempre o next_run_at na fila.`,
  "worker-checkout": `### Como implementar (dentro do Worker do checkout que já existe)
- Adicione a sequência ao Worker do checkout existente, sem quebrar as rotas atuais: crie um módulo separado (ex.: \`src/mail/\`) e importe no entry.
- Fila no Cloudflare D1: tabela \`mail_queue\` (id, email, flow, step, vars JSON, next_run_at, status, attempts, last_error, UNIQUE(email, flow)). Reaproveite o D1 já ligado ao Worker se houver; senão crie o binding no wrangler.toml.
- No ponto onde o pagamento é confirmado (webhook/aprovação), insira o contato na fila com as variáveis do pedido. Não envie nada de forma síncrona na requisição do checkout.
- Adicione/estenda o handler \`scheduled\` com Cron Trigger \`* * * * *\`; ele processa até 50 itens vencidos, envia, avança a etapa e calcula o novo next_run_at. Se já houver um scheduled, chame o processador da fila a partir dele.
- Envio via \`fetch("https://api.resend.com/emails")\` reaproveitando o \`env.RESEND_API_KEY\` que o checkout já usa (ou wrangler secret put RESEND_API_KEY).
- Nunca use setTimeout, sleep ou alarm por contato para esperas; o atraso é sempre o next_run_at na fila.`,
};

export function buildFlowImplementationPrompt(flow: Pick<MailFlowRecord, "name" | "trigger_event" | "nodes" | "edges">, extraNotes?: string, target: MailPromptTarget = "generic"): string {
  const nodes = flow.nodes ?? [];
  const edges = flow.edges ?? [];
  const steps: string[] = [];
  const seen = new Set<string>();
  let n = 0;
  const walk = (id: string | null, indent: string) => {
    while (id && !seen.has(id)) {
      seen.add(id);
      const node = nodes.find((x) => x.id === id);
      if (!node) return;
      if (node.type === "email") {
        const d = node.data as EmailNodeData;
        n++;
        const body = d.bodyMode === "html" ? d.body : renderEmailHtml({ body: d.body, bodyMode: "visual", preheader: d.preheader, ctaLabel: d.ctaLabel, ctaUrl: d.ctaUrl, vars: {} }).html;
        steps.push(`${indent}- **E-mail ${n} — ${d.label}**\n${indent}  - Assunto: \`${d.subject}\`${d.preheader ? `\n${indent}  - Pré-cabeçalho: \`${d.preheader}\`` : ""}${d.fromName || d.fromEmail ? `\n${indent}  - Remetente: ${d.fromName ?? ""} <${d.fromEmail ?? "definir"}>` : ""}${d.replyTo ? `\n${indent}  - Responder para: ${d.replyTo}` : ""}\n${indent}  - Corpo HTML:\n\n\`\`\`html\n${body}\n\`\`\`\n`);
      } else if (node.type === "delay") {
        const d = node.data as DelayNodeData;
        steps.push(`${indent}- **Aguardar ${formatDelaySummary(d.amount, d.unit)}** (${delayToMs(d.amount, d.unit)} ms)`);
      } else if (node.type === "split") {
        steps.push(`${indent}- **Teste A/B (50% / 50%):**`);
        for (const e of edges.filter((x) => x.source === node.id)) {
          const isA = e.sourceHandle === "a" || /variante a|\ba\b/i.test(e.label ?? "");
          steps.push(`${indent}  - Variante ${isA ? "A" : "B"}:`);
          walk(e.target, indent + "    ");
        }
        return;
      } else if (node.type === "condition") {
        const d = node.data as ConditionNodeData;
        steps.push(`${indent}- **Condição:** \`${d.variable}\` ${CONDITION_OPERATOR_LABELS[d.operator]} \`${d.value}\``);
        for (const e of edges.filter((x) => x.source === node.id)) {
          const yes = e.sourceHandle === "true" || /sim|yes|true/i.test(e.label ?? "");
          steps.push(`${indent}  - Se ${yes ? "SIM" : "NÃO"}:`);
          walk(e.target, indent + "    ");
        }
        return;
      }
      id = edges.find((e) => e.source === id)?.target ?? null;
    }
  };
  walk(findStartNodeId(nodes, edges), "");
  const vars = extractTemplateVariables(nodes);

  return `Implemente neste projeto a sequência de e-mails "${flow.name}". Ela começa quando acontecer o evento \`${flow.trigger_event}\`.

### Etapas (em ordem)
${steps.join("\n") || "- (fluxo vazio)"}

### Variáveis usadas
${vars.length ? vars.map((v) => `- \`{{${v}}}\``).join("\n") : "- nenhuma"}
Formato \`{{variavel|padrão}}\`: substitua pelo dado do cliente ou use o padrão; escape HTML nos valores inseridos.

${target === "generic" ? `### Como implementar
- Tudo roda no servidor deste projeto, com o provedor de e-mail deste projeto (ex.: Resend). Peça a chave pelo formulário de segredos, nunca no chat nem no código.
- Ao ocorrer o evento, salve o contato numa tabela de fila com a etapa atual e a data da próxima execução.
- Os atrasos devem ser agendados no código (job/cron periódico que processa a fila), nunca com setTimeout na requisição.` : WORKER_SECTION[target]}
- Avalie as condições com os dados do contato no momento da etapa.
- Evite envio duplicado (um contato por sequência), registre falhas no servidor e permita descadastro.
- Não use IA para enviar os e-mails.${extraNotes?.trim() ? `\n\nObservação: ${extraNotes.trim()}` : ""}

Ao terminar, mostre onde conectou o evento e como testar.`;
}
