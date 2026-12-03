/** Pure: turns Meta insights rows into Campaigns-tab rows. Covered by tests/meta-campaign-rows.mjs. */
export type CampaignLevel = "account" | "campaign" | "adset" | "ad";

export type CampaignRow = {
  in_scope?: boolean;
  id: string; external_id: string; name: string; status: string | null;
  account_id?: string; parent_campaign?: string | null; parent_adset?: string | null; bid_amount?: string | null;
  account_name?: string | null; currency?: string | null;
  budget: number | null; daily_budget?: number | null; lifetime_budget?: number | null;
  native_budget?: number | null; native_currency?: string | null;
  sales: number; spend: number; revenue: number; ic: number; impressions: number; clicks: number;
  reach: number; frequency: number; inline_link_clicks: number; outbound_clicks: number; unique_clicks: number;
  landing_page_views: number; add_to_cart: number; purchases_meta: number; leads: number;
  complete_registration: number; add_payment_info: number;
  video_plays: number; video_p25: number; video_p50: number; video_p75: number; video_p95: number; video_p100: number;
  video_thruplay: number; video_avg_time_watched: number;
  sales_pending: number; sales_refunded: number; sales_rejected: number; sales_incomplete: number; sales_total: number;
  revenue_pending: number; revenue_refunded: number; revenue_gross: number;
};

type Action = { action_type: string; value: string };
export type MetaInsight = {
  account_id?: string; campaign_id?: string; adset_id?: string; ad_id?: string;
  spend?: string; impressions?: string; clicks?: string; reach?: string; frequency?: string;
  inline_link_clicks?: string; unique_clicks?: string;
  outbound_clicks?: Action[]; actions?: Action[]; action_values?: Action[];
  video_play_actions?: Action[]; video_p25_watched_actions?: Action[]; video_p50_watched_actions?: Action[];
  video_p75_watched_actions?: Action[]; video_p95_watched_actions?: Action[]; video_p100_watched_actions?: Action[];
  video_thruplay_watched_actions?: Action[]; video_avg_time_watched_actions?: Action[];
};
export type MetaNode = { id: string; name: string; status: string | null; daily_budget?: string; lifetime_budget?: string };

export const INSIGHT_FIELDS = "account_id,campaign_id,adset_id,ad_id,spend,impressions,clicks,reach,frequency,inline_link_clicks,unique_clicks,outbound_clicks,actions,action_values,video_play_actions,video_p25_watched_actions,video_p50_watched_actions,video_p75_watched_actions,video_p95_watched_actions,video_p100_watched_actions,video_thruplay_watched_actions,video_avg_time_watched_actions";

const n = (v: string | undefined) => { const x = Number(v ?? 0); return Number.isFinite(x) ? x : 0; };
/** First matching action type wins, so the same conversion is never counted twice under aliases. */
export function pickAction(list: Action[] | undefined, types: string[]) {
  if (!list) return 0;
  for (const t of types) { const hit = list.find((a) => a.action_type === t); if (hit) return n(hit.value); }
  return 0;
}
const PURCHASE = ["purchase", "omni_purchase", "offsite_conversion.fb_pixel_purchase"];
const IC = ["initiate_checkout", "omni_initiated_checkout", "offsite_conversion.fb_pixel_initiate_checkout"];
const ATC = ["add_to_cart", "omni_add_to_cart", "offsite_conversion.fb_pixel_add_to_cart"];
const LEAD = ["lead", "onsite_conversion.lead_grouped", "offsite_conversion.fb_pixel_lead"];
const REG = ["complete_registration", "omni_complete_registration", "offsite_conversion.fb_pixel_complete_registration"];
const API = ["add_payment_info", "offsite_conversion.fb_pixel_add_payment_info"];

/** Budgets arrive in the account's minor unit (cents). */
export const fromMinor = (v: string | undefined) => (v && Number(v) > 0 ? Number(v) / 100 : null);

export function buildRow(node: MetaNode, ins: MetaInsight | undefined, account: { name: string; currency: string }): CampaignRow {
  const sales = pickAction(ins?.actions, PURCHASE);
  const revenue = pickAction(ins?.action_values, PURCHASE);
  const daily = fromMinor(node.daily_budget), lifetime = fromMinor(node.lifetime_budget);
  return {
    in_scope: true, id: node.id, external_id: node.id, name: node.name, status: node.status,
    account_name: account.name, currency: account.currency,
    budget: daily ?? lifetime, daily_budget: daily, lifetime_budget: lifetime,
    sales, revenue, spend: n(ins?.spend), ic: pickAction(ins?.actions, IC), impressions: n(ins?.impressions), clicks: n(ins?.clicks),
    reach: n(ins?.reach), frequency: n(ins?.frequency), inline_link_clicks: n(ins?.inline_link_clicks),
    outbound_clicks: pickAction(ins?.outbound_clicks, ["outbound_click"]), unique_clicks: n(ins?.unique_clicks),
    landing_page_views: pickAction(ins?.actions, ["landing_page_view", "omni_landing_page_view"]),
    add_to_cart: pickAction(ins?.actions, ATC), purchases_meta: sales, leads: pickAction(ins?.actions, LEAD),
    complete_registration: pickAction(ins?.actions, REG), add_payment_info: pickAction(ins?.actions, API),
    video_plays: pickAction(ins?.video_play_actions, ["video_view"]),
    video_p25: pickAction(ins?.video_p25_watched_actions, ["video_view"]), video_p50: pickAction(ins?.video_p50_watched_actions, ["video_view"]),
    video_p75: pickAction(ins?.video_p75_watched_actions, ["video_view"]), video_p95: pickAction(ins?.video_p95_watched_actions, ["video_view"]),
    video_p100: pickAction(ins?.video_p100_watched_actions, ["video_view"]), video_thruplay: pickAction(ins?.video_thruplay_watched_actions, ["video_view"]),
    video_avg_time_watched: pickAction(ins?.video_avg_time_watched_actions, ["video_view"]),
    sales_pending: 0, sales_refunded: 0, sales_rejected: 0, sales_incomplete: 0, sales_total: sales,
    revenue_pending: 0, revenue_refunded: 0, revenue_gross: revenue,
  };
}

