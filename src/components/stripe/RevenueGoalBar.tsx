import { Check, Target, Trophy } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Progress } from "@/components/ui/progress";
import { useStripeSalesQuery } from "@/hooks/use-stripe-sales-query";
import { revenueGoalProgress, REVENUE_GOALS } from "@/lib/revenue-goals";
import { toMajor, windowLabel, type SalesWindow } from "@/lib/stripe-sales";
import { money } from "./format";

export function RevenueGoalBar({ period }: { period: SalesWindow }) {
  const query = useStripeSalesQuery(period);
  const data = query.data;
  const summary = data?.connected && "summary" in data ? data.summary : null;
  const currency = summary?.currency ?? null;
  const progress = revenueGoalProgress(summary && currency ? toMajor(summary.revenue, currency) : 0);
  const ready = Boolean(summary && currency);
  const status = query.isPending ? "Buscando faturamento…"
    : query.isError ? "Faturamento indisponível"
    : !data?.connected ? "Conecte sua Stripe"
    : !summary ? "Verifique sua conexão Stripe"
    : !currency ? "Nenhuma venda no período" : null;
  const targetMoney = (amount: number) => currency
    ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: currency.toUpperCase(), maximumFractionDigits: 0 }).format(amount)
    : "—";

  return (
    <section aria-label="Metas de faturamento" className="relative min-w-0 border-b border-border pb-5 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 mb-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="dash-icon-tile flex h-10 w-10 shrink-0 items-center justify-center rounded-lg">
            {progress.complete && ready ? <Trophy className="h-5 w-5" /> : <Target className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">Metas de faturamento</h2>
            <p className="text-[11px] text-muted-foreground">{windowLabel(period)}{data?.connected && "livemode" in data && data.livemode === false ? " · Modo teste" : ""}</p>
          </div>
        </div>
        <div className="min-w-0 sm:text-right" aria-live="polite">
          {ready && summary ? <>
            <p className="text-xl font-semibold tabular-nums break-words">{money(summary.revenue, currency)} <span className="text-xs font-normal text-muted-foreground">/ {targetMoney(progress.goal.to)}</span></p>
            <p className="text-[11px] text-muted-foreground">{data && "truncated" in data && data.truncated ? "Dados parciais · " : ""}{progress.complete ? "Todas as metas alcançadas" : `Faltam ${targetMoney(progress.remaining)} para a próxima meta`}</p>
          </> : <p className="text-xs text-muted-foreground">{status}{!query.isPending && !query.isError && !data?.connected && <Link to="/settings" className="ml-2 text-primary hover:underline">Conectar</Link>}</p>}
        </div>
      </div>
      <div className="grid grid-cols-5 gap-1.5 sm:gap-3">
        {REVENUE_GOALS.map((goal, i) => {
          const achieved = ready && (progress.segments[i] ?? 0) === 100;
          const active = ready && i === progress.index;
          return <div key={goal.to} className="min-w-0">
            <div className={`mb-2 flex h-5 items-center gap-1 text-[9px] sm:text-xs tabular-nums ${active || achieved ? "text-primary" : "text-muted-foreground"}`}>
              {achieved && <Check className="hidden sm:block h-3 w-3 shrink-0" />}
              <span className="whitespace-nowrap">{goal.label}</span>
            </div>
            <Progress aria-label={`Meta ${goal.label}`} aria-valuenow={ready ? progress.segments[i] ?? 0 : 0} value={ready ? progress.segments[i] ?? 0 : 0} className="h-1.5 bg-muted [&>div]:motion-reduce:transition-none" />
            <div className="mt-2 h-3 text-[9px] sm:text-[10px] text-primary">{active ? `${progress.percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : achieved ? "✓" : ""}</div>
          </div>;
        })}
      </div>
    </section>
  );
}