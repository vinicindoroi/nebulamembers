/**
 * Splits a utm_campaign value into a readable label and its trailing Meta ID.
 * "[CBO] - X BIDCAP DO ROI|120250465039650355" → { label: "[CBO] - X BIDCAP DO ROI", id: "120250465039650355" }.
 * The raw value is never altered elsewhere; this only shapes how it is displayed.
 */
export function splitCampaign(raw: string): { label: string; id: string | null } {
  const value = raw.trim();
  const m = value.match(/^(.*?)[\s|_:#-]*(\d{10,})$/);
  if (m && m[1] && m[1].trim().length > 0) return { label: m[1].trim().replace(/[\s|_:#-]+$/, ""), id: m[2] ?? null };
  return { label: value || raw, id: null };
}
