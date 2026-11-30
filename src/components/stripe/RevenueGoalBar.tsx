import { Target, Trophy } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Progress } from "@/components/ui/progress";
import { useStripeLifetimeRevenueQuery } from "@/hooks/use-stripe-sales-query";
import { revenueGoalProgress } from "@/lib/revenue-goals";
import { toMajor } from "@/lib/stripe-sales";

/** Compact, right-aligned milestone widget: one thin track, no full-width section. */
export function RevenueGoalBar() {
  const query = useStripeLifetimeRevenueQuery();
  const data = query.data;
  const summary = data?.connected && "summary" in data ? data.summary : null;
  const currency = summary?.currency ?? null;
  const progress = revenueGoalProgress(summary && currency ? toMajor(summary.revenue, currency) : 0);
  const ready = Boolean(summary && currency);
  const testing = Boolean(data?.connected && "livemode" in data && data.livemode === false);
  const status = query.isPending ? "Buscando faturamento…"
    : query.isError ? "Faturamento indisponível"
    : !data?.connected ? "Conecte sua Stripe"
    : !summary ? "Verifique sua conexão Stripe"
    : !currency ? "Nenhuma venda registrada" : null;

  const compact = (amount: number) => currency
    ? new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: currency.toUpperCase(),
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(amount)
    : "—";

  const percent = progress.percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

  return (
    <section
      aria-label="Meta de faturamento"
      className="ml-auto w-full max-w-[230px] min-w-0"
    >
      <div className="rounded-xl border border-border/70 bg-background/50 px-3 py-2.5 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {progress.complete && ready
              ? <Trophy className="h-3 w-3 shrink-0 text-primary" />
              : <Target className="h-3 w-3 shrink-0 text-primary" />}
            <span className="truncate">{ready ? progress.goal.label : "Meta"}</span>
          </span>
          <span className="shrink-0 text-[11px] font-medium tabular-nums text-foreground">
            {ready ? `${percent}%` : ""}
          </span>
        </div>

        <Progress
          aria-label={`Meta ${progress.goal.label}`}
          aria-valuenow={ready ? Math.round(progress.percent) : 0}
          value={ready ? progress.percent : 0}
          className="mt-2 h-1 bg-muted [&>div]:motion-reduce:transition-none"
        />

        <p className="mt-1.5 truncate text-[11px] text-muted-foreground tabular-nums" aria-live="polite">
          {ready ? (
            progress.complete
              ? <>Todas as metas alcançadas {testing && <span className="text-[9px] uppercase">· teste</span>}</>
              : <>Faltam {compact(progress.remaining)} {testing && <span className="text-[9px] uppercase">· teste</span>}</>
          ) : (
            <>{status}{!query.isPending && !query.isError && !data?.connected && <Link to="/settings" className="ml-1.5 text-primary hover:underline">Conectar</Link>}</>
          )}
        </p>
      </div>
    </section>
  );
}
