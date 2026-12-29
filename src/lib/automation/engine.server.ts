import type { SupabaseClient } from "@supabase/supabase-js";
import {
  automationApplyToLevel, automationFrequencyMs, automationPeriodRange, automationStatusMatches, automationWithinWindow,
  computeAutomationAmount, deriveAutomationMetrics, evalAutomationCondition,
  type AutomationCondition, type AutomationRule,
} from "./core";
import { attributeSales, convertRows, pickDisplayCurrency, sumRows, type CampaignRow } from "@/lib/meta/campaign-rows";

type Db = SupabaseClient<any>;
export type AutomationState = { status?: string | null; budget?: number | null; bid?: number | null };
export type AffectedObject = {
  object_id: string;
  object_name: string;
  level: "campaign" | "adset" | "ad";
  action: AutomationRule["action"];
  before?: AutomationState;
  after?: AutomationState;
  skipped?: string;
  error?: string;
};
export type Evaluation = {
  objectsEvaluated: number;
  affected: AffectedObject[];
  result: "success" | "partial_error" | "error" | "no_match";
  error?: string;
};

const BUDGET_ACTIONS = new Set(["increase_budget", "decrease_budget", "set_budget"]);
const BID_ACTIONS = new Set(["increase_bid", "decrease_bid", "set_bid"]);
const dayStartBrasil = () => {
  const { from } = automationPeriodRange("today");
  return new Date(`${from}T00:00:00-03:00`).toISOString();
};

async function countChangesToday(admin: Db, userId: string, kind: "budget" | "bid") {
  const { data } = await admin.from("student_meta_automation_runs").select("objects_affected, simulated")
    .eq("user_id", userId).gte("executed_at", dayStartBrasil());
  let count = 0;
  for (const run of data ?? []) {
    if (run.simulated) continue;
    for (const object of (run.objects_affected ?? []) as AffectedObject[]) {
      if (object.error || object.skipped) continue;
      if (kind === "budget" && BUDGET_ACTIONS.has(object.action)) count++;
      if (kind === "bid" && BID_ACTIONS.has(object.action)) count++;
    }
  }
  return count;
}

async function countRuleExecutionsToday(admin: Db, ruleId: string) {
  const { data } = await admin.from("student_meta_automation_runs").select("objects_affected")
    .eq("rule_id", ruleId).gte("executed_at", dayStartBrasil());
  return (data ?? []).reduce((total, run) => total + ((run.objects_affected ?? []) as AffectedObject[]).filter((o) => !o.skipped && !o.error).length, 0);
}

async function recentObjectIds(admin: Db, ruleId: string, cooldownMinutes: number) {
  if (cooldownMinutes <= 0) return new Set<string>();
  const since = new Date(Date.now() - cooldownMinutes * 60_000).toISOString();
  const { data } = await admin.from("student_meta_automation_runs").select("objects_affected")
    .eq("rule_id", ruleId).gte("executed_at", since);
  const ids = new Set<string>();
  for (const run of data ?? []) for (const object of (run.objects_affected ?? []) as AffectedObject[]) if (!object.error && !object.skipped) ids.add(object.object_id);
  return ids;
}

