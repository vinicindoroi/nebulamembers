export type CampaignPeriod = "today" | "yesterday" | "7d" | "30d" | "custom";
export function localDateString(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function campaignPeriodRange(period: CampaignPeriod, from?: string, to?: string, now = new Date()) {
  if (period === "custom" && from && to) return { from, to };
  const end = new Date(now); end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  if (period === "yesterday") { start.setDate(start.getDate() - 1); return { from: localDateString(start), to: localDateString(start) }; }
  start.setDate(start.getDate() - (period === "7d" ? 6 : period === "30d" ? 29 : 0));
  return { from: localDateString(start), to: localDateString(end) };
}