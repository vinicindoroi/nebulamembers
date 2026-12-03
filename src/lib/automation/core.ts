import type { CampaignLevel, CampaignRow } from "@/lib/meta/campaign-rows";

export const AUTOMATION_METRICS = ["spend", "cpa", "roi", "roas", "profit", "margin", "cpc", "budget", "sales", "revenue", "impressions", "clicks", "ic", "ctr", "cpm", "cpi"] as const;
export type AutomationMetric = (typeof AUTOMATION_METRICS)[number];
export type AutomationOperator = "gt" | "gte" | "lt" | "lte" | "eq" | "between";
export type AutomationCondition = { metric: AutomationMetric; operator: AutomationOperator; value: number; value_max: number | null };
export type AutomationPeriod = "today" | "yesterday" | "7d" | "30d";
export type AutomationFrequency = "15min" | "30min" | "1h" | "6h" | "daily";
export type AutomationAction = "activate" | "pause" | "increase_budget" | "decrease_budget" | "set_budget" | "increase_bid" | "decrease_bid" | "set_bid";
export type AutomationApplyTo = "active_campaigns" | "paused_campaigns" | "all_campaigns" | "active_adsets" | "paused_adsets" | "active_ads" | "paused_ads";

export type AutomationRule = {
  id: string;
  user_id: string;
  name: string;
  ad_account_ids: string[];
  apply_to: AutomationApplyTo;
  name_filter: string | null;
  action: AutomationAction;
  action_value: number | null;
  action_value_type: "percent" | "fixed" | null;
  action_max_budget: number | null;
  action_min_budget: number | null;
  action_max_bid: number | null;
  action_min_bid: number | null;
  condition_level: "object" | "dashboard";
  period: AutomationPeriod;
  frequency: AutomationFrequency;
  cooldown_minutes: number;
  daily_execution_limit: number | null;
  active_from: string | null;
  active_to: string | null;
  active: boolean;
  simulation_mode: boolean;
  last_run_at: string | null;
  next_run_at: string | null;
  created_at: string;
  updated_at: string;
};

const ratio = (value: number, total: number) => total > 0 ? value / total : null;

/** Metrics used by rule conditions. Margin and CTR are percentages; ROI and ROAS are ratios. */
export function deriveAutomationMetrics(row: Pick<CampaignRow, "spend" | "sales" | "revenue" | "clicks" | "impressions" | "ic" | "budget">) {
  const profit = row.revenue - row.spend;
  return {
    spend: row.spend,
    sales: row.sales,
    revenue: row.revenue,
    clicks: row.clicks,
    impressions: row.impressions,
    ic: row.ic,
    budget: row.budget,
    cpa: ratio(row.spend, row.sales),
    roas: ratio(row.revenue, row.spend),
    profit,
    roi: ratio(profit, row.spend),
    margin: ratio(profit, row.revenue) == null ? null : ratio(profit, row.revenue)! * 100,
    cpc: ratio(row.spend, row.clicks),
    ctr: ratio(row.clicks, row.impressions) == null ? null : ratio(row.clicks, row.impressions)! * 100,
    cpm: ratio(row.spend, row.impressions) == null ? null : ratio(row.spend, row.impressions)! * 1000,
    cpi: ratio(row.spend, row.ic),
  } satisfies Record<AutomationMetric, number | null>;
}

export function evalAutomationCondition(metric: number | null | undefined, condition: AutomationCondition): boolean {
  if (metric == null || !Number.isFinite(metric)) return false;
  const { operator, value } = condition;
  if (operator === "gt") return metric > value;
  if (operator === "gte") return metric >= value;
  if (operator === "lt") return metric < value;
  if (operator === "lte") return metric <= value;
  if (operator === "eq") return Math.abs(metric - value) < 1e-9;
  return condition.value_max != null && metric >= Math.min(value, condition.value_max) && metric <= Math.max(value, condition.value_max);
}

export function automationPeriodRange(period: AutomationPeriod, now = new Date()) {
  // Regras usam o dia de calendário de Brasília (UTC-3), inclusive quando o servidor está em UTC.
  const today = new Date(now.getTime() - 3 * 60 * 60_000);
  today.setUTCHours(0, 0, 0, 0);
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  if (period === "today") return { from: iso(today), to: iso(today) };
  if (period === "yesterday") {
    const yesterday = new Date(today.getTime() - 86_400_000);
    return { from: iso(yesterday), to: iso(yesterday) };
  }
  const days = period === "7d" ? 6 : 29;
  return { from: iso(new Date(today.getTime() - days * 86_400_000)), to: iso(today) };
}

export function automationFrequencyMs(frequency: AutomationFrequency) {
  if (frequency === "15min") return 15 * 60_000;
  if (frequency === "30min") return 30 * 60_000;
  if (frequency === "1h") return 60 * 60_000;
  if (frequency === "6h") return 6 * 60 * 60_000;
  return 24 * 60 * 60_000;
}

export function automationApplyToLevel(applyTo: AutomationApplyTo): { level: Exclude<CampaignLevel, "account">; wantActive: boolean | null } {
  if (applyTo === "active_campaigns") return { level: "campaign", wantActive: true };
  if (applyTo === "paused_campaigns") return { level: "campaign", wantActive: false };
  if (applyTo === "all_campaigns") return { level: "campaign", wantActive: null };
  if (applyTo === "active_adsets") return { level: "adset", wantActive: true };
  if (applyTo === "paused_adsets") return { level: "adset", wantActive: false };
  return { level: "ad", wantActive: applyTo === "active_ads" };
}

export function automationStatusMatches(status: string | null, wantActive: boolean | null) {
  if (wantActive == null) return true;
  return wantActive ? status === "ACTIVE" : status === "PAUSED";
}

/** True inside the Brasília execution window, including windows crossing midnight. */
export function automationWithinWindow(from: string | null, to: string | null, now = new Date()) {
  if (!from || !to) return true;
  const brasil = new Date(now.getTime() - 3 * 60 * 60_000);
  const current = brasil.getUTCHours() * 60 + brasil.getUTCMinutes();
  const parse = (value: string) => {
    const [hours = 0, minutes = 0] = value.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const start = parse(from), end = parse(to);
  return start <= end ? current >= start && current <= end : current >= start || current <= end;
}

/** Computes a budget/bid in the account's native currency, respecting the optional safety limits. */
export function computeAutomationAmount(
  action: AutomationAction,
  current: number | null,
  value: number | null,
  valueType: "percent" | "fixed" | null,
  minimum: number | null,
  maximum: number | null,
): number | null {
  if (value == null || !["increase_budget", "decrease_budget", "set_budget", "increase_bid", "decrease_bid", "set_bid"].includes(action)) return null;
  const base = current ?? 0;
  const increase = action === "increase_budget" || action === "increase_bid";
  const decrease = action === "decrease_budget" || action === "decrease_bid";
  let next = valueType === "percent"
    ? increase ? base * (1 + value / 100) : decrease ? base * (1 - value / 100) : base * (value / 100)
    : increase ? base + value : decrease ? base - value : value;
  if (maximum != null) next = Math.min(next, maximum);
  if (minimum != null) next = Math.max(next, minimum);
  return Math.max(0, Math.round(next * 100) / 100);
}
