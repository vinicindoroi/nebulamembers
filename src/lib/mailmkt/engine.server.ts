import {
  delayToMs,
  findStartNodeId,
  interpolateTemplate,
  renderEmailHtml,
  resolveNextNodeId,
  type DelayNodeData,
  type EmailNodeData,
  type MailFlowEdge,
  type MailFlowNode,
} from "./core";
import { decryptResendKey, sendResendEmail } from "./resend.server";

type AdminDb = {
  from: (table: string) => any;
};

export interface MailConfigRow {
  user_id: string;
  resend_api_key: string;
  default_from_name: string;
  default_from_email: string;
  default_reply_to: string;
  webhook_secret: string;
}

export interface MailFlowRow {
  id: string;
  user_id: string;
  name: string;
  active: boolean;
  nodes: MailFlowNode[];
  edges: MailFlowEdge[];
}

export interface MailEnrollmentRow {
  id: string;
  flow_id: string;
  user_id: string;
  recipient_email: string;
  recipient_name: string;
  variables: Record<string, unknown>;
  current_node_id: string | null;
  status: "active" | "waiting" | "completed" | "failed" | "cancelled";
  next_run_at: string;
  steps_executed: number;
}

const MAX_IMMEDIATE_STEPS = 25;

function buildFromHeader(name?: string, email?: string): string {
  const cleanEmail = (email ?? "").trim();
  const cleanName = (name ?? "").trim();
  if (!cleanEmail) return "";
  return cleanName ? `${cleanName} <${cleanEmail}>` : cleanEmail;
}

