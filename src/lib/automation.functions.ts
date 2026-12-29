import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { z } from "zod";
import { AUTOMATION_METRICS } from "./automation/core";

async function approvedAutomation(supabase: SupabaseClient<Database>) {
  const { approvedMetaUser } = await import("./meta/storage.server");
  await approvedMetaUser(supabase);
  const [{ data: admin }, { data: visibility }] = await Promise.all([
    supabase.rpc("has_role", { _user_id: (await supabase.auth.getUser()).data.user?.id ?? "", _role: "admin" }),
    supabase.from("app_settings").select("value").eq("key", "tab_visibility").maybeSingle(),
  ]);
  const { isTabPublic } = await import("./plan-access");
  if (!admin && !isTabPublic((visibility?.value ?? null) as Record<string, boolean> | null, "/automation")) throw new Error("A aba Regras Automáticas ainda não está disponível.");
}

const applyTo = z.enum(["active_campaigns", "paused_campaigns", "all_campaigns", "active_adsets", "paused_adsets", "active_ads", "paused_ads"]);
const action = z.enum(["activate", "pause", "increase_budget", "decrease_budget", "set_budget", "increase_bid", "decrease_bid", "set_bid"]);
const condition = z.object({
  metric: z.enum(AUTOMATION_METRICS), operator: z.enum(["gt", "gte", "lt", "lte", "eq", "between"]),
  value: z.number().finite(), value_max: z.number().finite().nullable().optional(),
});
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/).nullable().optional();
const ruleInput = z.object({
  id: z.string().uuid().optional(), name: z.string().trim().min(1).max(200),
  ad_account_ids: z.array(z.string().regex(/^act_\d+$/)).max(500).default([]), apply_to: applyTo,
  name_filter: z.string().trim().max(200).nullable().optional(), action,
  action_value: z.number().positive().max(10_000_000).nullable().optional(), action_value_type: z.enum(["percent", "fixed"]).nullable().optional(),
  action_max_budget: z.number().positive().max(10_000_000).nullable().optional(), action_min_budget: z.number().positive().max(10_000_000).nullable().optional(),
  action_max_bid: z.number().positive().max(10_000_000).nullable().optional(), action_min_bid: z.number().positive().max(10_000_000).nullable().optional(),
  condition_level: z.enum(["object", "dashboard"]), period: z.enum(["today", "yesterday", "7d", "30d"]), frequency: z.enum(["15min", "30min", "1h", "6h", "daily"]),
  cooldown_minutes: z.number().int().min(0).max(43_200).default(60), daily_execution_limit: z.number().int().min(1).max(10_000).nullable().optional(),
  active_from: time, active_to: time, active: z.boolean().default(true), simulation_mode: z.boolean().default(true), conditions: z.array(condition).min(1).max(30),
}).superRefine((rule, ctx) => {
  const amountAction = !["activate", "pause"].includes(rule.action);
  if (amountAction && (rule.action_value == null || !rule.action_value_type)) ctx.addIssue({ code: "custom", message: "Informe o valor e o tipo da ação." });
  if (rule.action.endsWith("_bid") && !["active_adsets", "paused_adsets"].includes(rule.apply_to)) ctx.addIssue({ code: "custom", message: "Ações de lance só valem para conjuntos." });
  if (rule.action.endsWith("_budget") && ["active_ads", "paused_ads"].includes(rule.apply_to)) ctx.addIssue({ code: "custom", message: "Anúncios não têm orçamento próprio." });
  if (rule.conditions.some((c) => c.operator === "between" && c.value_max == null)) ctx.addIssue({ code: "custom", message: "Complete os dois valores da condição Entre." });
});

export const listAutomationRules = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await approvedAutomation(context.supabase);
  const { data: rules, error } = await context.supabase.from("student_meta_automation_rules").select("*").eq("user_id", context.userId).order("created_at", { ascending: false });
  if (error) throw new Error("Não foi possível carregar as regras.");
  const ids = (rules ?? []).map((rule) => rule.id);
  const { data: conditions } = ids.length ? await context.supabase.from("student_meta_automation_conditions").select("*").in("rule_id", ids) : { data: [] };
  return { rules: (rules ?? []).map((rule) => ({ ...rule, conditions: (conditions ?? []).filter((item) => item.rule_id === rule.id) })) };
});

export const upsertAutomationRule = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data) => ruleInput.parse(data)).handler(async ({ data, context }) => {
    await approvedAutomation(context.supabase);
    const payload = {
      user_id: context.userId, name: data.name, ad_account_ids: data.ad_account_ids, apply_to: data.apply_to, name_filter: data.name_filter || null,
      action: data.action, action_value: data.action_value ?? null, action_value_type: data.action_value_type ?? null,
      action_max_budget: data.action_max_budget ?? null, action_min_budget: data.action_min_budget ?? null,
      action_max_bid: data.action_max_bid ?? null, action_min_bid: data.action_min_bid ?? null,
      condition_level: data.condition_level, period: data.period, frequency: data.frequency, cooldown_minutes: data.cooldown_minutes,
      daily_execution_limit: data.daily_execution_limit ?? null, active_from: data.active_from ?? null, active_to: data.active_to ?? null,
      active: data.active, simulation_mode: data.simulation_mode, next_run_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    };
    let id = data.id;
    if (id) {
      const { error } = await context.supabase.from("student_meta_automation_rules").update(payload).eq("id", id).eq("user_id", context.userId);
      if (error) throw new Error("Não foi possível salvar a regra.");
      await context.supabase.from("student_meta_automation_conditions").delete().eq("rule_id", id);
    } else {
      const { data: inserted, error } = await context.supabase.from("student_meta_automation_rules").insert(payload).select("id").single();
      if (error) throw new Error("Não foi possível criar a regra.");
      id = inserted.id;
    }
    const { error } = await context.supabase.from("student_meta_automation_conditions").insert(data.conditions.map((item) => ({ rule_id: id!, metric: item.metric, operator: item.operator, value: item.value, value_max: item.value_max ?? null })));
    if (error) throw new Error("A regra foi salva, mas as condições não puderam ser gravadas.");
    return { ok: true, id };
  });

