// Presentational "sales command" panel for a connected Stripe. All data arrives through props,
// so it stays free of fetching logic and can be rendered with mock summaries.
// Campaign rankings live in the sales history section below; this panel owns the headline,
// the KPIs and the globe with its country list.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Crosshair, Globe2, Minus, Radio, Receipt, RefreshCw, ShoppingBag, TrendingUp, Wallet } from "lucide-react";
import { pctChange, SALES_WINDOWS, windowLabel, type PeriodTotals, type SalesSummary, type SalesWindow } from "@/lib/stripe-sales";
import { PeriodPill } from "@/components/dashboard/DashUI";
import { countryName, money, moneyMajor } from "./format";
import { Flag } from "./Flag";

export type CommandMeta = {
  spend: number | null;
  roas: number | null;
  fetching: boolean;
  updatedLabel: string;
  warning: string | null;
  onRefresh: () => void;
};

export type CommandFunnels = {
  hasFunnels: boolean;
  liveTotal: number;
  topSales: { name: string; sales: number } | null;
  topVisitors: { name: string; visitors: number } | null;
};

export type SalesCommandProps = {
  summary: SalesSummary;
  /** Totals of the comparable previous window (same currency), or null when unavailable. */
  previous: PeriodTotals | null;
  sparkline: { r: number; o: number }[];
  period: SalesWindow;
  onPeriodChange: (p: SalesWindow) => void;
  accountLabel: string;
  modeLabel: string;
  truncated: boolean;
  /** Renders the globe; `target` is the country the user is exploring in the list. */
  renderGlobe: (target: string | null) => ReactNode;
  showVisitsLegend: boolean;
  meta: CommandMeta | null;
  funnels: CommandFunnels;
  /** Optional dashboard greeting shown at the top of the copy column (hero merged into this block). */
  intro?: ReactNode;
};

export const SALES_PERIOD_OPTIONS = SALES_WINDOWS.map((w) => ({ value: w, label: w === "today" ? "Hoje" : `${w}d` }));

/** Eases a number from its previous value to the new one; static under reduced motion. */
function useCountUp(value: number, ms = 1100) {
  const [n, setN] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      last.current = value;
      setN(value);
      return;
    }
    const from = last.current;
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const v = from + (value - from) * (1 - Math.pow(1 - k, 4));
      last.current = v;
      setN(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return n;
}

function Sparkline({ data }: { data: number[] }) {
  if (data.length < 2) return null;
  const max = Math.max(...data, 1);
  const w = 84, h = 28, pad = 2;
  const pts = data.map((v, i) => [pad + (i / (data.length - 1)) * (w - pad * 2), pad + (1 - v / max) * (h - pad * 2)] as const);
  const line = pts.map(([x, y]) => `${x},${y}`).join(" ");
  const area = `M${pad},${h} L${line.replaceAll(" ", " L")} L${w - pad},${h} Z`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="cmd-spark shrink-0 hidden sm:block" aria-hidden>
      <path d={area} className="cmd-spark-area" />
      <polyline points={line} fill="none" className="cmd-spark-line" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
    </svg>
  );
}

const comparisonLabel = (p: SalesWindow) => (p === "today" ? "ontem até agora" : `${p} dias anteriores`);

/** "↑ 12%" chip. Rises read in the brand colour, drops in the destructive tone, tiny moves as stable. */
function Delta({ pct, title, size = "sm" }: { pct: number | null; title: string; size?: "sm" | "md" }) {
  if (pct == null) return null;
  const flat = Math.abs(pct) < 0.5;
  const up = pct > 0;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const text = flat ? "estável" : `${Math.abs(pct) >= 100 ? Math.round(Math.abs(pct)) : Math.abs(pct).toFixed(1).replace(".", ",")}%`;
  return (
    <span title={title} className={`cmd-delta ${flat ? "is-flat" : up ? "is-up" : "is-down"} ${size === "md" ? "is-md" : ""}`}>
      <Icon className={size === "md" ? "h-3.5 w-3.5" : "h-3 w-3"} aria-hidden />
      <span className="sr-only">{flat ? "Estável" : up ? "Alta de" : "Queda de"}</span>
      {text}
    </span>
  );
}

function Kpi({ icon: Icon, label, value, tone, spark, delay, hint, delta }: { icon: typeof ShoppingBag; label: string; value: ReactNode; tone?: "good" | "bad"; spark?: number[]; delay: number; hint?: string; delta?: ReactNode }) {
  return (
    <div className="cmd-kpi" style={{ animationDelay: `${delay}ms` }} title={hint}>
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-muted-foreground">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="flex-1 text-xs whitespace-nowrap">{label}</span>
        {delta}
      </div>
      <div className="mt-2 flex items-end justify-between gap-2 min-w-0">
        <span className={`text-[clamp(1rem,4.4vw,1.25rem)] font-semibold tabular-nums tracking-tight truncate ${tone === "good" ? "text-primary" : tone === "bad" ? "text-destructive" : ""}`}>{value}</span>
        {spark && <Sparkline data={spark} />}
      </div>
    </div>
  );
}

