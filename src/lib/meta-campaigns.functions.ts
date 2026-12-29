import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { CampaignLevel, CampaignRow, CampaignTotals } from "./meta/campaign-rows";
export type { CampaignLevel, CampaignRow } from "./meta/campaign-rows";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const nodeId = z.string().regex(/^\d{1,30}$/);
const ws = z.string().optional();

async function approved(supabase: Parameters<typeof import("./meta/storage.server")["approvedMetaUser"]>[0]) {
  const storage = await import("./meta/storage.server");
  const userId = (await supabase.auth.getUser()).data.user?.id ?? "";
  const [, { data: admin }, { data: vis }] = await Promise.all([
    storage.approvedMetaUser(supabase),
    supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    (supabase.from("app_settings" as never) as any).select("value").eq("key", "tab_visibility").maybeSingle(),
  ]);
  const { isTabPublic } = await import("./plan-access");
  if (!admin && !isTabPublic(vis?.value ?? null, "/campaigns")) throw new Error("A aba Campanhas ainda não está disponível.");
  return storage;
}

const metaOwner = async (userId: string) => (await import("./group-integrations.server")).integrationOwner(userId, "meta");

/** Finds the connected profile that can reach this Meta object through an ad account the member left enabled. */
async function readerForNode(userId: string, id: string) {
  const { loadProfiles } = await import("./meta/profiles.server");
  const { createMetaReader } = await import("./meta/api.server");
  const { profiles } = await loadProfiles(userId);
  let readOnly = false;
  for (const p of profiles) {
    if (!p.token) continue;
    const reader = createMetaReader(p.token, p.secret);
    const node = await reader.get(id, { fields: "account_id" }).catch(() => null) as { account_id?: string } | null;
    if (!node?.account_id || !p.accounts.some((a) => a.enabled && a.id === `act_${node.account_id}`)) continue;
    if (p.canManage) return reader;
    // Another connection may still be allowed to edit this item; only report read-only when none can.
    readOnly = true;
  }
  if (readOnly) throw new Error("Essa conexão é somente leitura. Gere um token com a permissão ads_management e conecte de novo para editar por aqui.");
  throw new Error("Esse item não pertence a uma conta de anúncios ativa sua.");
}

export const listCampaignRows = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    workspaceId: ws, level: z.enum(["account", "campaign", "adset", "ad"]), from: day, to: day,
    adAccountIds: z.array(z.string().regex(/^act_\d+$/)).max(500).optional(), status: z.string().max(20).optional(),
    tzOffset: z.number().int().min(-840).max(840).optional(), search: z.string().max(200).optional(), campaignIds: z.array(nodeId).max(500).optional(), adSetIds: z.array(nodeId).max(500).optional(),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const storage = await approved(context.supabase);
    const { validateRange } = await import("./stripe-sales");
    const offset = data.tzOffset ?? 180;
    const now = Math.floor(Date.now() / 1000);
    const rangeStart = Math.floor(Date.parse(`${data.from}T00:00:00Z`) / 1000) + offset * 60;
    const rangeEnd = Math.min(Math.floor(Date.parse(`${data.to}T23:59:59Z`) / 1000) + offset * 60, now);
    const invalidRange = validateRange(rangeStart, rangeEnd, now);
    if (invalidRange) throw new Error(invalidRange);
    // Start Stripe alongside Meta, not after every ad account has finished.
    const { ownerId } = await metaOwner(context.userId);
    const stripePromise = stripeSalesFor(context.userId, data.from, data.to, offset).catch((e) => { console.error("campaign stripe sales", e); return null; });
    const [{ sumRows }, { fetchMetaCampaignRows }] = await Promise.all([
      import("./meta/campaign-rows"), import("./meta/campaign-data.server"),
    ]);
    const { rows, warnings, fetchedAt, targets } = await fetchMetaCampaignRows(ownerId, {
      level: data.level, from: data.from, to: data.to, adAccountIds: data.adAccountIds,
      campaignIds: data.campaignIds, adSetIds: data.adSetIds,
    });
    const q = data.search?.toLowerCase();
    const filtered = rows.filter((row) => {
      const r = row as CampaignRow & { parent_campaign?: string | null; parent_adset?: string | null };
      if (q && !r.name.toLowerCase().includes(q)) return false;
      if (data.status && data.status !== "any" && r.status !== data.status) return false;
      if (data.campaignIds?.length && data.level !== "campaign" && data.level !== "account" && !data.campaignIds.includes(r.parent_campaign ?? "")) return false;
      if (data.adSetIds?.length && data.level === "ad" && !data.adSetIds.includes(r.parent_adset ?? "")) return false;
      return true;
    }).sort((a, b) => b.spend - a.spend);
    // Real sales: Stripe charges in the same local day range, matched by Meta IDs in the UTMs (campaign/ad set/ad levels).
    let coverage = { totalPaid: 0, attributed: 0, unattributed: 0, totalRevenue: 0 };
    let salesSource: "stripe" | "pixel" = "pixel";
    let salesCurrency: string | null = null;
    const stripe = await stripePromise;
    if (stripe) { salesSource = "stripe"; salesCurrency = stripe.currency?.toUpperCase() ?? null; }
    // Accounts may bill in different currencies (e.g. BRL and USD): convert every row to one currency before summing.
    const { convertRows, pickDisplayCurrency, attributeSales } = await import("./meta/campaign-rows");
    const displayCurrency = pickDisplayCurrency(filtered, salesCurrency);
    const foreign = [...new Set(filtered.map((r) => (r.currency ?? displayCurrency).toUpperCase()).filter((c) => c !== displayCurrency))];
    const { exchangeRate } = await import("./revenue-exchange.server");
    const rates: Record<string, number> = {};
    await Promise.all(foreign.map(async (c) => { const r = await exchangeRate(c, displayCurrency); if (r) rates[c] = r; }));
    const { missing } = convertRows(filtered, displayCurrency, rates);
    if (missing.length) warnings.push(`Sem cotação para ${missing.join(", ")} → ${displayCurrency}; essas contas ficaram sem conversão.`);
    const converted = foreign.filter((c) => rates[c]).map((c) => ({ from: c, to: displayCurrency, rate: rates[c] }));
    if (stripe) {
      coverage = data.level !== "account" ? attributeSales(filtered, stripe.sales) : { totalPaid: stripe.sales.length, attributed: 0, unattributed: 0, totalRevenue: stripe.sales.reduce((a, x) => a + x.amount, 0) };
    }
    const totals: CampaignTotals = sumRows(filtered);
    if (salesSource === "stripe") { totals.revenue = coverage.totalRevenue; totals.sales = coverage.totalPaid; }
    return { rows: filtered, totals, coverage, salesSource, salesCurrency, displayCurrency, converted, mixedCurrencies: missing.length > 0, lastSyncAt: fetchedAt, warnings, accounts: targets.map((t) => ({ id: t.account.id, name: t.account.name, external_id: t.account.id.replace("act_", "") })) };
  });

