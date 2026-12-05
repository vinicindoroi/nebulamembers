import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  FLOW_TEMPLATES,
  renderEmailHtml,
  type MailFlowEdge,
  type MailFlowNode,
} from "./mailmkt/core";

const T = (t: string) => t as never;

function isMissingTableError(msg?: string) {
  if (!msg) return false;
  return /relation .* does not exist|could not find the table/i.test(msg);
}

export const getMailMktState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const [cfgRes, flowsRes, logsRes, enrollRes] = await Promise.all([
      supabase
        .from(T("mailmkt_configs"))
        .select("resend_api_key, default_from_name, default_from_email, default_reply_to, webhook_secret, updated_at")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from(T("mailmkt_flows"))
        .select("*")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false }),
      supabase
        .from(T("mailmkt_logs"))
        .select("id, flow_id, recipient_email, subject, step_label, resend_id, ok, status_code, source, error, sent_at")
        .eq("user_id", userId)
        .order("sent_at", { ascending: false })
        .limit(80),
      supabase
        .from(T("mailmkt_enrollments"))
        .select("id, flow_id, recipient_email, recipient_name, status, current_node_id, next_run_at, steps_executed, last_error, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

    if (cfgRes.error) {
      if (isMissingTableError(cfgRes.error.message)) {
        return { needsMigration: true as const, config: null, flows: [], logs: [], enrollments: [] };
      }
      throw new Error(cfgRes.error.message);
    }
    if (flowsRes.error) throw new Error(flowsRes.error.message);
    if (logsRes.error) throw new Error(logsRes.error.message);
    if (enrollRes.error) throw new Error(enrollRes.error.message);

    const { decryptResendKey, generateWebhookSecret, maskApiKey } = await import("./mailmkt/resend.server");
    const rawCfg = cfgRes.data as {
      resend_api_key?: string;
      default_from_name?: string;
      default_from_email?: string;
      default_reply_to?: string;
      webhook_secret?: string;
      updated_at?: string;
    } | null;

    let maskedKey = "";
    let hasApiKey = false;
    if (rawCfg?.resend_api_key) {
      try {
        const plain = await decryptResendKey(rawCfg.resend_api_key, userId);
        hasApiKey = !!plain;
        maskedKey = plain ? maskApiKey(plain) : "";
      } catch {
        hasApiKey = true;
        maskedKey = "re_••••••••";
      }
    }

    let webhookSecret = rawCfg?.webhook_secret ?? "";
    if (!webhookSecret) {
      webhookSecret = generateWebhookSecret();
      await supabase.from(T("mailmkt_configs")).upsert(
        {
          user_id: userId,
          webhook_secret: webhookSecret,
          updated_at: new Date().toISOString(),
        } as never,
        { onConflict: "user_id" },
      );
    }

    return {
      needsMigration: false as const,
      config: {
        hasApiKey,
        maskedApiKey: maskedKey,
        defaultFromName: rawCfg?.default_from_name ?? "",
        defaultFromEmail: rawCfg?.default_from_email ?? "",
        defaultReplyTo: rawCfg?.default_reply_to ?? "",
        webhookSecret,
        updatedAt: rawCfg?.updated_at ?? null,
      },
      flows: (flowsRes.data ?? []) as any[],
      logs: (logsRes.data ?? []) as any[],
      enrollments: (enrollRes.data ?? []) as any[],
    };
  });

export const saveMailMktConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        resendApiKey: z.string().max(300).optional(),
        defaultFromName: z.string().max(120),
        defaultFromEmail: z.string().max(200),
        defaultReplyTo: z.string().max(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { encryptResendKey, generateWebhookSecret } = await import("./mailmkt/resend.server");

    const { data: existing } = await supabase
      .from(T("mailmkt_configs"))
      .select("resend_api_key, webhook_secret")
      .eq("user_id", userId)
      .maybeSingle();

    const prev = existing as { resend_api_key?: string; webhook_secret?: string } | null;

    let encryptedKey = prev?.resend_api_key ?? "";
    if (data.resendApiKey !== undefined && data.resendApiKey.trim() !== "") {
      encryptedKey = await encryptResendKey(data.resendApiKey.trim(), userId);
    }

    const webhookSecret = prev?.webhook_secret || generateWebhookSecret();

    const { error } = await supabase.from(T("mailmkt_configs")).upsert(
      {
        user_id: userId,
        resend_api_key: encryptedKey,
        default_from_name: data.defaultFromName.trim(),
        default_from_email: data.defaultFromEmail.trim(),
        default_reply_to: data.defaultReplyTo.trim(),
        webhook_secret: webhookSecret,
        updated_at: new Date().toISOString(),
      } as never,
      { onConflict: "user_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const regenerateWebhookSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { generateWebhookSecret } = await import("./mailmkt/resend.server");
    const next = generateWebhookSecret();
    const { error } = await supabase.from(T("mailmkt_configs")).upsert(
      { user_id: userId, webhook_secret: next, updated_at: new Date().toISOString() } as never,
      { onConflict: "user_id" },
    );
    if (error) throw new Error(error.message);
    return { webhookSecret: next };
  });

export const testResendConnectionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ apiKey: z.string().max(300).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { decryptResendKey, verifyResendConnection } = await import("./mailmkt/resend.server");

    let key = data.apiKey?.trim() ?? "";
    if (!key) {
      const { data: cfg } = await supabase
        .from(T("mailmkt_configs"))
        .select("resend_api_key")
        .eq("user_id", userId)
        .maybeSingle();
      const stored = (cfg as { resend_api_key?: string } | null)?.resend_api_key ?? "";
      key = await decryptResendKey(stored, userId);
    }

    return verifyResendConnection(key);
  });

