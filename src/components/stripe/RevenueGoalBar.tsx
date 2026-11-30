import { Target, Trophy } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useStripeLifetimeRevenueQuery } from "@/hooks/use-stripe-sales-query";
import { revenueGoalProgress } from "@/lib/revenue-goals";
import { toMajor } from "@/lib/stripe-sales";

/**
 * Single-row milestone pill for the top bar: icon, current goal, one thin
 * track and the percentage. Details (amount still missing) live in the tooltip.
 */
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

  const hint = !ready
    ? (status ?? "")
    : progress.complete
      ? `Todas as metas alcançadas${testing ? " · teste" : ""}`
      : `Faltam ${compact(progress.remaining)} para ${progress.goal.label}${testing ? " · teste" : ""}`;

  // Nothing yet: keep the bar clean instead of flashing a placeholder.
  if (query.isPending) return null;

  const pill = (
    <div className="flex min-w-0 items-center gap-2 rounded-full py-1.5 sm:border sm:border-border/70 sm:bg-background/50 sm:px-2.5 sm:backdrop-blur">
      {progress.complete && ready
        ? <Trophy className="h-3 w-3 shrink-0 text-primary" />
        : <Target className="h-3 w-3 shrink-0 text-primary" />}
      <span className="hidden max-w-[110px] truncate text-[10px] uppercase tracking-[0.14em] text-muted-foreground lg:inline">
        {ready ? progress.goal.label : "Meta"}
      </span>
      <span
        role="progressbar"
        aria-label={`Meta ${progress.goal.label}`}
        aria-valuenow={ready ? Math.round(progress.percent) : 0}
        aria-valuemin={0}
        aria-valuemax={100}
        className="hidden h-1 w-16 shrink-0 overflow-hidden rounded-full bg-muted md:block"
      >
        <span
          className="block h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${ready ? Math.min(100, progress.percent) : 0}%` }}
        />
      </span>
      {ready ? (
        <span className="shrink-0 text-[11px] font-medium tabular-nums text-foreground">{percent}%</span>
      ) : !query.isError && !data?.connected ? (
        <Link to="/settings" className="shrink-0 text-[11px] font-medium text-primary hover:underline">
          Conectar
        </Link>
      ) : (
        <span className="shrink-0 text-[11px] font-medium text-muted-foreground">—</span>
      )}
    </div>
  );

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <section aria-label="Meta de faturamento" className="ml-auto flex min-w-0 shrink-0 items-center">
          {pill}
        </section>
      </TooltipTrigger>
      <TooltipContent side="bottom">{hint}</TooltipContent>
    </Tooltip>
  );
}