/** Stripe sales (major units, main currency) for local dates from..to; null when Stripe isn't connected. */
export async function stripeSalesFor(memberId: string, from: string, to: string, tzOffsetMin: number) {
  // A member without their own Stripe reads the one connected by a group peer.
  const { ownerId: userId } = await (await import("./group-integrations.server")).integrationOwner(memberId, "stripe");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: row, error } = await supabaseAdmin.from("student_stripe_connections").select("key_ciphertext, updated_at").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Não foi possível consultar sua conexão Stripe.");
  if (!row) return null;
  const { decryptStripeKey } = await import("./stripe-crypto.server");
  const { cachedStripeSales } = await import("./stripe-sales-cache.server");
  const { toMajor, summarizeSales } = await import("./stripe-sales");
  const start = Math.floor(Date.parse(`${from}T00:00:00Z`) / 1000) + tzOffsetMin * 60;
  const end = Math.min(Math.floor(Date.parse(`${to}T23:59:59Z`) / 1000) + tzOffsetMin * 60, Math.floor(Date.now() / 1000));
  const { sales } = await cachedStripeSales(userId, row.updated_at, await decryptStripeKey(row.key_ciphertext), start, end);
  const currency = summarizeSales(sales).currency;
  // Sales in other currencies are converted into the main one (excluded only when no public rate exists).
  const { exchangeRate } = await import("./revenue-exchange.server");
  const others = currency ? [...new Set(sales.map((s) => s.currency).filter((c) => c !== currency))] : [];
  const rates = new Map<string, number | null>(await Promise.all(others.map(async (c) => [c, await exchangeRate(c.toUpperCase(), currency!.toUpperCase())] as const)));
  rates.set(currency ?? "", 1);
  return { currency, sales: sales.flatMap((s) => { const r = rates.get(s.currency); return r ? [{ campaign: s.campaign, utms: s.utms, amount: toMajor(s.amount, s.currency) * r }] : []; }) };
}

export const listCampaignAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await approved(context.supabase);
    const { loadProfiles } = await import("./meta/profiles.server");
    const { profiles } = await loadProfiles((await metaOwner(context.userId)).ownerId);
    const seen = new Set<string>();
    return profiles.flatMap((p) => p.accounts).filter((a) => a.enabled && !seen.has(a.id) && seen.add(a.id)).map((a) => ({ id: a.id, name: a.name, external_id: a.id.replace("act_", "") }));
  });

