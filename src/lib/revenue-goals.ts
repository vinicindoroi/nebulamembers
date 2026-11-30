/** Revenue milestones in major currency units; never sum or convert currencies. */
export const REVENUE_GOALS = [
  { from: 0, to: 100_000, label: "0 – 100k" },
  { from: 100_000, to: 500_000, label: "100k – 500k" },
  { from: 500_000, to: 1_000_000, label: "500k – 1M" },
  { from: 1_000_000, to: 5_000_000, label: "1M – 5M" },
  { from: 5_000_000, to: 10_000_000, label: "5M – 10M" },
] as const;

export function revenueGoalProgress(revenue: number) {
  const amount = Number.isFinite(revenue) ? Math.max(0, revenue) : 0;
  const active = REVENUE_GOALS.findIndex((goal) => amount < goal.to);
  const index = active < 0 ? REVENUE_GOALS.length - 1 : active;
  const goal = REVENUE_GOALS[index];
  if (!goal) throw new Error("Nenhuma meta configurada.");
  return {
    index,
    goal,
    remaining: Math.max(0, goal.to - amount),
    complete: amount >= goal.to,
    percent: Math.max(0, Math.min(100, ((amount - goal.from) / (goal.to - goal.from)) * 100)),
    segments: REVENUE_GOALS.map((g) => Math.max(0, Math.min(100, ((amount - g.from) / (g.to - g.from)) * 100))),
  };
}