export async function evaluateAutomationRule(admin: Db, inputRule: AutomationRule, opts?: { forceDryRun?: boolean }): Promise<Evaluation> {
  const rule = inputRule;
  const { data: settings } = await admin.from("student_meta_automation_settings")
    .select("emergency_pause, global_daily_budget_change_limit, global_daily_bid_change_limit").eq("user_id", rule.user_id).maybeSingle();
  if (settings?.emergency_pause) return { objectsEvaluated: 0, affected: [], result: "no_match", error: "Pausa de emergência ativa" };

  const { level, wantActive } = automationApplyToLevel(rule.apply_to);
  const { from, to } = automationPeriodRange(rule.period);
  const { fetchMetaCampaignRows } = await import("@/lib/meta/campaign-data.server");
  // A member without their own Meta connection runs rules through the one shared by their group.
  const { ownerId: metaOwnerId } = await (await import("@/lib/group-integrations.server")).integrationOwner(rule.user_id, "meta");
  const fetched = await fetchMetaCampaignRows(metaOwnerId, { level, from, to, adAccountIds: rule.ad_account_ids });
  const nameFilter = rule.name_filter?.trim().toLowerCase();
  let candidates = fetched.rows.filter((row) => automationStatusMatches(row.status, wantActive) && (!nameFilter || row.name.toLowerCase().includes(nameFilter)));
  if (!candidates.length) return { objectsEvaluated: 0, affected: [], result: "no_match" };

  const { stripeSalesFor } = await import("@/lib/meta-campaigns.functions");
  const stripe = await stripeSalesFor(rule.user_id, from, to, 180).catch(() => null);
  const displayCurrency = pickDisplayCurrency(candidates, stripe?.currency?.toUpperCase() ?? null);
  const foreign = [...new Set(candidates.map((row) => (row.currency ?? displayCurrency).toUpperCase()).filter((currency) => currency !== displayCurrency))];
  const { exchangeRate } = await import("@/lib/revenue-exchange.server");
  const rates: Record<string, number> = {};
  await Promise.all(foreign.map(async (currency) => { const rate = await exchangeRate(currency, displayCurrency); if (rate) rates[currency] = rate; }));
  const { missing } = convertRows(candidates, displayCurrency, rates);
  const conversionWarning = missing.length ? `Sem cotação para ${missing.join(", ")}; a regra não executou para evitar misturar moedas.` : null;
  if (conversionWarning && !(opts?.forceDryRun ?? rule.simulation_mode)) return { objectsEvaluated: candidates.length, affected: [], result: "error", error: conversionWarning };
  if (stripe) attributeSales(candidates, stripe.sales);

  const { data: conditionRows } = await admin.from("student_meta_automation_conditions").select("metric, operator, value, value_max").eq("rule_id", rule.id);
  const conditions = (conditionRows ?? []) as AutomationCondition[];
  if (!conditions.length) return { objectsEvaluated: candidates.length, affected: [], result: "error", error: "A regra não tem condições." };

  if (rule.condition_level === "object") {
    candidates = candidates.filter((row) => {
      const metrics = deriveAutomationMetrics(row);
      return conditions.every((condition) => evalAutomationCondition(metrics[condition.metric], condition));
    });
  } else {
    const metrics = deriveAutomationMetrics(sumRows(candidates));
    if (!conditions.every((condition) => evalAutomationCondition(metrics[condition.metric], condition))) candidates = [];
  }
  if (!candidates.length) return { objectsEvaluated: fetched.rows.length, affected: [], result: "no_match" };
  if (!automationWithinWindow(rule.active_from, rule.active_to)) return { objectsEvaluated: candidates.length, affected: [], result: "no_match", error: "Fora do intervalo de execução" };

  if (rule.daily_execution_limit != null) {
    const remaining = Math.max(0, rule.daily_execution_limit - await countRuleExecutionsToday(admin, rule.id));
    candidates = candidates.slice(0, remaining);
    if (!candidates.length) return { objectsEvaluated: fetched.rows.length, affected: [], result: "no_match", error: "Limite diário atingido" };
  }
  const recent = await recentObjectIds(admin, rule.id, rule.cooldown_minutes);
  candidates = candidates.filter((row) => !recent.has(row.id));
  if (!candidates.length) return { objectsEvaluated: fetched.rows.length, affected: [], result: "no_match", error: "Todos os itens estão em intervalo de espera" };

  const simulate = opts?.forceDryRun ?? rule.simulation_mode;
  if (!simulate && fetched.warnings.length) return { objectsEvaluated: candidates.length, affected: [], result: "error", error: `Leitura incompleta da Meta: ${fetched.warnings.join(" · ")}` };
  const isBudget = BUDGET_ACTIONS.has(rule.action), isBid = BID_ACTIONS.has(rule.action);
  let remainingBudget = Number.POSITIVE_INFINITY, remainingBid = Number.POSITIVE_INFINITY;
  if (!simulate && isBudget && settings?.global_daily_budget_change_limit != null) remainingBudget = Math.max(0, settings.global_daily_budget_change_limit - await countChangesToday(admin, rule.user_id, "budget"));
  if (!simulate && isBid && settings?.global_daily_bid_change_limit != null) remainingBid = Math.max(0, settings.global_daily_bid_change_limit - await countChangesToday(admin, rule.user_id, "bid"));

  const affected: AffectedObject[] = [];
  let hadError = false, applied = 0;
  const { createMetaReader } = await import("@/lib/meta/api.server");
  for (const row of candidates) {
    const target = fetched.targets.find((item) => item.account.id === row.account_id);
    const base: AffectedObject = { object_id: row.id, object_name: row.name, level, action: rule.action };
    if (!simulate && !target?.token) {
      hadError = true;
      affected.push({ ...base, error: "Conta sem conexão Meta ativa." });
      continue;
    }
    if (!simulate && !target!.canManage) {
      hadError = true;
      affected.push({ ...base, error: "Conexão Meta somente leitura para esta conta. Gere um token com ads_management e conecte de novo para a regra poder editar." });
      continue;
    }
    if (!simulate && ((isBudget && remainingBudget <= 0) || (isBid && remainingBid <= 0))) {
      affected.push({ ...base, skipped: isBudget ? "global_budget_limit" : "global_bid_limit" });
      continue;
    }
    try {
      if (rule.action === "activate" || rule.action === "pause") {
        const status = rule.action === "activate" ? "ACTIVE" : "PAUSED";
        if (row.status === status) { affected.push({ ...base, before: { status: row.status }, after: { status }, skipped: "no_change" }); continue; }
        if (!simulate) await createMetaReader(target!.token, target!.secret).post(row.id, { status });
        affected.push({ ...base, before: { status: row.status }, after: { status } });
      } else if (isBid) {
        if (level !== "adset") { affected.push({ ...base, skipped: "bid_only_on_adsets" }); continue; }
        const current = row.bid_amount != null && Number(row.bid_amount) > 0 ? Number(row.bid_amount) / 100 : null;
        const next = computeAutomationAmount(rule.action, current, rule.action_value, rule.action_value_type, rule.action_min_bid, rule.action_max_bid);
        if (next == null || next === current) { affected.push({ ...base, before: { bid: current }, after: { bid: next }, skipped: "no_change" }); continue; }
        if (!simulate) await createMetaReader(target!.token, target!.secret).post(row.id, { bid_amount: String(Math.round(next * 100)) });
        affected.push({ ...base, before: { bid: current }, after: { bid: next } });
      } else {
        if (level === "ad") { affected.push({ ...base, skipped: "ads_have_no_budget" }); continue; }
        const current = row.native_budget ?? row.budget;
        const next = computeAutomationAmount(rule.action, current, rule.action_value, rule.action_value_type, rule.action_min_budget, rule.action_max_budget);
        if (next == null || next === current) { affected.push({ ...base, before: { budget: current }, after: { budget: next }, skipped: "no_change" }); continue; }
        if (!simulate) await createMetaReader(target!.token, target!.secret).post(row.id, { daily_budget: String(Math.round(next * 100)) });
        affected.push({ ...base, before: { budget: current }, after: { budget: next } });
      }
      applied++;
      if (!simulate && isBudget) remainingBudget--;
      if (!simulate && isBid) remainingBid--;
    } catch (error) {
      hadError = true;
      affected.push({ ...base, error: error instanceof Error ? error.message : "Falha ao atualizar na Meta" });
    }
  }
  if (!simulate && applied) await admin.from("student_meta_reports").delete().eq("user_id", metaOwnerId).like("cache_key", "rows:%");
  const successful = affected.filter((object) => !object.error).length;
  return {
    objectsEvaluated: fetched.rows.length,
    affected,
    result: hadError ? successful > 0 ? "partial_error" : "error" : affected.length ? "success" : "no_match",
    ...(conversionWarning ? { error: conversionWarning } : {}),
  };
}