export const deleteAutomationRule = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data)).handler(async ({ data, context }) => {
    await approvedAutomation(context.supabase);
    const { error } = await context.supabase.from("student_meta_automation_rules").delete().eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error("Não foi possível excluir a regra.");
    return { ok: true };
  });

export const toggleAutomationRule = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid(), active: z.boolean() }).parse(data)).handler(async ({ data, context }) => {
    await approvedAutomation(context.supabase);
    const { error } = await context.supabase.from("student_meta_automation_rules").update({ active: data.active, next_run_at: data.active ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error("Não foi possível alterar a regra.");
    return { ok: true };
  });

export const setAutomationSimulation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid(), simulation: z.boolean() }).parse(data)).handler(async ({ data, context }) => {
    await approvedAutomation(context.supabase);
    const { error } = await context.supabase.from("student_meta_automation_rules").update({ simulation_mode: data.simulation, updated_at: new Date().toISOString() }).eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error("Não foi possível alterar o modo.");
    return { ok: true };
  });

export const duplicateAutomationRule = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data)).handler(async ({ data, context }) => {
    await approvedAutomation(context.supabase);
    const { data: source } = await context.supabase.from("student_meta_automation_rules").select("*").eq("id", data.id).eq("user_id", context.userId).maybeSingle();
    if (!source) throw new Error("Regra não encontrada.");
    const { id: _id, created_at: _created, updated_at: _updated, last_run_at: _last, next_run_at: _next, ...rest } = source;
    const { data: inserted, error } = await context.supabase.from("student_meta_automation_rules").insert({ ...rest, name: `${source.name} (cópia)`, active: false, simulation_mode: true, next_run_at: new Date().toISOString() }).select("id").single();
    if (error) throw new Error("Não foi possível duplicar a regra.");
    const { data: conditions } = await context.supabase.from("student_meta_automation_conditions").select("metric, operator, value, value_max").eq("rule_id", source.id);
    if (conditions?.length) await context.supabase.from("student_meta_automation_conditions").insert(conditions.map((item) => ({ ...item, rule_id: inserted.id })));
    return { ok: true, id: inserted.id };
  });

export const getAutomationRuleRuns = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ ruleId: z.string().uuid() }).parse(data)).handler(async ({ data, context }) => {
    await approvedAutomation(context.supabase);
    const { data: runs } = await context.supabase.from("student_meta_automation_runs").select("*").eq("rule_id", data.ruleId).eq("user_id", context.userId).order("executed_at", { ascending: false }).limit(50);
    return { runs: runs ?? [] };
  });

export const getAutomationSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await approvedAutomation(context.supabase);
  const { data } = await context.supabase.from("student_meta_automation_settings").select("*").eq("user_id", context.userId).maybeSingle();
  return { settings: data ?? { emergency_pause: false, global_daily_budget_change_limit: null, global_daily_bid_change_limit: null } };
});

export const setAutomationSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ emergency_pause: z.boolean().optional(), global_daily_budget_change_limit: z.number().int().min(1).nullable().optional(), global_daily_bid_change_limit: z.number().int().min(1).nullable().optional() }).parse(data)).handler(async ({ data, context }) => {
    await approvedAutomation(context.supabase);
    const { error } = await context.supabase.from("student_meta_automation_settings").upsert({ user_id: context.userId, ...data, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw new Error("Não foi possível salvar os limites.");
    return { ok: true };
  });

export const listAutomationAccounts = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await approvedAutomation(context.supabase);
  const { loadProfiles } = await import("./meta/profiles.server");
  const { profiles } = await loadProfiles((await (await import("./group-integrations.server")).integrationOwner(context.userId, "meta")).ownerId);
  const seen = new Set<string>();
  return profiles.flatMap((profile) => profile.accounts).filter((account) => account.enabled && !seen.has(account.id) && seen.add(account.id)).map((account) => ({ id: account.id, name: account.name }));
});

export const runAutomationRuleNow = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ ruleId: z.string().uuid() }).parse(data)).handler(async ({ data, context }) => {
    await approvedAutomation(context.supabase);
    const { data: rule } = await context.supabase.from("student_meta_automation_rules").select("*").eq("id", data.ruleId).eq("user_id", context.userId).maybeSingle();
    if (!rule) throw new Error("Regra não encontrada.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { evaluateAutomationRule } = await import("./automation/engine.server");
    const result = await evaluateAutomationRule(supabaseAdmin, rule as unknown as import("./automation/core").AutomationRule, { forceDryRun: true });
    await supabaseAdmin.from("student_meta_automation_runs").insert({ rule_id: rule.id, user_id: context.userId, simulated: true, objects_evaluated: result.objectsEvaluated, objects_affected: result.affected as never, result: result.result, error_detail: result.error ?? null });
    return result;
  });
