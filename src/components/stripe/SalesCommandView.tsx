// Presentational "sales command" layout for a connected Stripe. All data arrives through props,
// so the panel stays free of fetching logic and can be rendered with mock summaries.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Globe2, Megaphone, Radio, Receipt, RefreshCw, ShoppingBag, TrendingUp, Trophy, Wallet, Workflow } from "lucide-react";
import { SALES_WINDOWS, windowLabel, type SalesSummary, type SalesWindow } from "@/lib/stripe-sales";
import { revealDelay } from "@/hooks/use-scroll-reveal";
import { countryName, flag, money, moneyMajor } from "./format";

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
  sparkline: { r: number; o: number }[];
  period: SalesWindow;
  onPeriodChange: (p: SalesWindow) => void;
  accountLabel: string;
  modeLabel: string;
  truncated: boolean;
  globe: ReactNode;
  showVisitsLegend: boolean;
  meta: CommandMeta | null;
  funnels: CommandFunnels;
};

const periodShort = (p: SalesWindow) => (p === "today" ? "hoje" : `${p}d`);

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

function PeriodSwitch({ period, onChange }: { period: SalesWindow; onChange: (p: SalesWindow) => void }) {
  const idx = Math.max(0, SALES_WINDOWS.indexOf(period));
  return (
    <div className="cmd-period" role="group" aria-label="Período" style={{ ["--i" as string]: idx, ["--n" as string]: SALES_WINDOWS.length }}>
      <span className="cmd-period-pill" aria-hidden />
      {SALES_WINDOWS.map((w) => (
        <button key={String(w)} onClick={() => onChange(w)} aria-pressed={period === w} className="cmd-period-btn">
          {w === "today" ? "Hoje" : `${w}d`}
        </button>
      ))}
    </div>
  );
}

function Kpi({ icon: Icon, label, value, tone, spark, delay }: { icon: typeof ShoppingBag; label: string; value: ReactNode; tone?: "good" | "bad"; spark?: number[]; delay: number }) {
  return (
    <div className="cmd-kpi dash-card" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="text-[11px] truncate">{label}</span>
      </div>
      <div className="mt-2 flex items-end justify-between gap-2 min-w-0">
        <span className={`text-xl font-semibold tabular-nums tracking-tight truncate ${tone === "good" ? "text-primary" : tone === "bad" ? "text-destructive" : ""}`}>{value}</span>
        {spark && <Sparkline data={spark} />}
      </div>
    </div>
  );
}

