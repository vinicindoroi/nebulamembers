/** Janelas de data do Funnel Tracker e a janela de comparação justa de cada uma. */

export type TrackerPeriod = "today" | "yesterday" | "7d" | "30d" | "custom";
export type TrackerRange = { from: string; to: string; compare: { from: string; to: string } | null };

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Datas AAAA-MM-DD do período personalizado: ambas preenchidas e início ≤ fim. */
export function customRangeError(from: string, to: string): string | null {
  if (!from || !to) return "Escolha a data inicial e a final.";
  if (from > to) return "A data inicial precisa ser antes da final.";
  return null;
}

/** Nulo quando o período personalizado ainda está incompleto ou invertido (não consulta nada). */
export function trackerRange(period: TrackerPeriod, customFrom: string, customTo: string, now: Date = new Date()): TrackerRange | null {
  if (period === "custom") {
    if (customRangeError(customFrom, customTo)) return null;
    const from = new Date(`${customFrom}T00:00:00`);
    const to = new Date(`${customTo}T23:59:59.999`);
    const span = to.getTime() - from.getTime() + 1;
    // compara com o mesmo número de dias logo antes
    return { from: from.toISOString(), to: to.toISOString(), compare: { from: new Date(from.getTime() - span).toISOString(), to: new Date(from.getTime() - 1).toISOString() } };
  }
  if (period === "today") {
    const from = startOfDay(now);
    // ontem até a MESMA hora: dia parcial contra dia parcial
    const cFrom = new Date(from);
    cFrom.setDate(cFrom.getDate() - 1);
    const cTo = new Date(now);
    cTo.setDate(cTo.getDate() - 1);
    return { from: from.toISOString(), to: now.toISOString(), compare: { from: cFrom.toISOString(), to: cTo.toISOString() } };
  }
  if (period === "yesterday") {
    const from = startOfDay(now);
    from.setDate(from.getDate() - 1);
    const to = new Date(from.getTime() + 86_399_999);
    const cFrom = new Date(from);
    cFrom.setDate(cFrom.getDate() - 1);
    const cTo = new Date(cFrom.getTime() + 86_399_999);
    return { from: from.toISOString(), to: to.toISOString(), compare: { from: cFrom.toISOString(), to: cTo.toISOString() } };
  }
  const days = period === "7d" ? 7 : 30;
  const from = startOfDay(now);
  from.setDate(from.getDate() - (days - 1));
  const cFrom = new Date(from);
  cFrom.setDate(cFrom.getDate() - days);
  const cTo = new Date(from.getTime() - 1);
  return { from: from.toISOString(), to: now.toISOString(), compare: { from: cFrom.toISOString(), to: cTo.toISOString() } };
}

/** Variação contra o período anterior; `lowerIsBetter` inverte a cor (ex.: recusas). */
export function deltaTone(current: number, previous: number | undefined, lowerIsBetter = false): { rel: number | null; diff: number; good: boolean } | null {
  if (previous === undefined) return null;
  const diff = current - previous;
  const rel = previous > 0 ? (diff / previous) * 100 : null;
  const good = diff === 0 ? true : lowerIsBetter ? diff < 0 : diff > 0;
  return { rel, diff, good };
}
