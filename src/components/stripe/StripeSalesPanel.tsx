import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { ClientOnly, Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Globe2, Megaphone, ShoppingBag, Receipt, Sparkles, Trophy } from "lucide-react";
import { useStripeSalesQuery } from "@/hooks/use-stripe-sales-query";
import { mockSummary } from "@/lib/mock-sales";
import { SALES_WINDOWS, windowLabel, type SalesWindow } from "@/lib/stripe-sales";
import { countryName, flag, money, moneyMajor } from "./format";
import { COUNTRY_CENTROIDS } from "@/lib/country-centroids";
import type { GlobePoint } from "./SalesGlobe";
import { useFunnelLive } from "@/hooks/use-funnel-live";
import { useMetaSpend } from "@/hooks/use-meta-spend";
import { dashboardRoas, dashboardRevenueMajor } from "@/lib/meta/dashboard-roas";
import { Radio, RefreshCw, TrendingUp, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";

const SalesGlobe = lazy(() => import("./SalesGlobe"));

const GlobeFallback = () => <div className="w-full aspect-square max-w-[480px] mx-auto rounded-full dash-skel" />;

function Sparkline({ data, color = "currentColor", className = "" }: { data: number[]; color?: string; className?: string }) {
  if (data.length < 2) return null;
  const max = Math.max(...data, 1);
  const w = 72;
  const h = 24;
  const pad = 2;
  const pts = data.map((v, i) => `${pad + (i / (data.length - 1)) * (w - pad * 2)},${pad + (1 - v / max) * (h - pad * 2)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={className} aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
    </svg>
  );
}

// Decorative preview routes shown before the Stripe is connected (labelled "Prévia").
const PREVIEW_HUB: [number, number] = [-14.24, -51.93];
const PREVIEW_POINTS: GlobePoint[] = [
  { location: PREVIEW_HUB, weight: 10 },
  { location: [39.4, -8.22], weight: 5 },
  { location: [37.09, -95.71], weight: 6 },
  { location: [23.63, -102.55], weight: 3 },
  { location: [-38.42, -63.62], weight: 3 },
  { location: [40.46, -3.75], weight: 2 },
];

function LiveDot() {
  return (
    <span className="relative flex h-2 w-2">
      <span className="live-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-70" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
    </span>
  );
}

function GlobeStage({ points, focus, currency = null, period = 30, children }: { points: GlobePoint[]; focus: [number, number] | null; currency?: string | null; period?: SalesWindow; children?: ReactNode }) {
  return (
    <div className="globe-stage relative flex items-center justify-center p-6 sm:p-10 border-b lg:border-b-0 lg:border-r border-border min-h-[320px]">
      <ClientOnly fallback={<GlobeFallback />}>
        <Suspense fallback={<GlobeFallback />}>
          <SalesGlobe points={points} focus={focus} currency={currency} period={period} />
        </Suspense>
      </ClientOnly>
      {children}
    </div>
  );
}

export function StripeSalesPanel({ mock = false, period: extPeriod, onPeriodChange }: { mock?: boolean; period?: SalesWindow; onPeriodChange?: (p: SalesWindow) => void }) {
  const [innerPeriod, setInnerPeriod] = useState<SalesWindow>(() => {
    try { const v = localStorage.getItem("nebula_sales_period"); if (v === "today" || v === "7" || v === "30" || v === "90") return v === "today" ? v : Number(v) as 7 | 30 | 90; } catch {}
    return 30;
  });
  const period = extPeriod ?? innerPeriod;
  const setPeriod = (p: SalesWindow) => { setInnerPeriod(p); onPeriodChange?.(p); };
  const q = useStripeSalesQuery(period, !mock);

  const d = mock
    ? { connected: true as const, livemode: false, accountName: "Conta de exemplo", summary: mockSummary(period), truncated: false }
    : q.data;
  const summary = d && d.connected && "summary" in d ? d.summary : null;
  const metaSpend = useMetaSpend(period, summary?.currency ?? null, !mock, (summary?.otherCurrencies ?? []).map((c) => c.key.toUpperCase()));

  const fl = useFunnelLive(period, mock);
  const liveKey = [...fl.liveByCountry].map(([c, n]) => c + n).join(",");
  const points = useMemo<GlobePoint[]>(
    () => [
      ...(summary?.countries ?? []).flatMap((c) => {
        const location = COUNTRY_CENTROIDS[c.key];
        return location ? [{ location, weight: c.revenue, kind: "sale" as const, country: c.key, revenue: c.revenue, orders: c.orders }] : [];
      }),
      ...[...fl.liveByCountry]
        .flatMap(([c, n]) => {
          const location = COUNTRY_CENTROIDS[c];
          const sales = summary?.countries.find((row) => row.key === c);
          return location ? [{ location, weight: n, kind: "visit" as const, country: c, revenue: sales?.revenue ?? 0, orders: sales?.orders ?? 0 }] : [];
        }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [summary, liveKey],
  );
  const focus = useMemo<[number, number] | null>(
    () => (summary?.topCountry && COUNTRY_CENTROIDS[summary.topCountry.key]) || null,
    [summary],
  );

  if (!mock && q.isLoading) {
    return (
      <section className="relative rounded-2xl border border-border member-surface overflow-hidden grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-stretch">
        <div className="sales-hairline absolute inset-x-0 top-0 h-px" aria-hidden />
        <GlobeStage points={[]} focus={PREVIEW_HUB} />
        <div className="p-6 sm:p-8 flex flex-col justify-center gap-5" aria-busy="true">
          <div className="flex items-center justify-between">
            <p className="inline-flex items-center gap-2 text-xs text-muted-foreground"><LiveDot /> Buscando suas vendas na Stripe…</p>
            <div className="flex gap-1 p-1 rounded-full bg-muted/40 border border-border">
              {[1, 2, 3, 4].map((i) => <div key={i} className="h-6 w-10 rounded-full dash-skel" />)}
            </div>
          </div>
          <div>
            <div className="h-3 w-32 rounded dash-skel" />
            <div className="h-10 w-56 rounded-lg dash-skel mt-2" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <div className="h-3 w-14 rounded dash-skel" />
              <div className="mt-2 flex items-end justify-between">
                <div className="h-5 w-12 rounded dash-skel" />
                <div className="h-5 w-16 rounded dash-skel" />
              </div>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <div className="h-3 w-20 rounded dash-skel" />
              <div className="mt-2 flex items-end justify-between">
                <div className="h-5 w-16 rounded dash-skel" />
                <div className="h-5 w-16 rounded dash-skel" />
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg dash-skel shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3 w-28 rounded dash-skel" />
              <div className="h-4 w-44 rounded dash-skel" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-5">
            <div className="space-y-2">
              <div className="h-3 w-12 rounded dash-skel" />
              {[1, 2, 3].map((i) => <div key={i}><div className="h-3 w-full rounded dash-skel" /><div className="mt-1 h-1.5 rounded-full dash-skel" /></div>)}
            </div>
            <div className="space-y-2">
              <div className="h-3 w-16 rounded dash-skel" />
              {[1, 2, 3].map((i) => <div key={i}><div className="h-3 w-full rounded dash-skel" /><div className="mt-1 h-1.5 rounded-full dash-skel" /></div>)}
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!mock && q.isError) {
    return (
      <section className="rounded-xl border border-border member-surface p-5 flex items-center gap-3 text-sm text-muted-foreground">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="flex-1">{(q.error as Error).message || "Não foi possível carregar suas vendas."}</span>
        <button onClick={() => q.refetch()} className="text-xs text-foreground hover:underline">Tentar de novo</button>
      </section>
    );
  }

  if (!d || !d.connected) {
    return (
      <section className="relative rounded-2xl border border-border member-surface overflow-hidden grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-stretch">
        <div className="sales-hairline absolute inset-x-0 top-0 h-px" aria-hidden />
        <GlobeStage points={PREVIEW_POINTS} focus={PREVIEW_HUB}>
          <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/60 backdrop-blur px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            <LiveDot /> Prévia
          </span>
        </GlobeStage>
        <div className="p-6 sm:p-10 flex flex-col justify-center gap-5">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-primary/10 text-primary px-2.5 py-1 text-[11px] font-medium">
            <Sparkles className="h-3 w-3" /> Mapa de vendas
          </span>
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-tight text-gradient-primary">Veja o mundo comprando de você</h2>
            <p className="text-sm text-muted-foreground max-w-md">Conecte sua Stripe e o globo acende nos países de onde vêm suas vendas.</p>
          </div>
          <ul className="space-y-2.5 text-sm">
            {[
              { icon: Receipt, text: "Faturamento, vendas e ticket médio" },
              { icon: Globe2, text: "País que mais vende" },
              { icon: Megaphone, text: "Campanha campeã (utm_campaign)" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="h-7 w-7 rounded-lg border border-border bg-muted/40 text-primary flex items-center justify-center shrink-0">
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="text-foreground/90">{text}</span>
              </li>
            ))}
          </ul>
          <Link to="/settings" search={{ tab: "integrations" } as never} className="sales-glow-cta inline-flex w-fit items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity">
            Conectar Stripe <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    );
  }

  if ("invalidKey" in d) {
    return (
      <section className="rounded-xl border border-border member-surface p-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
        <p className="flex-1 text-sm text-muted-foreground">A Stripe não aceitou mais a sua chave. Ela pode ter sido apagada ou perdeu a permissão de leitura.</p>
        <Link to="/settings" search={{ tab: "integrations" } as never} className="text-xs text-foreground hover:underline">Conectar de novo</Link>
      </section>
    );
  }

  if (!summary) return null;
  const s = summary;
  const cur = s.currency;
  const sparkline: { r: number; o: number }[] = (d as any).sparkline ?? [];
  const stats = [
    { label: "Vendas", value: s.orders.toLocaleString("pt-BR"), icon: ShoppingBag, spark: sparkline.map((p) => p.o) },
    { label: "Ticket médio", value: money(s.avgTicket, cur), icon: Receipt, spark: sparkline.map((p) => p.o > 0 ? p.r / p.o : 0) },
  ];

  return (
    <section className="relative rounded-2xl border border-border member-surface overflow-hidden">
      <div className="sales-hairline absolute inset-x-0 top-0 h-px" aria-hidden />
      <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <GlobeStage points={points} focus={focus} currency={cur} period={period}>
          <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/60 backdrop-blur px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            <LiveDot /> {mock || d.livemode ? "Ao vivo" : "Modo teste"}
          </span>
          <div className="absolute top-4 right-4 flex flex-col items-end gap-1.5 text-[10px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--globe-sale)]" /> Vendas</span>
            {fl.hasFunnels && <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-primary" /> Acessos ao vivo</span>}
          </div>
          {s.topCountry && (
            <div className="absolute bottom-4 left-4 right-4 sm:right-auto rounded-xl border border-border bg-background/70 backdrop-blur px-3.5 py-2.5 flex items-center gap-3">
              <span className="text-2xl leading-none">{flag(s.topCountry.key)}</span>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Top país</p>
                <p className="text-sm font-medium truncate">{countryName(s.topCountry.key)} · <span className="tabular-nums text-primary">{money(s.topCountry.revenue, cur)}</span></p>
              </div>
            </div>
          )}
          {s.orders === 0 && (
            <p className="absolute bottom-5 inset-x-5 text-center text-xs text-muted-foreground">Nenhuma venda {period === "today" ? "hoje" : `nos últimos ${period} dias`}.</p>
          )}
        </GlobeStage>

        <div className="p-6 sm:p-8 space-y-6 min-w-0">
          <header className="flex flex-wrap items-center gap-3">
            <p className="flex-1 min-w-0 text-xs text-muted-foreground truncate">{d.accountName ? `Stripe · ${d.accountName}` : "Stripe conectada"}</p>
            <div className="flex gap-1 p-1 rounded-full bg-muted/40 border border-border" role="group" aria-label="Período">
              {SALES_WINDOWS.map((w) => (
                <button
                  key={String(w)}
                  onClick={() => setPeriod(w)}
                  aria-pressed={period === w}
                  className={`text-xs px-3 py-1 rounded-full transition-colors ${period === w ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {w === "today" ? "Hoje" : `${w}d`}
                </button>
              ))}
            </div>
          </header>

          <div>
            <p className="text-xs text-muted-foreground">Faturamento · {windowLabel(period)}</p>
            <p className="mt-1 text-4xl sm:text-5xl font-semibold tracking-tight tabular-nums text-gradient-primary truncate" title={money(s.revenue, cur)}>
              {money(s.revenue, cur)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {stats.map((st) => {
              const Icon = st.icon;
              return (
                <div key={st.label} className="rounded-xl border border-border bg-muted/20 p-3.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="text-[11px] truncate">{st.label}</span>
                  </div>
                  <div className="mt-1.5 flex items-end justify-between gap-2">
                    <span className="text-lg font-semibold tabular-nums tracking-tight truncate" title={st.value}>{st.value}</span>
                    <Sparkline data={st.spark} color="var(--primary)" />
                  </div>
                </div>
              );
            })}
          </div>

          {metaSpend.connected && (() => {
            const spend = metaSpend.data?.spend ?? null;
            const revenueMajor = cur ? dashboardRevenueMajor(s.revenue, cur, s.otherCurrencies, metaSpend.data?.revenueRates) : null;
            const roas = revenueMajor === null ? null : dashboardRoas(revenueMajor, spend);
            const roasColor = roas === null ? "text-muted-foreground" : roas >= 1 ? "text-primary" : "text-destructive";
            const unavailable = metaSpend.isFetching ? "Carregando…" : "—";
            return (
              <div className="grid grid-cols-2 gap-3" aria-label="Retorno dos anúncios">
                <div className="rounded-xl border border-border bg-muted/20 p-3.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <TrendingUp className="h-3.5 w-3.5 shrink-0" />
                    <span className="text-[11px] truncate">ROAS</span>
                  </div>
                  <div className="mt-1.5 text-lg font-semibold tabular-nums tracking-tight">
                    <span className={roasColor}>{roas === null ? unavailable : `${roas.toFixed(2)}x`}</span>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-muted/20 p-3.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Receipt className="h-3.5 w-3.5 shrink-0" />
                    <span className="text-[11px] truncate">Investimento Meta</span>
                  </div>
                  <div className="mt-1.5 text-lg font-semibold tabular-nums tracking-tight truncate" title={spend === null ? undefined : moneyMajor(spend, cur)}>
                    {spend === null ? unavailable : moneyMajor(spend, cur)}
                  </div>
                </div>
                <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span>{metaSpend.data ? `${metaSpend.data.accountCount} contas · Atualizado ${new Date(metaSpend.data.fetchedAt).toLocaleString("pt-BR")}` : "Consultando contas Meta…"}</span>
                  <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Atualizar investimento Meta" title="Atualizar investimento Meta" disabled={metaSpend.isFetching} onClick={metaSpend.refresh}><RefreshCw className={metaSpend.isFetching ? "animate-spin" : ""} /></Button>
                </div>
                {(metaSpend.isError || metaSpend.data?.warning || (!metaSpend.isFetching && spend === null)) && <p className="col-span-2 text-xs text-muted-foreground">{metaSpend.data?.warning ?? "Não foi possível carregar o investimento ou converter a moeda da Meta."}</p>}
              </div>
            );
          })()}

          {fl.hasFunnels && (
            <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-3 min-w-0">
              <div className="flex items-center gap-2">
                <Radio className="h-3.5 w-3.5 text-primary animate-pulse" />
                <span className="text-[11px] text-muted-foreground flex-1">Acessos ao vivo nos seus funis</span>
                <span className="text-lg font-semibold tabular-nums text-primary">{fl.liveTotal}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Workflow className="h-3 w-3" /> Funil que mais vende</p>
                  <p className="font-medium truncate" title={fl.topSales?.name}>{fl.topSales?.name ?? "—"}</p>
                  <p className="text-[11px] text-muted-foreground">{fl.topSales ? `${fl.topSales.sales} vendas · ${period === "today" ? "hoje" : `${period}d`}` : "Sem vendas no período"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Workflow className="h-3 w-3" /> Funil com mais acessos</p>
                  <p className="font-medium truncate" title={fl.topVisitors?.name}>{fl.topVisitors?.name ?? "—"}</p>
                  <p className="text-[11px] text-muted-foreground">{fl.topVisitors ? `${fl.topVisitors.visitors.toLocaleString("pt-BR")} acessos · ${period === "today" ? "hoje" : `${period}d`}` : "Sem acessos no período"}</p>
                </div>
              </div>
            </div>
          )}

          <Highlight
            icon={Trophy}
            label="Campanha que mais vendeu"
            value={s.topCampaign?.key ?? "—"}
            hint={s.topCampaign ? `${money(s.topCampaign.revenue, cur)} · ${s.topCampaign.orders} vendas` : "Nenhuma venda com utm_campaign"}
          />

          <div className="grid sm:grid-cols-2 gap-5">
            <RankList key={`countries-${period}`} title="Países" rows={s.countries.slice(0, 5)} total={s.revenue} cur={cur} label={(k) => `${flag(k)} ${countryName(k)}`} />
            <RankList key={`campaigns-${period}`} title="Campanhas" rows={s.campaigns.slice(0, 5)} total={s.revenue} cur={cur} label={(k) => k} />
          </div>

          <div className="space-y-1 text-[11px] text-muted-foreground">
            {s.withoutCampaign > 0 && <p>{s.withoutCampaign} {s.withoutCampaign === 1 ? "venda sem" : "vendas sem"} utm_campaign.</p>}
            {s.otherCurrencies.length > 0 && (
              <p>Também em outras moedas: {s.otherCurrencies.map((c) => `${money(c.revenue, c.key)} (${c.orders})`).join(" · ")}</p>
            )}
            {d.truncated && <p>Muitas vendas no período: alguns dias podem aparecer incompletos.</p>}
          </div>
        </div>
      </div>
    </section>
  );
}

function Highlight({ icon: Icon, label, value, hint }: { icon: any; label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 min-w-0 flex items-center gap-3">
      <span className="h-9 w-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <div className="text-[11px] text-muted-foreground">{label}</div>
        <div className="text-sm font-medium truncate" title={value}>{value}</div>
        <div className="text-[11px] text-muted-foreground truncate">{hint}</div>
      </div>
    </div>
  );
}

function RankList({ title, rows, total, cur, label }: { title: string; rows: { key: string; revenue: number; orders: number }[]; total: number; cur: string | null; label: (k: string) => string }) {
  if (!rows.length) return null;
  return (
    <div>
      <h3 className="text-xs font-medium text-muted-foreground mb-2">{title}</h3>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.key} className="min-w-0">
            <div className="flex items-center gap-2 text-xs">
              <span className="flex-1 truncate" title={r.key}>{label(r.key)}</span>
              <span className="tabular-nums text-muted-foreground shrink-0">{money(r.revenue, cur)}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-muted overflow-hidden">
              <div className="dash-rank-fill h-full rounded-full bg-primary shadow-[var(--shadow-glow)]" style={{ width: `${total ? Math.max(2, (r.revenue / total) * 100) : 0}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
