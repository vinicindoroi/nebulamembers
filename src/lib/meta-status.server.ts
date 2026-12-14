import { buildMetaStatus, orgsWithIssues, parseMetaStatusFeed, parseMetaStatusOrgs, type MetaStatusFeedItem, type MetaStatusResult } from "./meta-status";

const BASE = "https://metastatus.com";
const TTL_MS = 5 * 60_000;
// Public, identical for every member: safe to share inside one worker instance.
let cached: { at: number; value: MetaStatusResult } | null = null;

async function get(path: string) {
  const res = await fetch(`${BASE}/${path}`, { headers: { accept: "application/json, text/xml" }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Meta Status ${res.status}`);
  return res;
}

export async function fetchMetaStatus(): Promise<MetaStatusResult> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const orgs = parseMetaStatusOrgs(await (await get("data/orgs.json")).json());
  if (orgs.length === 0) throw new Error("Meta Status sem dados");
  const feeds: Record<string, MetaStatusFeedItem[]> = {};
  await Promise.all(orgsWithIssues(orgs).map(async (org) => {
    const path = org.rssPaths[0];
    if (!path) return;
    // A missing description never hides the issue itself.
    try { feeds[org.id] = parseMetaStatusFeed(await (await get(path)).text()); } catch { /* keep the issue without text */ }
  }));
  const value = buildMetaStatus(orgs, feeds, new Date().toISOString());
  cached = { at: Date.now(), value };
  return value;
}
