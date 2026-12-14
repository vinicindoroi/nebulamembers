/** Janelas de data do Funnel Tracker e a janela de comparação justa de cada uma. */

export type TrackerPeriod = "today" | "yesterday" | "7d" | "14d" | "custom";
export type TrackerRange = { from: string; to: string; compare: { from: string; to: string } | null };

/** Eventos mais antigos que isso são apagados todo dia; nenhuma janela pode pedir dados anteriores. */
export const TRACKER_RETENTION_DAYS = 14;

/** Primeiro dia (AAAA-MM-DD local) que ainda tem dados guardados. */
export function retentionFloor(now: Date = new Date()): string {
  const d = startOfDay(now);
  d.setDate(d.getDate() - (TRACKER_RETENTION_DAYS - 1));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Sem comparação quando o período anterior já saiu do histórico guardado. */
function withCompare(from: Date, to: Date, cFrom: Date, cTo: Date, now: Date): TrackerRange {
  const kept = cFrom.getTime() >= new Date(`${retentionFloor(now)}T00:00:00`).getTime();
  return { from: from.toISOString(), to: to.toISOString(), compare: kept ? { from: cFrom.toISOString(), to: cTo.toISOString() } : null };
}

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Datas AAAA-MM-DD do período personalizado: ambas preenchidas e início ≤ fim. */
export function customRangeError(from: string, to: string, now: Date = new Date()): string | null {
  if (!from || !to) return "Escolha a data inicial e a final.";
  if (from > to) return "A data inicial precisa ser antes da final.";
  if (from < retentionFloor(now)) return `Guardamos só os últimos ${TRACKER_RETENTION_DAYS} dias de eventos.`;
  return null;
}

/** Nulo quando o período personalizado ainda está incompleto ou invertido (não consulta nada). */
export function trackerRange(period: TrackerPeriod, customFrom: string, customTo: string, now: Date = new Date()): TrackerRange | null {
  if (period === "custom") {
    if (customRangeError(customFrom, customTo, now)) return null;
    const from = new Date(`${customFrom}T00:00:00`);
    const to = new Date(`${customTo}T23:59:59.999`);
    const span = to.getTime() - from.getTime() + 1;
    // compara com o mesmo número de dias logo antes
    return withCompare(from, to, new Date(from.getTime() - span), new Date(from.getTime() - 1), now);
  }
  if (period === "today") {
    const from = startOfDay(now);
    // ontem até a MESMA hora: dia parcial contra dia parcial
    const cFrom = new Date(from);
    cFrom.setDate(cFrom.getDate() - 1);
    const cTo = new Date(now);
    cTo.setDate(cTo.getDate() - 1);
    return withCompare(from, now, cFrom, cTo, now);
  }
  if (period === "yesterday") {
    const from = startOfDay(now);
    from.setDate(from.getDate() - 1);
    const to = new Date(from.getTime() + 86_399_999);
    const cFrom = new Date(from);
    cFrom.setDate(cFrom.getDate() - 1);
    const cTo = new Date(cFrom.getTime() + 86_399_999);
    return withCompare(from, to, cFrom, cTo, now);
  }
  const days = period === "7d" ? 7 : TRACKER_RETENTION_DAYS;
  const from = startOfDay(now);
  from.setDate(from.getDate() - (days - 1));
  const cFrom = new Date(from);
  cFrom.setDate(cFrom.getDate() - days);
  const cTo = new Date(from.getTime() - 1);
  return withCompare(from, now, cFrom, cTo, now);
}

/** Variação contra o período anterior; `lowerIsBetter` inverte a cor (ex.: recusas). */
export function deltaTone(current: number, previous: number | undefined, lowerIsBetter = false): { rel: number | null; diff: number; good: boolean } | null {
  if (previous === undefined) return null;
  const diff = current - previous;
  const rel = previous > 0 ? (diff / previous) * 100 : null;
  const good = diff === 0 ? true : lowerIsBetter ? diff < 0 : diff > 0;
  return { rel, diff, good };
}
