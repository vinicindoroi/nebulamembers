import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, LockKeyhole, Target, Trophy } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/use-auth";
import { useStripeLifetimeRevenueQuery } from "@/hooks/use-stripe-sales-query";
import { REVENUE_GOALS, revenueGoalProgress, revenueInReais } from "@/lib/revenue-goals";
import { getRevenueExchangeRate } from "@/lib/revenue-exchange.functions";
import { toMajor } from "@/lib/stripe-sales";
import { cn } from "@/lib/utils";

const reais = (value: number) => new Intl.NumberFormat("pt-BR", {
  style: "currency", currency: "BRL", maximumFractionDigits: 2,
}).format(value);

/** A compact top-bar trigger; all milestone details stay in its floating panel. */
export function RevenueGoalBar() {
  const { user } = useAuth();
  const query = useStripeLifetimeRevenueQuery();
  const data = query.data;
  const reportedAmount = data && "reportedRevenueBRL" in data ? data.reportedRevenueBRL : null;
  const isReported = reportedAmount !== null;
  const summary = data?.connected && "summary" in data ? data.summary : null;
  const currency = summary?.currency ?? null;
  const fetchRate = useServerFn(getRevenueExchangeRate);
  const fx = useQuery({
    queryKey: ["revenue-goal-fx", user?.id, currency],
    queryFn: () => fetchRate({ data: { currency: currency ?? "BRL" } }),
    enabled: Boolean(user && currency && currency.toLowerCase() !== "brl"),
    staleTime: 6 * 60 * 60_000,
    gcTime: 12 * 60 * 60_000,
    retry: false,
  });
  const amount = reportedAmount ?? (summary && currency
    ? revenueInReais(toMajor(summary.revenue, currency), currency, fx.data?.rate ?? null)
    : null);
  const ready = amount !== null;
  const progress = revenueGoalProgress(amount ?? 0);
  const testing = Boolean(data?.connected && "livemode" in data && data.livemode === false);
  const status = query.isError ? "Faturamento indisponível"
    : !data?.connected ? "Conecte sua Stripe"
    : !summary ? "Verifique sua conexão Stripe"
    : !currency ? "Nenhuma venda registrada"
    : !ready ? (fx.isFetching ? "Convertendo para reais…" : "Cotação indisponível no momento")
    : null;
  const percent = progress.percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimer = () => { if (timer.current) clearTimeout(timer.current); };
  const hover = (next: boolean) => {
    clearTimer();
    timer.current = setTimeout(() => setOpen(next), next ? 120 : 200);
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  if (query.isPending) return null;

  return (
    <section aria-label="Meta de faturamento" className="ml-auto flex min-w-0 shrink-0 items-center">
      <Popover open={open} onOpenChange={(next) => { clearTimer(); setOpen(next); }}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            aria-label="Ver etapas da meta de faturamento"
            onPointerEnter={(event) => { if (event.pointerType === "mouse") hover(true); }}
            onPointerLeave={(event) => { if (event.pointerType === "mouse") hover(false); }}
            className="h-auto min-w-0 gap-2 rounded-full px-0 py-1.5 sm:border sm:border-border/70 sm:bg-background/50 sm:px-2.5 sm:backdrop-blur [&_svg]:size-3"
          >
            {progress.complete && ready ? <Trophy className="text-primary" /> : <Target className="text-primary" />}
            <span data-sensitive className="hidden max-w-[110px] truncate text-[10px] uppercase tracking-[0.14em] text-muted-foreground lg:inline">
              {ready ? progress.goal.label : "Meta"}
            </span>
            <span role="progressbar" aria-label={`Meta em reais ${progress.goal.label}`} aria-valuenow={ready ? Math.round(progress.percent) : 0} aria-valuemin={0} aria-valuemax={100} className="hidden h-1 w-16 shrink-0 overflow-hidden rounded-full bg-muted md:block">
              <span className="block h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${ready ? progress.percent : 0}%` }} />
            </span>
            <span className="shrink-0 text-[11px] font-medium tabular-nums text-foreground">{ready ? `${percent}%` : "—"}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="bottom" align="end" sideOffset={10}
          aria-label="Etapas de faturamento em reais"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onPointerEnter={() => clearTimer()}
          onPointerLeave={(event) => { if (event.pointerType === "mouse") hover(false); }}
          className="w-[340px] rounded-lg border-border/80 bg-popover/95 p-0 shadow-lg backdrop-blur-xl motion-reduce:animate-none"
        >
          <div className="border-b border-border/60 p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Sua jornada de faturamento</span>
              <Trophy className="size-4 text-primary" />
            </div>
            <div className="text-2xl font-semibold tabular-nums text-foreground">{ready ? reais(amount) : "—"}</div>
            <p className="mt-1 text-[11px] text-muted-foreground">{isReported ? "Histórico de faturamento informado por você" : "Acumulado desde o início"}{testing ? " · modo teste" : ""}</p>
            {ready ? <p data-sensitive className="mt-3 flex items-center gap-1.5 text-xs text-primary"><ChevronRight className="size-3.5" />{progress.complete ? "Todas as metas alcançadas" : `Faltam ${reais(progress.remaining)} para a próxima meta`}</p>
              : <p className="mt-3 text-xs text-muted-foreground">{status}</p>}
            {!data?.connected && !query.isError && <Button asChild variant="link" size="sm" className="mt-2 h-auto p-0"><Link to="/settings">Conectar Stripe</Link></Button>}
          </div>
          <ol className="space-y-1 p-3">
            {REVENUE_GOALS.map((goal, index) => {
              const done = ready && (amount ?? 0) >= goal.to;
              const active = ready && !progress.complete && progress.index === index;
              const segment = ready ? progress.segments[index] ?? 0 : 0;
              return (
                <li key={goal.to} className={cn("flex items-center gap-3 rounded-md px-2 py-2.5", active && "bg-primary/10")}>
                  <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full border text-[11px] tabular-nums", done ? "border-primary/30 bg-primary/15 text-primary" : active ? "border-primary/50 text-primary" : "border-border text-muted-foreground")}>
                    {done ? <Check className="size-3.5" /> : active ? <Target className="size-3.5" /> : <LockKeyhole className="size-3" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span data-sensitive className={cn("text-xs font-medium", active || done ? "text-foreground" : "text-muted-foreground")}>R$ {goal.label}</span>
                      <span className={cn("text-[10px] tabular-nums", active || done ? "text-primary" : "text-muted-foreground")}>{done ? "Concluída" : active ? `${percent}%` : `Etapa ${index + 1}`}</span>
                    </div>
                    <div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${segment}%` }} /></div>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="border-t border-border/60 px-5 py-3 text-[10px] leading-relaxed text-muted-foreground">
            {isReported ? "Metas em reais · histórico informado, não verificado pela Stripe" : currency && currency.toLowerCase() !== "brl" && fx.data ? <>
              1 {currency.toUpperCase()} = {reais(fx.data.rate)} · {fx.data.date.split("-").reverse().join("/")}<br />
              {fx.data.source} · estimativa pela última cotação disponível
            </> : "Metas em reais · faturamento líquido da Stripe"}
          </div>
        </PopoverContent>
      </Popover>
    </section>
  );
}
