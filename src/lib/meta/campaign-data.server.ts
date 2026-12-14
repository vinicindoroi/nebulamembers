import { z } from "zod";
import { buildRow, INSIGHT_FIELDS, type CampaignLevel, type CampaignRow, type MetaInsight } from "./campaign-rows";
import { loadProfiles } from "./profiles.server";
import { createMetaReader, MetaError } from "./api.server";
import { cachedMeta, saveMetaCache } from "./storage.server";

export type MetaCampaignRow = CampaignRow & {
  account_id: string;
  parent_campaign: string | null;
  parent_adset: string | null;
  bid_amount?: string | null;
};
type ProfileList = Awaited<ReturnType<typeof loadProfiles>>;
type Target = { account: ProfileList["profiles"][number]["accounts"][number]; token: string; secret: string | null; canManage: boolean };
type CachedRows = { rows: MetaCampaignRow[]; fetchedAt: string };

export type FetchMetaRowsInput = {
  level: CampaignLevel;
  /** Ignore cached rows older than this (e.g. today's Dashboard spend). */
  maxAgeMs?: number;
  from: string;
  to: string;
  adAccountIds?: string[];
  campaignIds?: string[];
  adSetIds?: string[];
  refresh?: boolean;
};

const sortedScope = (ids: string[] | undefined) => ids?.length ? [...ids].sort().join(".") : "all";
function rowsCacheKey(input: FetchMetaRowsInput, accountId: string) {
  const scoped = input.level !== "account" && input.level !== "campaign" && (input.campaignIds?.length || input.adSetIds?.length);
  return `rows:${input.level}:${accountId}:${input.from}:${input.to}${scoped ? `:c-${sortedScope(input.campaignIds)}:s-${sortedScope(input.adSetIds)}` : ""}`;
}

/**
 * When drilling down, the previous level's cache identifies the account that owns the selected item.
 * This avoids downloading every ad set/ad from every enabled account just to show one branch.
 */
async function targetsForSelection(userId: string, targets: Target[], input: FetchMetaRowsInput) {
  const useAdsets = input.level === "ad" && !!input.adSetIds?.length;
  const parentLevel: CampaignLevel | null = input.level === "adset" ? "campaign" : useAdsets ? "adset" : input.level === "ad" && input.campaignIds?.length ? "campaign" : null;
  const parentIds = useAdsets ? input.adSetIds : input.campaignIds;
  if (!parentLevel || !parentIds?.length) return targets;
  const wanted = new Set(parentIds);
  const owners = await Promise.all(targets.map(async (target) => {
    const base = { level: parentLevel, from: input.from, to: input.to } as FetchMetaRowsInput;
    const keys = [rowsCacheKey(base, target.account.id)];
    if (parentLevel === "adset" && input.campaignIds?.length) keys.push(rowsCacheKey({ ...base, campaignIds: input.campaignIds }, target.account.id));
    for (const key of keys) {
      const cached = await cachedMeta(userId, key).catch(() => null) as CachedRows | null;
      if (cached?.rows.some((row) => wanted.has(row.id))) return target.account.id;
    }
    return null;
  }));
  const owned = new Set(owners.filter((id): id is string => !!id));
  // Without a fresh parent cache, retain all accounts and let Meta's scoped filtering find the branch.
  return owned.size ? targets.filter((target) => owned.has(target.account.id)) : targets;
}