const pct = (n: number) => `${n >= 10 ? Math.round(n) : n.toFixed(1).replace(".", ",")}%`;

/** Glass list floating over the planet (in flow on mobile). Hover/focus flies the globe; click pins it. */
function CountryDock({ rows, total, cur, target, pinned, onHover, onPin }: { rows: SalesSummary["countries"]; total: number; cur: string | null; target: string | null; pinned: string | null; onHover: (k: string | null) => void; onPin: (k: string | null) => void }) {
  return (
    <div className="cmd-dock" onMouseLeave={() => onHover(null)}>
      <div className="flex items-center gap-2 px-1 pb-2">
        <Globe2 className="h-3.5 w-3.5 text-primary" />
        <span className="flex-1 text-xs font-medium">Países</span>
        {pinned ? (
          <button type="button" onClick={() => onPin(null)} className="text-xs text-muted-foreground hover:text-foreground">Soltar globo ✕</button>
        ) : (
          <span className="text-xs text-muted-foreground">
            <span className="only-hover">Passe o mouse para ver no globo</span>
            <span className="only-touch">Toque para ver no globo</span>
          </span>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">Sem vendas no período.</p>
      ) : (
        <ol className="space-y-1">
          {rows.slice(0, 5).map((r, i) => {
            const share = total ? (r.revenue / total) * 100 : 0;
            return (
              <li key={r.key}>
                <button
                  type="button"
                  onMouseEnter={() => onHover(r.key)}
                  onFocus={() => onHover(r.key)}
                  onBlur={() => onHover(null)}
                  onClick={() => onPin(pinned === r.key ? null : r.key)}
                  aria-pressed={pinned === r.key}
                  className={`cmd-row w-full text-left rounded-xl px-2.5 py-2 ${target === r.key ? "cmd-row-on" : ""}`}
                >
                  <div className="flex items-center gap-2.5 text-xs">
                    <span className="w-4 text-[10px] tabular-nums text-muted-foreground/60 font-medium">{i + 1}</span>
                    <Flag code={r.key} size="md" />
                    <div className="flex-1 min-w-0">
                      <span className="block truncate text-xs font-medium">{countryName(r.key)}</span>
                      <span className="text-[10px] tabular-nums text-muted-foreground">{pct(share)}</span>
                    </div>
                    <span className="text-xs tabular-nums font-medium">{money(r.revenue, cur)}</span>
                    <Crosshair className={`h-3 w-3 shrink-0 transition-all duration-200 ${pinned === r.key ? "text-primary opacity-100 scale-110" : "opacity-0 scale-90"}`} aria-hidden />
                  </div>
                  <div className="mt-1.5 h-1 rounded-full bg-muted/30 overflow-hidden ml-[52px] mr-[20px]">
                    <div className="cmd-rank-fill h-full rounded-full" style={{ width: `${Math.max(2, share)}%`, animationDelay: `${200 + i * 90}ms` }} />
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export function SalesCommandView(p: SalesCommandProps) {
  const s = p.summary;
  const cur = s.currency;
  const revenue = useCountUp(s.revenue);
  const orders = useCountUp(s.orders);
  const spark = p.sparkline;
  const meta = p.meta;
  const roasTone = meta?.roas == null ? undefined : meta.roas >= 1 ? "good" : "bad";
  const pending = meta?.fetching ? "…" : "—";
  const [hoverCountry, setHoverCountry] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const known = (k: string | null) => (k && s.countries.some((c) => c.key === k) ? k : null);
  const target = known(hoverCountry) ?? known(pinned);
  const f = p.funnels;
  const periodText = p.period === "today" ? "hoje" : `nos últimos ${p.period} dias`;
  const prev = p.previous && p.previous.currency === cur ? p.previous : null;
  const vs = comparisonLabel(p.period);
  const was = (v: string) => `${vs}: ${v}`;

  return (
    <section className="cmd nb-panel relative overflow-hidden flex flex-col">
      <div className="cmd-globe relative h-[300px] sm:h-[360px] lg:absolute lg:inset-0 lg:h-auto">{p.renderGlobe(target)}</div>
      <div className="cmd-scrim" aria-hidden />

      <div className="absolute top-4 right-4 z-30 flex flex-col items-end gap-1.5 text-xs text-muted-foreground pointer-events-none">
        <span className="inline-flex items-center gap-1.5"><span className="cmd-dot cmd-dot-sale" /> Vendas</span>
        {p.showVisitsLegend && <span className="inline-flex items-center gap-1.5"><span className="cmd-dot cmd-dot-visit" /> Acessos ao vivo</span>}
      </div>

      <div className={`relative z-20 flex flex-col gap-6 p-5 sm:p-8 lg:w-[min(600px,48%)] ${p.intro ? "lg:min-h-[640px]" : "lg:min-h-[560px]"} lg:justify-center pointer-events-none [&>*]:pointer-events-auto`}>
        {p.intro && (
          <>
            {p.intro}
            <div className="cmd-intro-rule" aria-hidden />
          </>
        )}
        <header className="flex flex-wrap items-center gap-3">
          <span className="cmd-live inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs uppercase tracking-[0.16em] text-muted-foreground">
            <span className="cmd-live-dot" aria-hidden /> {p.modeLabel}
          </span>
          <span data-sensitive className="flex-1 min-w-0 text-xs text-muted-foreground truncate">{p.accountLabel}</span>
          <PeriodPill options={SALES_PERIOD_OPTIONS} value={p.period} onChange={p.onPeriodChange} />
        </header>

        <div>
          <p className="nb-eyebrow">Faturamento · {windowLabel(p.period)}</p>
          <p key={String(p.period)} className="cmd-revenue mt-1 text-[2.4rem] leading-tight sm:text-6xl font-semibold tracking-tight tabular-nums truncate" title={money(s.revenue, cur)}>
            {money(Math.round(revenue), cur)}
          </p>
          {prev && (
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {pctChange(s.revenue, prev.revenue) == null
                ? <span>Sem vendas nos {vs} para comparar.</span>
                : <><Delta size="md" pct={pctChange(s.revenue, prev.revenue)} title={was(money(prev.revenue, cur))} /> <span data-sensitive>vs {vs} ({money(prev.revenue, cur)})</span></>}
            </p>
          )}
          {s.orders === 0 && <p className="mt-2 text-xs text-muted-foreground">Nenhuma venda {periodText}.</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Kpi icon={ShoppingBag} label="Vendas" hint="Pedidos pagos no período" value={Math.round(orders).toLocaleString("pt-BR")} spark={spark.map((x) => x.o)} delay={60}
            delta={prev && <Delta pct={pctChange(s.orders, prev.orders)} title={was(prev.orders.toLocaleString("pt-BR"))} />} />
          <Kpi icon={Receipt} label="Ticket médio" hint="Faturamento ÷ vendas" value={money(s.avgTicket, cur)} spark={spark.map((x) => (x.o > 0 ? x.r / x.o : 0))} delay={120}
            delta={prev && <Delta pct={pctChange(s.avgTicket, prev.avgTicket)} title={was(money(prev.avgTicket, cur))} />} />
          {meta && (
            <>
              <Kpi icon={TrendingUp} label="ROAS" hint="Faturamento Stripe ÷ investimento Meta no período" value={meta.roas == null ? pending : `${meta.roas.toFixed(2)}x`} tone={roasTone} delay={180} />
              <Kpi icon={Wallet} label="Investimento Meta" value={meta.spend == null ? pending : moneyMajor(meta.spend, cur)} delay={240} />
            </>
          )}
        </div>

        <div className="space-y-2 text-xs text-muted-foreground">
          {meta && (
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">{meta.warning ?? meta.updatedLabel}</span>
              <button type="button" onClick={meta.onRefresh} disabled={meta.fetching} aria-label="Atualizar investimento Meta" title="Atualizar investimento Meta" className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center hover:bg-muted/50 hover:text-foreground disabled:opacity-50 transition-colors">
                <RefreshCw className={`h-3.5 w-3.5 ${meta.fetching ? "animate-spin" : ""}`} />
              </button>
            </div>
          )}
          {f.hasFunnels && (
            <p className="flex items-center gap-2 min-w-0">
              <Radio className={`h-3.5 w-3.5 shrink-0 ${f.liveTotal > 0 ? "text-primary animate-pulse" : ""}`} />
              <span className="truncate">
                {f.liveTotal > 0 ? <><span className="text-foreground tabular-nums">{f.liveTotal}</span> acessos ao vivo nos funis</> : "Nenhum acesso ao vivo nos funis"}
                {f.topSales && <> · mais vende: <span data-sensitive className="text-foreground">{f.topSales.name}</span> ({f.topSales.sales})</>}
              </span>
            </p>
          )}
          {p.truncated && <p>Muitas vendas no período: alguns dias podem aparecer incompletos.</p>}
        </div>
      </div>

      <div className="relative z-30 px-5 pb-5 sm:px-8 lg:absolute lg:bottom-5 lg:right-5 lg:w-[340px] lg:p-0">
        <CountryDock rows={s.countries} total={s.revenue} cur={cur} target={target} pinned={pinned} onHover={setHoverCountry} onPin={setPinned} />
      </div>
    </section>
  );
}