export const triggerMetaResync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ workspaceId: ws }).parse(d ?? {}))
  .handler(async ({ context }) => {
    const storage = await approved(context.supabase);
    const db = await storage.metaStore();
    const { error } = await db.from("student_meta_reports").delete().eq("user_id", (await metaOwner(context.userId)).ownerId).like("cache_key", "rows:%");
    if (error) throw new Error("Não foi possível atualizar.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: cacheError } = await supabaseAdmin.from("student_stripe_sales_cache").delete().eq("user_id", (await (await import("./group-integrations.server")).integrationOwner(context.userId, "stripe")).ownerId);
    if (cacheError) throw new Error("Não foi possível atualizar as vendas Stripe.");
    return { ok: true };
  });

const clearRows = async (userId: string) => { const { metaStore } = await import("./meta/storage.server"); await (await metaStore()).from("student_meta_reports").delete().eq("user_id", userId).like("cache_key", "rows:%"); };

export const toggleNodeStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ workspaceId: ws, level: z.enum(["campaign", "adset", "ad"]), rowId: nodeId, active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await approved(context.supabase);
    // Group peers edit through the shared connection; settings stay with whoever connected it.
    const { ownerId } = await metaOwner(context.userId);
    const r = await readerForNode(ownerId, data.rowId);
    const status = data.active ? "ACTIVE" : "PAUSED";
    await r.post(data.rowId, { status });
    await clearRows(ownerId);
    return { ok: true, status };
  });

export const updateNode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ workspaceId: ws, level: z.enum(["campaign", "adset", "ad"]), rowId: nodeId, name: z.string().trim().min(1).max(400).optional(), dailyBudget: z.number().positive().max(10_000_000).optional() })
    .refine((v) => v.name !== undefined || v.dailyBudget !== undefined, { message: "Nada a atualizar" }).parse(d))
  .handler(async ({ data, context }) => {
    await approved(context.supabase);
    if (data.level === "ad" && data.dailyBudget !== undefined) throw new Error("Anúncios não têm orçamento");
    // Group peers edit through the shared connection; settings stay with whoever connected it.
    const { ownerId } = await metaOwner(context.userId);
    const r = await readerForNode(ownerId, data.rowId);
    const body: Record<string, string> = {};
    if (data.name !== undefined) body.name = data.name;
    if (data.dailyBudget !== undefined) body.daily_budget = String(Math.round(data.dailyBudget * 100));
    await r.post(data.rowId, body);
    await clearRows(ownerId);
    return { ok: true };
  });

export const archiveNode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ workspaceId: ws, level: z.enum(["campaign", "adset", "ad"]), rowId: nodeId }).parse(d))
  .handler(async ({ data, context }) => {
    await approved(context.supabase);
    // Group peers edit through the shared connection; settings stay with whoever connected it.
    const { ownerId } = await metaOwner(context.userId);
    const r = await readerForNode(ownerId, data.rowId);
    await r.post(data.rowId, { status: "ARCHIVED" });
    await clearRows(ownerId);
    return { ok: true };
  });

export const duplicateCampaign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ workspaceId: ws, rowId: nodeId }).parse(d))
  .handler(async ({ data, context }) => {
    await approved(context.supabase);
    // Group peers edit through the shared connection; settings stay with whoever connected it.
    const { ownerId } = await metaOwner(context.userId);
    const r = await readerForNode(ownerId, data.rowId);
    const res = await r.post(`${data.rowId}/copies`, { deep_copy: "true", status_option: "PAUSED" }) as { copied_campaign_id?: string };
    await clearRows(ownerId);
    return { ok: true, newId: res.copied_campaign_id ?? null };
  });

async function prefs() { const { metaStore } = await import("./meta/storage.server"); return metaStore(); }
const cols = z.array(z.string().max(60)).max(150);

export const getUserTablePreference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ viewKey: z.string().min(1).max(60) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await prefs();
    const { data: row } = await db.from("student_meta_table_prefs").select("columns").eq("user_id", context.userId).eq("kind", "view").eq("name", data.viewKey).maybeSingle();
    return { columns: cols.catch([]).parse(row?.columns ?? []) };
  });

export const saveUserTablePreference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ viewKey: z.string().min(1).max(60), columns: cols }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await prefs();
    const { error } = await db.from("student_meta_table_prefs").upsert({ user_id: context.userId, kind: "view", name: data.viewKey, columns: data.columns, updated_at: new Date().toISOString() });
    if (error) throw new Error("Não foi possível salvar as colunas.");
    return { ok: true };
  });

export const listColumnPresets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await prefs();
    const { data } = await db.from("student_meta_table_prefs").select("name,columns").eq("user_id", context.userId).eq("kind", "preset").order("name");
    return (data ?? []).map((p) => ({ name: p.name, columns: cols.catch([]).parse(p.columns) }));
  });

export const saveColumnPreset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ name: z.string().trim().min(1).max(60), columns: cols }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await prefs();
    const { error } = await db.from("student_meta_table_prefs").upsert({ user_id: context.userId, kind: "preset", name: data.name, columns: data.columns, updated_at: new Date().toISOString() });
    if (error) throw new Error("Não foi possível salvar o preset.");
    return { ok: true };
  });

export const deleteColumnPreset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ name: z.string().min(1).max(60) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await prefs();
    await db.from("student_meta_table_prefs").delete().eq("user_id", context.userId).eq("kind", "preset").eq("name", data.name);
    return { ok: true };
  });