export const sendTestEmailFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        to: z.string().email("Informe um e-mail válido."),
        subject: z.string().min(1).max(300),
        body: z.string().min(1).max(100_000),
        bodyMode: z.enum(["visual", "html"]).default("visual"),
        preheader: z.string().max(300).optional(),
        ctaLabel: z.string().max(120).optional(),
        ctaUrl: z.string().max(1000).optional(),
        fromName: z.string().max(120).optional(),
        fromEmail: z.string().max(200).optional(),
        replyTo: z.string().max(200).optional(),
        flowId: z.string().uuid().optional(),
        apiKeyOverride: z.string().max(300).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { decryptResendKey, sendResendEmail } = await import("./mailmkt/resend.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: cfg } = await supabase
      .from(T("mailmkt_configs"))
      .select("resend_api_key, default_from_name, default_from_email, default_reply_to")
      .eq("user_id", userId)
      .maybeSingle();

    const row = cfg as {
      resend_api_key?: string;
      default_from_name?: string;
      default_from_email?: string;
      default_reply_to?: string;
    } | null;

    const apiKey = data.apiKeyOverride?.trim()
      ? data.apiKeyOverride.trim()
      : await decryptResendKey(row?.resend_api_key ?? "", userId);

    if (!apiKey) throw new Error("Conecte sua API Key do Resend primeiro.");

    const fromEmail = (data.fromEmail || row?.default_from_email || "").trim();
    const fromName = (data.fromName || row?.default_from_name || "").trim();
    if (!fromEmail) throw new Error("Configure o From Email (remetente) primeiro.");
    const from = fromName ? `${fromName} <${fromEmail}>` : fromEmail;
    const replyTo = (data.replyTo || row?.default_reply_to || "").trim();

    const { html, text } = renderEmailHtml({
      body: data.body,
      bodyMode: data.bodyMode,
      preheader: data.preheader,
      ctaLabel: data.ctaLabel,
      ctaUrl: data.ctaUrl,
      vars: { nome: "Teste", email: data.to, produto: "Produto Demo", valor: "197,00", cupom: "VOLTA10" },
    });

    const res = await sendResendEmail({
      apiKey,
      from,
      to: data.to.trim(),
      subject: data.subject,
      html,
      text,
      replyTo: replyTo || undefined,
    });

    await (supabaseAdmin as any).from("mailmkt_logs").insert({
      user_id: userId,
      flow_id: data.flowId ?? null,
      recipient_email: data.to.trim(),
      subject: data.subject,
      step_label: "Teste manual",
      resend_id: res.id ?? null,
      ok: res.ok,
      status_code: res.statusCode || null,
      source: "test",
      error: res.error ?? null,
    });

    if (!res.ok) throw new Error(res.error || "Falha ao disparar teste no Resend.");
    return { ok: true, id: res.id };
  });

const nodeSchema = z.object({
  id: z.string().min(1).max(80),
  type: z.enum(["trigger", "email", "delay", "condition"]),
  position: z.object({ x: z.number(), y: z.number() }),
  data: z.record(z.unknown()),
});

const edgeSchema = z.object({
  id: z.string().min(1).max(100),
  source: z.string().min(1).max(80),
  target: z.string().min(1).max(80),
  sourceHandle: z.string().nullable().optional(),
  targetHandle: z.string().nullable().optional(),
  label: z.string().optional(),
});