function RankCard({ title, icon: Icon, rows, total, cur, label, delay }: { title: string; icon: typeof Globe2; rows: SalesSummary["countries"]; total: number; cur: string | null; label: (k: string) => ReactNode; delay: number }) {
  return (
    <section data-reveal style={revealDelay(delay, 90)} className="dash-card p-5 min-w-0">
      <header className="flex items-center gap-2 mb-4">
        <span className="dash-icon-tile h-8 w-8 rounded-lg flex items-center justify-center shrink-0"><Icon className="h-4 w-4 text-primary" /></span>
        <h3 className="text-sm font-medium flex-1">{title}</h3>
        <span className="text-[11px] text-muted-foreground">{rows.length ? `Top ${Math.min(5, rows.length)}` : ""}</span>
      </header>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">Sem dados no período.</p>
      ) : (
        <ol className="space-y-3">
          {rows.slice(0, 5).map((r, i) => {
            const share = total ? (r.revenue / total) * 100 : 0;
            return (
              <li key={r.key} className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-4 text-[10px] tabular-nums text-muted-foreground">{i + 1}</span>
                  <span className="flex-1 truncate" title={r.key}>{label(r.key)}</span>
                  <span className="tabular-nums text-muted-foreground shrink-0">{money(r.revenue, cur)}</span>
                </div>
                <div className="mt-1.5 ml-6 h-1 rounded-full bg-muted/60 overflow-hidden">
                  <div className="cmd-rank-fill h-full rounded-full" style={{ width: `${Math.max(2, share)}%`, animationDelay: `${200 + i * 90}ms` }} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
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

  return (
    <div className="space-y-3">
      <section className="cmd relative overflow-hidden rounded-2xl border border-border flex flex-col">
        <div className="cmd-globe relative h-[300px] sm:h-[360px] lg:absolute lg:inset-0 lg:h-auto">{p.globe}</div>
        <div className="cmd-scrim" aria-hidden />
        <div className="sales-hairline absolute inset-x-0 top-0 h-px z-30" aria-hidden />

        {/* Legend + top country float over the planet */}
        <div className="absolute top-4 right-4 z-30 flex flex-col items-end gap-1.5 text-[10px] text-muted-foreground pointer-events-none">
          <span className="inline-flex items-center gap-1.5"><span className="cmd-dot cmd-dot-sale" /> Vendas</span>
          {p.showVisitsLegend && <span className="inline-flex items-center gap-1.5"><span className="cmd-dot cmd-dot-visit" /> Acessos ao vivo</span>}
        </div>
        {s.topCountry && (
          <div className="cmd-chip absolute z-30 right-4 top-[248px] sm:top-[308px] lg:top-auto lg:bottom-5 lg:right-5 flex items-center gap-3 pointer-events-none">
            <span className="text-2xl leading-none">{flag(s.topCountry.key)}</span>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Top país</p>
              <p className="text-sm font-medium truncate">{countryName(s.topCountry.key)} · <span className="tabular-nums text-primary">{money(s.topCountry.revenue, cur)}</span></p>
            </div>
          </div>
        )}

        <div className="relative z-20 flex flex-col gap-6 p-5 sm:p-8 lg:w-[min(600px,50%)] lg:min-h-[540px] lg:justify-center pointer-events-none [&>*]:pointer-events-auto">
          <header className="flex flex-wrap items-center gap-3">
            <span className="cmd-live inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              <span className="cmd-live-dot" aria-hidden /> {p.modeLabel}
            </span>
            <span className="flex-1 min-w-0 text-xs text-muted-foreground truncate">{p.accountLabel}</span>
            <PeriodSwitch period={p.period} onChange={p.onPeriodChange} />
          </header>

          <div>
            <p className="text-xs text-muted-foreground">Faturamento · {windowLabel(p.period)}</p>
            <p key={String(p.period)} className="cmd-revenue mt-1 text-5xl sm:text-6xl font-semibold tracking-tight tabular-nums truncate" title={money(s.revenue, cur)}>
              {money(Math.round(revenue), cur)}
            </p>
            {s.orders === 0 && <p className="mt-2 text-xs text-muted-foreground">Nenhuma venda {p.period === "today" ? "hoje" : `nos últimos ${p.period} dias`}.</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Kpi icon={ShoppingBag} label="Vendas" value={Math.round(orders).toLocaleString("pt-BR")} spark={spark.map((x) => x.o)} delay={60} />
            <Kpi icon={Receipt} label="Ticket médio" value={money(s.avgTicket, cur)} spark={spark.map((x) => (x.o > 0 ? x.r / x.o : 0))} delay={120} />
            {meta && (
              <>
                <Kpi icon={TrendingUp} label="ROAS" value={meta.roas == null ? pending : `${meta.roas.toFixed(2)}x`} tone={roasTone} delay={180} />
                <Kpi icon={Wallet} label="Investimento Meta" value={meta.spend == null ? pending : moneyMajor(meta.spend, cur)} delay={240} />
              </>
            )}
          </div>

          {meta && (
            <div className="-mt-3 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="truncate">{meta.warning ?? meta.updatedLabel}</span>
              <button type="button" onClick={meta.onRefresh} disabled={meta.fetching} aria-label="Atualizar investimento Meta" title="Atualizar investimento Meta" className="h-7 w-7 shrink-0 rounded-md flex items-center justify-center hover:bg-muted/50 hover:text-foreground disabled:opacity-50 transition-colors">
                <RefreshCw className={`h-3.5 w-3.5 ${meta.fetching ? "animate-spin" : ""}`} />
              </button>
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <RankCard title="Países" icon={Globe2} rows={s.countries} total={s.revenue} cur={cur} label={(k) => <>{flag(k)} {countryName(k)}</>} delay={0} />
        <RankCard title="Campanhas" icon={Megaphone} rows={s.campaigns} total={s.revenue} cur={cur} label={(k) => k} delay={1} />

        <section data-reveal style={revealDelay(2, 90)} className="dash-card p-5 min-w-0 flex flex-col gap-4 md:col-span-2 xl:col-span-1">
          <div className="cmd-champion rounded-xl p-4 min-w-0">
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground"><Trophy className="h-3.5 w-3.5 text-primary" /> Campanha que mais vendeu</div>
            <p className="mt-2 text-sm font-medium leading-snug line-clamp-2 break-all" title={s.topCampaign?.key}>{s.topCampaign?.key ?? "—"}</p>
            <p className="mt-1 text-xs text-muted-foreground">{s.topCampaign ? <><span className="text-primary tabular-nums">{money(s.topCampaign.revenue, cur)}</span> · {s.topCampaign.orders} vendas</> : "Nenhuma venda com utm_campaign"}</p>
          </div>

          {p.funnels.hasFunnels && (
            <div className="space-y-3 min-w-0">
              <div className="flex items-center gap-2 text-xs">
                <Radio className={`h-3.5 w-3.5 text-primary ${p.funnels.liveTotal > 0 ? "animate-pulse" : ""}`} />
                <span className="flex-1 text-muted-foreground">Acessos ao vivo nos funis</span>
                <span className="text-base font-semibold tabular-nums text-primary">{p.funnels.liveTotal}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Workflow className="h-3 w-3" /> Mais vende</p>
                  <p className="font-medium truncate" title={p.funnels.topSales?.name}>{p.funnels.topSales?.name ?? "—"}</p>
                  <p className="text-[11px] text-muted-foreground">{p.funnels.topSales ? `${p.funnels.topSales.sales} vendas · ${periodShort(p.period)}` : "Sem vendas"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Workflow className="h-3 w-3" /> Mais acessos</p>
                  <p className="font-medium truncate" title={p.funnels.topVisitors?.name}>{p.funnels.topVisitors?.name ?? "—"}</p>
                  <p className="text-[11px] text-muted-foreground">{p.funnels.topVisitors ? `${p.funnels.topVisitors.visitors.toLocaleString("pt-BR")} acessos · ${periodShort(p.period)}` : "Sem acessos"}</p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-auto space-y-1 text-[11px] text-muted-foreground">
            {s.withoutCampaign > 0 && <p>{s.withoutCampaign} {s.withoutCampaign === 1 ? "venda sem" : "vendas sem"} utm_campaign.</p>}
            {s.otherCurrencies.length > 0 && <p>Também em outras moedas: {s.otherCurrencies.map((c) => `${money(c.revenue, c.key)} (${c.orders})`).join(" · ")}</p>}
            {p.truncated && <p>Muitas vendas no período: alguns dias podem aparecer incompletos.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}
