/** Ajudantes puros da aba Uptime: tempo relativo, intervalo, resumo e ordenação. */

export function agoLabel(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "";
  const s = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "agora há pouco";
  const m = Math.round(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "há 1 dia" : `há ${d} dias`;
}

export function intervalLabel(seconds: number | null | undefined): string {
  const s = seconds ?? 300;
  if (s < 3600) return `a cada ${Math.round(s / 60)} min`;
  if (s < 86400) return s === 3600 ? "a cada 1 hora" : `a cada ${Math.round(s / 3600)} horas`;
  return s === 86400 ? "a cada 24 horas" : `a cada ${Math.round(s / 3600)} horas`;
}

export function pctLabel(v: number | null | undefined, digits = 2): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
}

export type SiteState = "down" | "up" | "paused" | "waiting";

export function siteState(active: boolean, lastOk: boolean | null | undefined): SiteState {
  if (!active) return "paused";
  if (lastOk == null) return "waiting";
  return lastOk ? "up" : "down";
}

const ORDER: Record<SiteState, number> = { down: 0, waiting: 1, up: 2, paused: 3 };

/** Fora do ar primeiro, depois aguardando, no ar e pausados; dentro de cada grupo mantém a ordem. */
export function sortSites<T>(sites: T[], stateOf: (s: T) => SiteState): T[] {
  return sites.map((s, i) => ({ s, i, o: ORDER[stateOf(s)] })).sort((a, b) => a.o - b.o || a.i - b.i).map((x) => x.s);
}

/** Totais do topo; média de uptime só entre os sites com medição nas últimas 24h. */
export function uptimeSummary(rows: { state: SiteState; uptime24h: number | null | undefined }[]) {
  const measured = rows.map((r) => r.uptime24h).filter((v): v is number => v != null && Number.isFinite(v));
  return {
    total: rows.length,
    up: rows.filter((r) => r.state === "up").length,
    down: rows.filter((r) => r.state === "down").length,
    paused: rows.filter((r) => r.state === "paused").length,
    avg24h: measured.length ? measured.reduce((a, b) => a + b, 0) / measured.length : null,
  };
}