export const upsertMailMktFlow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid().optional(),
        name: z.string().min(1).max(120),
        description: z.string().max(400).default(""),
        trigger_type: z.enum(["webhook", "manual", "stripe_paid", "stripe_abandoned", "form_submit"]).default("webhook"),
        trigger_event: z.string().min(1).max(100).default("lead.created"),
        active: z.boolean().default(false),
        nodes: z.array(nodeSchema).max(60),
        edges: z.array(edgeSchema).max(120),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const now = new Date().toISOString();

    if (data.id) {
      const { data: updated, error } = await supabase
        .from(T("mailmkt_flows"))
        .update({
          name: data.name.trim(),
          description: data.description.trim(),
          trigger_type: data.trigger_type,
          trigger_event: data.trigger_event.trim(),
          active: data.active,
          nodes: data.nodes,
          edges: data.edges,
          updated_at: now,
        } as never)
        .eq("id", data.id)
        .eq("user_id", userId)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return updated as any;
    }

    const { data: created, error } = await supabase
      .from(T("mailmkt_flows"))
      .insert({
        user_id: userId,
        name: data.name.trim(),
        description: data.description.trim(),
        trigger_type: data.trigger_type,
        trigger_event: data.trigger_event.trim(),
        active: data.active,
        nodes: data.nodes,
        edges: data.edges,
        created_at: now,
        updated_at: now,
      } as never)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return created as any;
  });

export const toggleMailMktFlow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from(T("mailmkt_flows"))
      .update({ active: data.active, updated_at: new Date().toISOString() } as never)
      .eq("id", data.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteMailMktFlow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from(T("mailmkt_flows"))
      .delete()
      .eq("id", data.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const triggerMailMktFlowManual = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        flowId: z.string().uuid(),
        email: z.string().email("Informe um e-mail válido."),
        name: z.string().max(120).default(""),
        variables: z.record(z.unknown()).default({}),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { enrollAndExecuteFlow } = await import("./mailmkt/engine.server");

    const [{ data: flow }, { data: config }] = await Promise.all([
      supabase.from(T("mailmkt_flows")).select("*").eq("id", data.flowId).eq("user_id", userId).maybeSingle(),
      supabase.from(T("mailmkt_configs")).select("*").eq("user_id", userId).maybeSingle(),
    ]);

    if (!flow) throw new Error("Fluxo não encontrado.");
    if (!config) throw new Error("Configure o Resend antes de disparar o fluxo.");

    return enrollAndExecuteFlow(supabaseAdmin as never, {
      flow: flow as any,
      config: config as any,
      email: data.email,
      name: data.name,
      variables: data.variables,
      source: "manual",
    });
  });

export const processMyDueEnrollments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { runDueMailMktEnrollments } = await import("./mailmkt/engine.server");
    return runDueMailMktEnrollments(supabaseAdmin as never, userId);
  });

export const clearMailMktLogs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from(T("mailmkt_logs")).delete().eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/**
 * Generates an email flow (nodes + edges) from natural language using OpenAI/Gemini when configured,
 * or a smart deterministic fallback template builder.
 */