export async function advanceEnrollment(
  db: AdminDb,
  enrollment: MailEnrollmentRow,
  flow: MailFlowRow,
  config: MailConfigRow,
  source: "flow" | "manual" | "webhook" | "cron" = "flow",
  options?: { skipWaits?: boolean },
): Promise<{ status: string; emailsSent: number; error?: string }> {
  const nodes = Array.isArray(flow.nodes) ? flow.nodes : [];
  const edges = Array.isArray(flow.edges) ? flow.edges : [];
  const vars = {
    ...(enrollment.variables ?? {}),
    email: enrollment.recipient_email,
    nome: enrollment.recipient_name || (enrollment.variables?.nome as string) || "",
  };

  let apiKey = "";
  try {
    apiKey = await decryptResendKey(config.resend_api_key, config.user_id);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Falha ao ler API key do Resend";
    await db
      .from("mailmkt_enrollments")
      .update({ status: "failed", last_error: msg, updated_at: new Date().toISOString() })
      .eq("id", enrollment.id);
    return { status: "failed", emailsSent: 0, error: msg };
  }

  let currentNodeId = enrollment.current_node_id;
  // If resuming from a waiting delay node, step past the delay node now
  if (enrollment.status === "waiting" && currentNodeId) {
    const currentNode = nodes.find((n) => n.id === currentNodeId);
    if (currentNode?.type === "delay") {
      currentNodeId = resolveNextNodeId(currentNodeId, nodes, edges, vars);
    }
  } else if (!currentNodeId) {
    currentNodeId = findStartNodeId(nodes, edges);
  }

  const visited = new Set<string>();
  let emailsSent = 0;
  let stepsExecuted = enrollment.steps_executed ?? 0;

  while (currentNodeId && visited.size < MAX_IMMEDIATE_STEPS) {
    if (visited.has(currentNodeId)) {
      break; // cycle protection
    }
    visited.add(currentNodeId);

    const node = nodes.find((n) => n.id === currentNodeId);
    if (!node) break;

    if (node.type === "trigger" || node.type === "condition" || node.type === "split") {
      stepsExecuted++;
      currentNodeId = resolveNextNodeId(node.id, nodes, edges, vars);
      continue;
    }

    if (node.type === "delay") {
      if (options?.skipWaits) {
        stepsExecuted++;
        currentNodeId = resolveNextNodeId(node.id, nodes, edges, vars);
        continue;
      }
      const d = node.data as DelayNodeData;
      const waitMs = delayToMs(d.amount, d.unit);
      const nextRunAt = new Date(Date.now() + waitMs).toISOString();
      await db
        .from("mailmkt_enrollments")
        .update({
          current_node_id: node.id,
          status: "waiting",
          next_run_at: nextRunAt,
          steps_executed: stepsExecuted + 1,
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", enrollment.id);
      return { status: "waiting", emailsSent };
    }

    if (node.type === "email") {
      const d = node.data as EmailNodeData;
      const fromEmail = (d.fromEmail || config.default_from_email || "").trim();
      const fromName = (d.fromName || config.default_from_name || "").trim();
      const from = buildFromHeader(fromName, fromEmail);
      const replyTo = (d.replyTo || config.default_reply_to || "").trim();

      if (!apiKey) {
        const msg = "API Key do Resend não configurada.";
        await db.from("mailmkt_logs").insert({
          user_id: config.user_id,
          flow_id: flow.id,
          enrollment_id: enrollment.id,
          recipient_email: enrollment.recipient_email,
          subject: d.subject || "(sem assunto)",
          step_label: d.label || "Email",
          ok: false,
          source,
          error: msg,
        });
        await db
          .from("mailmkt_enrollments")
          .update({ status: "failed", current_node_id: node.id, last_error: msg, updated_at: new Date().toISOString() })
          .eq("id", enrollment.id);
        return { status: "failed", emailsSent, error: msg };
      }

      if (!from) {
        const msg = "Remetente (From Email) não configurado.";
        await db.from("mailmkt_logs").insert({
          user_id: config.user_id,
          flow_id: flow.id,
          enrollment_id: enrollment.id,
          recipient_email: enrollment.recipient_email,
          subject: d.subject || "(sem assunto)",
          step_label: d.label || "Email",
          ok: false,
          source,
          error: msg,
        });
        await db
          .from("mailmkt_enrollments")
          .update({ status: "failed", current_node_id: node.id, last_error: msg, updated_at: new Date().toISOString() })
          .eq("id", enrollment.id);
        return { status: "failed", emailsSent, error: msg };
      }

      const subject = interpolateTemplate(d.subject || "Mensagem", vars);
      const { html, text } = renderEmailHtml({
        body: d.body || "",
        bodyMode: d.bodyMode,
        preheader: d.preheader,
        ctaLabel: d.ctaLabel,
        ctaUrl: d.ctaUrl,
        vars,
      });

      const res = await sendResendEmail({
        apiKey,
        from,
        to: enrollment.recipient_email,
        subject,
        html,
        text,
        replyTo: replyTo || undefined,
      });

      await db.from("mailmkt_logs").insert({
        user_id: config.user_id,
        flow_id: flow.id,
        enrollment_id: enrollment.id,
        recipient_email: enrollment.recipient_email,
        subject,
        step_label: d.label || "Email",
        resend_id: res.id ?? null,
        ok: res.ok,
        status_code: res.statusCode || null,
        source,
        error: res.error ?? null,
      });

      if (!res.ok) {
        await db
          .from("mailmkt_enrollments")
          .update({
            status: "failed",
            current_node_id: node.id,
            last_error: res.error ?? "Erro no Resend",
            updated_at: new Date().toISOString(),
          })
          .eq("id", enrollment.id);
        return { status: "failed", emailsSent, error: res.error };
      }

      emailsSent++;
      stepsExecuted++;
      currentNodeId = resolveNextNodeId(node.id, nodes, edges, vars);
      continue;
    }

    break;
  }

  await db
    .from("mailmkt_enrollments")
    .update({
      current_node_id: null,
      status: "completed",
      steps_executed: stepsExecuted,
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", enrollment.id);

  return { status: "completed", emailsSent };
}

export async function enrollAndExecuteFlow(
  db: AdminDb,
  params: {
    flow: MailFlowRow;
    config: MailConfigRow;
    email: string;
    name?: string;
    variables?: Record<string, unknown>;
    source?: "manual" | "webhook";
    skipWaits?: boolean;
  },
) {
  const startNodeId = findStartNodeId(params.flow.nodes ?? [], params.flow.edges ?? []);
  const { data: inserted, error } = await db
    .from("mailmkt_enrollments")
    .insert({
      flow_id: params.flow.id,
      user_id: params.flow.user_id,
      recipient_email: params.email.trim().toLowerCase(),
      recipient_name: (params.name ?? "").trim(),
      variables: params.variables ?? {},
      current_node_id: startNodeId,
      status: "active",
      next_run_at: new Date().toISOString(),
      steps_executed: 0,
    })
    .select("*")
    .single();

  if (error || !inserted) {
    throw new Error(error?.message || "Falha ao registrar contato no fluxo.");
  }

  const result = await advanceEnrollment(
    db,
    inserted as MailEnrollmentRow,
    params.flow,
    params.config,
    params.source ?? "webhook",
    { skipWaits: params.skipWaits },
  );

  return { enrollmentId: inserted.id as string, ...result };
}

export async function runDueMailMktEnrollments(db: AdminDb, onlyUserId?: string) {
  const nowIso = new Date().toISOString();
  let query = db
    .from("mailmkt_enrollments")
    .select("*")
    .in("status", ["active", "waiting"])
    .lte("next_run_at", nowIso)
    .order("next_run_at", { ascending: true })
    .limit(50);

  if (onlyUserId) query = query.eq("user_id", onlyUserId);

  const { data: due, error } = await query;
  if (error) throw new Error(error.message);

  const enrollments = (due ?? []) as MailEnrollmentRow[];
  if (enrollments.length === 0) return { processed: 0, emailsSent: 0 };

  let processed = 0;
  let emailsSent = 0;

  for (const enrollment of enrollments) {
    // Optimistic claim so overlapping crons don't double-send
    const lockUntil = new Date(Date.now() + 5 * 60_000).toISOString();
    const { data: claimed } = await db
      .from("mailmkt_enrollments")
      .update({ next_run_at: lockUntil })
      .eq("id", enrollment.id)
      .eq("next_run_at", enrollment.next_run_at)
      .select("id");
    if (!claimed || claimed.length === 0) continue;

    const [{ data: flow }, { data: config }] = await Promise.all([
      db.from("mailmkt_flows").select("*").eq("id", enrollment.flow_id).maybeSingle(),
      db.from("mailmkt_configs").select("*").eq("user_id", enrollment.user_id).maybeSingle(),
    ]);

    if (!flow || !config) {
      await db
        .from("mailmkt_enrollments")
        .update({ status: "failed", last_error: "Fluxo ou configuração Resend ausente.", updated_at: new Date().toISOString() })
        .eq("id", enrollment.id);
      continue;
    }

    const r = await advanceEnrollment(db, enrollment, flow as MailFlowRow, config as MailConfigRow, "cron");
    processed++;
    emailsSent += r.emailsSent;
  }

  return { processed, emailsSent };
}
