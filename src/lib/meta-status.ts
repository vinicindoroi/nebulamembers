// Meta Status (https://metastatus.com): pure parsing of the public status feed.
// Rule: "tudo ok" only when every service is fine; otherwise list each affected service with its problem.

export type MetaStatusIssue = {
  /** metastatus.com org id (e.g. "ads-manager"); keys the plain-language catalog. */
  orgId: string;
  product: string;
  service: string;
  /** Status label in Portuguese. */
  status: string;
  severity: "warning" | "critical";
  /** Problem text published by Meta (in English), when the feed has one. */
  problem: string | null;
  since: string | null;
  url: string;
};

export type MetaStatusResult = { ok: boolean; issues: MetaStatusIssue[]; checkedAt: string };

export type MetaStatusOrg = {
  id: string;
  name: string;
  rssPaths: string[];
  services: { name: string; status: string; time: string | null }[];
};

export type MetaStatusFeedItem = { service: string; description: string };

const FINE = new Set(["no known issues", "resolved"]);
const LABELS: Record<string, { label: string; severity: MetaStatusIssue["severity"] }> = {
  "recovering from disruptions": { label: "Em recuperação", severity: "warning" },
  "some disruptions": { label: "Instabilidade", severity: "warning" },
  "low disruptions": { label: "Instabilidade leve", severity: "warning" },
  "medium disruptions": { label: "Instabilidade moderada", severity: "warning" },
  "major disruptions": { label: "Instabilidade grave", severity: "critical" },
  "high disruptions": { label: "Instabilidade grave", severity: "critical" },
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Reads orgs.json defensively: anything malformed is skipped rather than trusted. */
export function parseMetaStatusOrgs(raw: unknown): MetaStatusOrg[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((o): MetaStatusOrg[] => {
    if (!o || typeof o !== "object") return [];
    const org = o as Record<string, unknown>;
    const id = str(org["id"]);
    const name = str(org["name"]);
    if (!/^[a-z0-9-]+$/.test(id) || !name) return [];
    const services = Array.isArray(org["services"]) ? org["services"] : [];
    const rss = Array.isArray(org["rss_file_paths"]) ? org["rss_file_paths"] : [];
    return [{
      id,
      name,
      rssPaths: rss.filter((p): p is string => typeof p === "string" && /^[a-z0-9-]+\.rss$/.test(p)),
      services: services.flatMap((s) => {
        if (!s || typeof s !== "object") return [];
        const svc = s as Record<string, unknown>;
        const n = str(svc["name"]);
        const st = str(svc["status"]);
        return n && st ? [{ name: n, status: st, time: str(svc["time"]) || null }] : [];
      }),
    }];
  });
}

const decode = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();

/** Items of an outage RSS feed, newest first: "[Status]: Service" + the problem text. */
export function parseMetaStatusFeed(xml: string): MetaStatusFeedItem[] {
  const items: MetaStatusFeedItem[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const body = m[1] ?? "";
    const title = decode(/<title>([\s\S]*?)<\/title>/.exec(body)?.[1] ?? "");
    const description = decode(/<description>([\s\S]*?)<\/description>/.exec(body)?.[1] ?? "");
    const service = title.replace(/^\[[^\]]*\]:\s*/, "");
    if (service && description) items.push({ service, description: description.slice(0, 600) });
  }
  return items;
}

export const isMetaServiceFine = (status: string) => FINE.has(status.trim().toLowerCase());

/** Orgs that have at least one service with a problem (the only feeds worth fetching). */
export const orgsWithIssues = (orgs: MetaStatusOrg[]) => orgs.filter((o) => o.services.some((s) => !isMetaServiceFine(s.status)));

export function buildMetaStatus(orgs: MetaStatusOrg[], feeds: Record<string, MetaStatusFeedItem[]>, checkedAt: string): MetaStatusResult {
  const issues = orgs.flatMap((org) =>
    org.services.filter((s) => !isMetaServiceFine(s.status)).map((s): MetaStatusIssue => {
      const known = LABELS[s.status.trim().toLowerCase()];
      const item = (feeds[org.id] ?? []).find((i) => i.service.toLowerCase() === s.name.toLowerCase());
      return {
        orgId: org.id,
        product: org.name,
        service: s.name,
        // An unknown status is never treated as fine: show Meta's own wording as a warning.
        status: known?.label ?? s.status,
        severity: known?.severity ?? "warning",
        problem: item?.description ?? null,
        since: s.time,
        url: `https://metastatus.com/${org.id}`,
      };
    }),
  );
  issues.sort((a, b) => Number(b.severity === "critical") - Number(a.severity === "critical") || (b.since ?? "").localeCompare(a.since ?? ""));
  return { ok: issues.length === 0, issues, checkedAt };
}