export const generateMailMktFlowWithAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        objective: z.string().min(4).max(1200),
        productName: z.string().max(150).default(""),
        tone: z.enum(["direto", "amigavel", "luxo", "urgencia"]).default("direto"),
        emailsCount: z.number().int().min(1).max(5).default(3),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const hasOpenAi = !!(import.meta.env?.VITE_OPENAI_API_KEY || process.env.OPENAI_API_KEY);
    const hasGemini = !!(import.meta.env?.VITE_GEMINI_API_KEY || process.env.GEMINI_API_KEY);

    if (hasOpenAi || hasGemini) {
      try {
        const { openaiClient, geminiClient } = await import("./ai/client");
        const sysPrompt = `Você é um copywriter sênior de e-mail marketing de resposta direta no Brasil.
Crie um fluxo de e-mails altamente persuasivo em português brasileiro com base no objetivo do usuário.
Use variáveis dinâmicas entre chaves duplas quando fizer sentido, como {{nome|tudo bem}}, {{produto}}, {{checkout_url}}, {{cupom}}.
Responda APENAS um JSON válido com a estrutura:
{
  "name": "Nome curto do fluxo",
  "description": "Descrição de 1 linha",
  "triggerType": "webhook" | "form_submit" | "stripe_abandoned" | "stripe_paid",
  "triggerEvent": "slug.do.evento",
  "steps": [
    { "delayAmount": 0, "delayUnit": "minutes" | "hours" | "days", "label": "Email 1 — ...", "subject": "...", "preheader": "...", "body": "Parágrafos separados por \\n\\n", "ctaLabel": "Texto do botão", "ctaUrl": "{{checkout_url|https://seusite.com}}" }
  ]
}`;
        const userPrompt = `Objetivo: ${data.objective}
Produto/Oferta: ${data.productName || "Produto Digital / E-commerce"}
Tom de voz: ${data.tone}
Quantidade de e-mails na sequência: ${data.emailsCount}`;

        let generated: {
          name: string;
          description: string;
          triggerType: "webhook" | "form_submit" | "stripe_abandoned" | "stripe_paid";
          triggerEvent: string;
          steps: Array<{
            delayAmount: number;
            delayUnit: "minutes" | "hours" | "days";
            label: string;
            subject: string;
            preheader?: string;
            body: string;
            ctaLabel?: string;
            ctaUrl?: string;
          }>;
        };

        if (hasOpenAi) {
          const text = await openaiClient.generateText(
            [
              { role: "system", content: sysPrompt },
              { role: "user", content: userPrompt },
            ],
            { temperature: 0.7 },
          );
          const cleaned = text.replace(/```json|```/gi, "").trim();
          generated = JSON.parse(cleaned);
        } else {
          generated = await geminiClient.generateJSON(`${sysPrompt}\n\n${userPrompt}`, { temperature: 0.7 });
        }

        if (Array.isArray(generated?.steps) && generated.steps.length > 0) {
          const nodes: MailFlowNode[] = [
            {
              id: "n-trigger",
              type: "trigger",
              position: { x: 240, y: 40 },
              data: {
                label: generated.name || "Gatilho IA",
                triggerType: generated.triggerType || "webhook",
                triggerEvent: generated.triggerEvent || "lead.created",
              },
            },
          ];
          const edges: MailFlowEdge[] = [];
          let prevId = "n-trigger";
          let y = 170;

          generated.steps.slice(0, 6).forEach((step, idx) => {
            if ((step.delayAmount ?? 0) > 0) {
              const delayId = `n-delay-${idx + 1}`;
              nodes.push({
                id: delayId,
                type: "delay",
                position: { x: 240, y },
                data: {
                  label: `Aguardar ${step.delayAmount} ${step.delayUnit === "minutes" ? "min" : step.delayUnit === "hours" ? "h" : "dia(s)"}`,
                  amount: Math.max(1, step.delayAmount),
                  unit: step.delayUnit || "hours",
                },
              });
              edges.push({ id: `e-${prevId}-${delayId}`, source: prevId, target: delayId });
              prevId = delayId;
              y += 130;
            }

            const emailId = `n-email-${idx + 1}`;
            nodes.push({
              id: emailId,
              type: "email",
              position: { x: 240, y },
              data: {
                label: step.label || `Email ${idx + 1}`,
                subject: step.subject,
                preheader: step.preheader ?? "",
                bodyMode: "visual",
                body: step.body,
                ctaLabel: step.ctaLabel ?? "",
                ctaUrl: step.ctaUrl ?? "",
              },
            });
            edges.push({ id: `e-${prevId}-${emailId}`, source: prevId, target: emailId });
            prevId = emailId;
            y += 140;
          });

          return {
            source: "llm" as const,
            name: generated.name || "Fluxo Gerado com IA",
            description: generated.description || data.objective.slice(0, 140),
            triggerType: generated.triggerType || "webhook",
            triggerEvent: generated.triggerEvent || "custom.event",
            nodes: nodes as any[],
            edges: edges as any[],
          };
        }
      } catch (err) {
        console.warn("[mailmkt AI] Fallback para gerador estruturado:", err);
      }
    }

    // Smart deterministic fallback using objective keywords
    const lower = data.objective.toLowerCase();
    const baseTemplate =
      lower.includes("carrinho") || lower.includes("abandon")
        ? FLOW_TEMPLATES[0]
        : lower.includes("compra") || lower.includes("onboarding") || lower.includes("cliente")
        ? FLOW_TEMPLATES[1]
        : FLOW_TEMPLATES[2];

    const prod = data.productName.trim() || "seu pedido";
    const clonedNodes: MailFlowNode[] = JSON.parse(JSON.stringify(baseTemplate.nodes));
    for (const n of clonedNodes) {
      if (n.type === "email" && typeof n.data.subject === "string") {
        n.data.subject = n.data.subject.replace(/\{\{produto\|[^}]+\}\}/g, `{{produto|${prod}}}`);
      }
    }

    return {
      source: "template" as const,
      name: data.productName.trim() ? `${baseTemplate.name} — ${data.productName.trim()}` : baseTemplate.name,
      description: data.objective.slice(0, 180),
      triggerType: baseTemplate.triggerType,
      triggerEvent: baseTemplate.triggerEvent,
      nodes: clonedNodes as any[],
      edges: JSON.parse(JSON.stringify(baseTemplate.edges)) as any[],
    };
  });
