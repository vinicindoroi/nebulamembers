import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { renderEmailHtml } from "./mailmkt/core";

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
  type: z.enum(["trigger", "email", "delay", "condition", "split"]),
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
        skipWaits: z.boolean().default(true),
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
      skipWaits: data.skipWaits,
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