export async function runDueAutomationRules(admin: Db) {
  const now = new Date().toISOString();
  const { data, error } = await admin.from("student_meta_automation_rules").select("*")
    .eq("active", true).or(`next_run_at.is.null,next_run_at.lte.${now}`).order("next_run_at", { ascending: true, nullsFirst: true }).limit(20);
  if (error) throw error;
  let ranRules = 0, totalAffected = 0;
  for (const row of (data ?? []) as AutomationRule[]) {
    const next = new Date(Date.now() + automationFrequencyMs(row.frequency)).toISOString();
    let claim = admin.from("student_meta_automation_rules").update({ next_run_at: next }).eq("id", row.id).eq("active", true);
    claim = row.next_run_at ? claim.eq("next_run_at", row.next_run_at) : claim.is("next_run_at", null);
    const { data: claimed } = await claim.select("id");
    if (!claimed?.length) continue;
    ranRules++;
    try {
      const result = await evaluateAutomationRule(admin, row);
      await admin.from("student_meta_automation_runs").insert({
        rule_id: row.id, user_id: row.user_id, simulated: row.simulation_mode,
        objects_evaluated: result.objectsEvaluated, objects_affected: result.affected as never, result: result.result, error_detail: result.error ?? null,
      });
      totalAffected += result.affected.filter((object) => !object.error && !object.skipped).length;
    } catch (cause) {
      await admin.from("student_meta_automation_runs").insert({
        rule_id: row.id, user_id: row.user_id, simulated: row.simulation_mode,
        objects_evaluated: 0, objects_affected: [], result: "error", error_detail: cause instanceof Error ? cause.message : "Falha ao executar",
      });
    }
    await admin.from("student_meta_automation_rules").update({ last_run_at: new Date().toISOString() }).eq("id", row.id);
  }
  return { ranRules, totalAffected };
}
