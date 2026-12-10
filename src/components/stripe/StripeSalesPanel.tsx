import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { ClientOnly, Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Globe2, Megaphone, Receipt, Sparkles } from "lucide-react";
import { useStripeSalesQuery } from "@/hooks/use-stripe-sales-query";
import { mockPrevious, mockSummary } from "@/lib/mock-sales";
import type { PeriodTotals, SalesWindow } from "@/lib/stripe-sales";
import { COUNTRY_CENTROIDS } from "@/lib/country-centroids";
import type { GlobePoint } from "./SalesGlobe";
import { useFunnelLive } from "@/hooks/use-funnel-live";
import { SalesCommandView, type CommandMeta } from "./SalesCommandView";
import { useMetaSpend } from "@/hooks/use-meta-spend";
import { dashboardRoas, dashboardRevenueMajor } from "@/lib/meta/dashboard-roas";

const SalesGlobe = lazy(() => import("./SalesGlobe"));

const GlobeFallback = () => <div className="absolute inset-0" />;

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
    <div className="globe-stage relative flex items-center justify-center p-6 sm:p-10 border-b lg:border-b-0 lg:border-r border-border min-h-[380px] sm:min-h-[460px]">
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
      <section className="relative nb-panel overflow-hidden grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-stretch">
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
      <section className="nb-panel p-5 flex items-center gap-3 text-sm text-muted-foreground">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="flex-1">{(q.error as Error).message || "Não foi possível carregar suas vendas."}</span>
        <button onClick={() => q.refetch()} className="text-xs text-foreground hover:underline">Tentar de novo</button>
      </section>
    );
  }

  if (!d || !d.connected) {
    return (
      <section className="relative nb-panel overflow-hidden grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-stretch">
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
      <section className="nb-panel p-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
        <p className="flex-1 text-sm text-muted-foreground">A Stripe não aceitou mais a sua chave. Ela pode ter sido apagada ou perdeu a permissão de leitura.</p>
        <Link to="/settings" search={{ tab: "integrations" } as never} className="text-xs text-foreground hover:underline">Conectar de novo</Link>
      </section>
    );
  }

  if (!summary) return null;
  const s = summary;
  const cur = s.currency;
  const previous = mock ? mockPrevious(period, cur) : (("previous" in d ? (d as { previous?: PeriodTotals | null }).previous : null) ?? null);
  const sparkline = ("sparkline" in d ? (d as { sparkline?: { r: number; o: number }[] }).sparkline : undefined) ?? [];

  let meta: CommandMeta | null = null;
  if (metaSpend.connected) {
    const spend = metaSpend.data?.spend ?? null;
    const revenueMajor = cur ? dashboardRevenueMajor(s.revenue, cur, s.otherCurrencies, metaSpend.data?.revenueRates) : null;
    const failed = metaSpend.isError || Boolean(metaSpend.data?.warning) || (!metaSpend.isFetching && spend === null);
    meta = {
      spend,
      roas: revenueMajor === null ? null : dashboardRoas(revenueMajor, spend),
      fetching: metaSpend.isFetching,
      updatedLabel: metaSpend.data ? `${metaSpend.data.accountCount} contas Meta · atualizado ${new Date(metaSpend.data.fetchedAt).toLocaleString("pt-BR")}` : "Consultando contas Meta…",
      warning: failed ? (metaSpend.data?.warning ?? "Não foi possível carregar o investimento ou converter a moeda da Meta.") : null,
      onRefresh: metaSpend.refresh,
    };
  }

  return (
    <SalesCommandView
      summary={s}
      previous={previous}
      sparkline={sparkline}
      period={period}
      onPeriodChange={setPeriod}
      accountLabel={d.accountName ? `Stripe · ${d.accountName}` : "Stripe conectada"}
      modeLabel={mock || d.livemode ? "Ao vivo" : "Modo teste"}
      truncated={d.truncated}
      showVisitsLegend={fl.hasFunnels}
      renderGlobe={(target) => <CommandGlobe points={points} focus={focus} currency={cur} period={period} target={target} />}
      meta={meta}
      funnels={{ hasFunnels: fl.hasFunnels, liveTotal: fl.liveTotal, topSales: fl.topSales ?? null, topVisitors: fl.topVisitors ?? null }}
    />
  );
}

function CommandGlobe({ points, focus, currency, period, target }: { points: GlobePoint[]; focus: [number, number] | null; currency: string | null; period: SalesWindow; target: string | null }) {
  return (
    <div className="globe-stage absolute inset-0">
      <ClientOnly fallback={<GlobeFallback />}>
        <Suspense fallback={<GlobeFallback />}>
          <SalesGlobe points={points} focus={focus} currency={currency} period={period} target={target} />
        </Suspense>
      </ClientOnly>
    </div>
  );
}