/** Shared live Meta inventory/insights for Campaigns and automatic rules. Tokens stay server-only. */
export async function fetchMetaCampaignRows(userId: string, input: FetchMetaRowsInput) {
  const { profiles } = await loadProfiles(userId);
  const seen = new Set<string>();
  // loadProfiles lists editing connections first, so a shared account is read and edited through one that may change it.
  const targets = profiles.flatMap((profile) => {
    if (!profile.token) return [] as Target[];
    return profile.accounts
      .filter((account) => account.enabled && (!input.adAccountIds?.length || input.adAccountIds.includes(account.id)) && !seen.has(account.id) && seen.add(account.id))
      .map((account) => ({ account, token: profile.token!, secret: profile.secret, canManage: profile.canManage }));
  });
  const selectedTargets = await targetsForSelection(userId, targets, input);
  const rows: MetaCampaignRow[] = [];
  // A connection that failed to load hides its accounts; say so, so totals (e.g. Dashboard ROAS) are never shown as complete.
  const warnings: string[] = profiles.filter((p) => p.error).map((p) => `${p.name}: ${p.error}`);
  /** True when Meta throttled any read: retrying right away only burns more of the account's quota. */
  let quotaLimited = false;
  let fetchedAt = new Date().toISOString();

  await Promise.all(selectedTargets.map(async ({ account, token, secret }) => {
    const key = rowsCacheKey(input, account.id);
    const baseKey = rowsCacheKey({ level: input.level, from: input.from, to: input.to }, account.id);
    const keys = key === baseKey ? [key] : [baseKey, key];
    for (const candidateKey of keys) {
      const cached = input.refresh ? null : await cachedMeta(userId, candidateKey) as CachedRows | null;
      if (cached && (!input.maxAgeMs || Date.now() - Date.parse(cached.fetchedAt) <= input.maxAgeMs)) {
        rows.push(...cached.rows);
        if (cached.fetchedAt < fetchedAt) fetchedAt = cached.fetchedAt;
        return;
      }
    }

    const reader = createMetaReader(token, secret);
    let nodesLimited = false;
    const time_range = JSON.stringify({ since: input.from, until: input.to });
    const scopeFilters: Array<{ field: string; operator: "IN"; value: string[] }> = [];
    if ((input.level === "adset" || input.level === "ad") && input.campaignIds?.length) scopeFilters.push({ field: "campaign.id", operator: "IN", value: input.campaignIds });
    if (input.level === "ad" && input.adSetIds?.length) scopeFilters.push({ field: "adset.id", operator: "IN", value: input.adSetIds });
    try {
      const insightsPromise = reader.list(`${account.id}/insights`, z.record(z.string(), z.unknown()), {
        level: input.level,
        fields: INSIGHT_FIELDS,
        time_range,
        use_unified_attribution_setting: "true",
        ...(scopeFilters.length ? { filtering: JSON.stringify(scopeFilters) } : {}),
      });
      let nodesPromise: Promise<Array<{ id: string; name: string; status: string | null; daily_budget?: string; lifetime_budget?: string; campaign_id?: string; adset_id?: string; bid_amount?: string }>>;
      if (input.level === "account") {
        nodesPromise = Promise.resolve([{ id: account.id.replace("act_", ""), name: account.name, status: account.account_status === 1 ? "ACTIVE" : "DISABLED" }]);
      } else {
        const edge = input.level === "campaign" ? "campaigns" : input.level === "adset" ? "adsets" : "ads";
        const fields = `id,name,effective_status${input.level !== "ad" ? ",daily_budget,lifetime_budget" : ""}${input.level !== "campaign" ? ",campaign_id" : ""}${input.level === "ad" ? ",adset_id" : ""}${input.level === "adset" ? ",bid_amount" : ""}`;
        nodesPromise = reader.list(`${account.id}/${edge}`, z.object({
          id: z.string(), name: z.string(), effective_status: z.string().optional(), daily_budget: z.string().optional(), lifetime_budget: z.string().optional(),
          campaign_id: z.string().optional(), adset_id: z.string().optional(), bid_amount: z.union([z.string(), z.number()]).optional(),
        }), {
          fields,
          filtering: JSON.stringify([{ field: "effective_status", operator: "NOT_IN", value: ["DELETED"] }, ...scopeFilters]),
        }).then((objects) => {
          if (objects.retryAt) { nodesLimited = quotaLimited = true; warnings.push(`${account.name}: ${objects.warning ?? "lista incompleta"}`); }
          // Meta sends bid_amount as a number on ad sets with a bid cap; normalise instead of failing the whole account.
          return objects.rows.map(({ bid_amount, ...object }) => ({ ...object, ...(bid_amount !== undefined ? { bid_amount: String(bid_amount) } : {}), status: object.effective_status ?? null }));
        });
      }
      const [insights, nodes] = await Promise.all([insightsPromise, nodesPromise]);
      if (insights.retryAt) quotaLimited = true;
      if (insights.warning) warnings.push(`${account.name}: ${insights.warning}`);
      // A throttled list is partial: caching it would hide the missing items for 15 minutes.
      const partial = !!insights.retryAt || nodesLimited;
      const idKey = input.level === "account" ? "account_id" : `${input.level}_id`;
      const byId = new Map(insights.rows.map((insight) => [String(insight[idKey] ?? ""), insight as unknown as MetaInsight]));
      const plain = nodes.map((node) => ({
        ...buildRow(node, byId.get(node.id), account),
        account_id: account.id,
        parent_campaign: node.campaign_id ?? null,
        parent_adset: node.adset_id ?? null,
        ...(node.bid_amount !== undefined ? { bid_amount: node.bid_amount } : {}),
      }));
      if (!partial) await saveMetaCache(userId, key, { rows: plain, fetchedAt } as never);
      rows.push(...plain);
    } catch (error) {
      if (error instanceof MetaError && error.quota) quotaLimited = true;
      warnings.push(`${account.name}: ${error instanceof Error ? error.message : "falha"}`);
    }
  }));

  return { rows, warnings, fetchedAt, targets: selectedTargets, quotaLimited };
}