const SUM_KEYS = ["sales", "spend", "revenue", "ic", "impressions", "clicks", "reach", "inline_link_clicks", "outbound_clicks", "unique_clicks", "landing_page_views", "add_to_cart", "purchases_meta", "leads", "complete_registration", "add_payment_info", "video_plays", "video_p25", "video_p50", "video_p75", "video_p95", "video_p100", "video_thruplay", "sales_pending", "sales_refunded", "sales_rejected", "sales_incomplete", "sales_total", "revenue_pending", "revenue_refunded", "revenue_gross"] as const;
export type CampaignTotals = Record<(typeof SUM_KEYS)[number] | "budget", number>;
export function sumRows(rows: CampaignRow[]): CampaignTotals {
  const t = Object.fromEntries([...SUM_KEYS, "budget"].map((k) => [k, 0])) as CampaignTotals;
  for (const r of rows) { for (const k of SUM_KEYS) t[k] += r[k]; t.budget += r.budget ?? 0; }
  return t;
}

/** Normalizes campaign names/ids so a Stripe utm_campaign matches the Meta campaign regardless of case or spacing. */
export const normCampaign = (s: string) => s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Attributes Stripe sales (major units) to rows (campaigns, ad sets or ads), same mechanism as TRACKLY:
 * first any Meta ID (12+ digits) found in the sale's UTMs ("Nome|120255…", utm_id, utm_content…) matching the
 * row's ID, then the utm_campaign as full name/ID, then the name before "|". Unmatched sales count as unattributed.
 */
export function attributeSales(rows: CampaignRow[], sales: Array<{ campaign: string | null; amount: number; utms?: string }>) {
  const byId = new Map<string, CampaignRow>();
  const byName = new Map<string, CampaignRow>();
  for (const r of rows) { byId.set(String(r.external_id), r); const n = normCampaign(r.name); if (!byName.has(n)) byName.set(n, r); }
  for (const r of rows) { r.sales = 0; r.revenue = 0; r.sales_total = 0; r.revenue_gross = 0; }
  let attributed = 0;
  for (const s of sales) {
    const ids = `${s.utms ?? ""} ${s.campaign ?? ""}`.match(/\d{12,}/g) ?? [];
    let row = ids.map((i) => byId.get(i)).find(Boolean);
    if (!row && s.campaign) row = byId.get(s.campaign.trim()) ?? byName.get(normCampaign(s.campaign)) ?? byName.get(normCampaign(s.campaign.split("|")[0]));
    if (!row) continue;
    attributed++; row.sales++; row.sales_total++; row.revenue += s.amount; row.revenue_gross += s.amount;
  }
  return { totalPaid: sales.length, attributed, unattributed: sales.length - attributed, totalRevenue: sales.reduce((a, s) => a + s.amount, 0) };
}

const MONEY_KEYS = ["spend", "revenue", "revenue_gross", "revenue_pending", "revenue_refunded", "budget", "daily_budget", "lifetime_budget"] as const;
/**
 * Converts each row's money fields from its account currency into `target` using `rates` (1 unit of the row
 * currency = rate × target). Rows whose currency has no rate stay untouched and are reported, so totals never
 * silently mix currencies.
 */
export function convertRows<T extends CampaignRow>(rows: T[], target: string, rates: Record<string, number>) {
  const tgt = target.toUpperCase();
  const missing = new Set<string>();
  for (const r of rows) {
    const cur = (r.currency ?? tgt).toUpperCase();
    if (cur === tgt) { r.currency = tgt; continue; }
    const rate = rates[cur];
    if (!rate) { missing.add(cur); continue; }
    // Budget edits go back to Meta in the account's own currency, so keep the native value.
    (r as CampaignRow & { native_budget?: number | null }).native_budget = r.budget;
    for (const k of MONEY_KEYS) { const v = r[k]; if (typeof v === "number") (r as Record<string, unknown>)[k] = v * rate; }
    (r as CampaignRow & { native_currency?: string }).native_currency = cur;
    r.currency = tgt;
  }
  return { missing: [...missing] };
}

/** Currency to show totals in: the Stripe sales currency when known, else the one with the most spend. */
export function pickDisplayCurrency(rows: CampaignRow[], salesCurrency: string | null) {
  if (salesCurrency) return salesCurrency.toUpperCase();
  const bySpend = new Map<string, number>();
  for (const r of rows) if (r.currency) bySpend.set(r.currency.toUpperCase(), (bySpend.get(r.currency.toUpperCase()) ?? 0) + r.spend);
  return [...bySpend.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "BRL";
}
