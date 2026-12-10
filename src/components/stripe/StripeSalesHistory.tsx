import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, CalendarDays, CalendarRange, Globe2, History, Megaphone, Receipt, ShoppingBag, Trophy, Wallet, XCircle } from "lucide-react";
import { getStripeSalesHistory } from "@/lib/stripe-connect.functions";
import { useAuth } from "@/hooks/use-auth";
import { mockHistory, mockSalesForRange } from "@/lib/mock-sales";
import { hourlySeries, toMajor, declineCountLabel, declineRateLabel, diagnoseDeclines, type HourPoint, type DeclineSource, type DayPoint, type DeclineSummary, type Ranked, type Sale } from "@/lib/stripe-sales";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { countryName, money } from "./format";
import { Flag } from "./Flag";
import { CampaignName, CopyButton, PeriodPill, SectionHead, useCopy } from "@/components/dashboard/DashUI";

type Preset = "today" | "7" | "30" | "90" | "month" | "custom";
const PRESETS: { id: Exclude<Preset, "custom">; label: string }[] = [
  { id: "today", label: "Hoje" },
  { id: "7", label: "7d" },
  { id: "30", label: "30d" },
  { id: "90", label: "90d" },
  { id: "month", label: "Este mês" },
];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);

function presetRange(p: Exclude<Preset, "custom">): { from: Date; to: Date } {
  const now = new Date();
  const to = endOfDay(now);
  if (p === "today") return { from: startOfDay(now), to };
  if (p === "month") return { from: new Date(now.getFullYear(), now.getMonth(), 1), to };
  const from = startOfDay(now);
  from.setDate(from.getDate() - (Number(p) - 1));
  return { from, to };
}

type History = {
  currency: string | null;
  revenue: number;
  orders: number;
  avgTicket: number;
  countries: Ranked[];
  campaigns: Ranked[];
  topCampaign: Ranked | null;
  withoutCampaign: number;
  series: DayPoint[];
  hours: HourPoint[] | null;
  bestDay: DayPoint | null;
  recent: Sale[];
  truncated: boolean;
  declines: (DeclineSummary & { truncated: boolean }) | null;
};

// Decorative data shown before the Stripe is connected (labelled "Prévia").
function previewHistory(): History {
  const series: DayPoint[] = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(2026, 0, 1 + i);
    const revenue = Math.round((420 + Math.sin(i / 3) * 180 + i * 22 + ((i * 37) % 90)) * 100);
    return { date: format(d, "yyyy-MM-dd"), revenue, orders: Math.max(1, Math.round(revenue / 9700)) };
  });
  const revenue = series.reduce((s, p) => s + p.revenue, 0);
  const orders = series.reduce((s, p) => s + p.orders, 0);
  const share = (k: string, f: number, o: number): Ranked => ({ key: k, revenue: Math.round(revenue * f), orders: Math.round(orders * o) });
  return {
    currency: "usd",
    revenue,
    orders,
    avgTicket: Math.round(revenue / orders),
    countries: [share("BR", 0.62, 0.6), share("PT", 0.14, 0.15), share("US", 0.11, 0.1), share("MX", 0.07, 0.08), share("AR", 0.06, 0.07)],
    campaigns: [share("black-friday-cbo", 0.38, 0.36), share("remarketing-7d", 0.24, 0.25), share("lookalike-1pct", 0.16, 0.17), share("advantage-plus", 0.12, 0.12), share("teste-criativo-03", 0.06, 0.06)],
    topCampaign: share("black-friday-cbo", 0.38, 0.36),
    withoutCampaign: 0,
    series,
    hours: null,
    bestDay: series.reduce<DayPoint | null>((b, p) => (!b || p.revenue > b.revenue ? p : b), null),
    recent: [],
    truncated: false,
    declines: null,
  };
}

export function StripeSalesHistory({ mock = false, period }: { mock?: boolean; period?: "today" | 7 | 30 | 90 }) {
  const { user } = useAuth();
  const [preset, setPreset] = useState<Preset>("30");
  useEffect(() => {
    if (period !== undefined) setPreset(period === "today" ? "today" : (String(period) as Preset));
  }, [period]);
  const [custom, setCustom] = useState<DateRange | undefined>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const fetchHistory = useServerFn(getStripeSalesHistory);

  const range = useMemo(() => {
    if (preset === "custom" && custom?.from) return { from: startOfDay(custom.from), to: endOfDay(custom.to ?? custom.from) };
    return presetRange(preset === "custom" ? "30" : preset);
  }, [preset, custom]);

  const fromUnix = Math.floor(range.from.getTime() / 1000);
  const toUnix = Math.floor(range.to.getTime() / 1000);

  const q = useQuery({
    queryKey: ["stripe-sales-history", user?.id, "hourly-v1", fromUnix, toUnix, -new Date().getTimezoneOffset()],
    queryFn: () => fetchHistory({ data: { from: fromUnix, to: toUnix, offset: -new Date().getTimezoneOffset() } }),
    staleTime: 10 * 60_000,
    gcTime: 60 * 60_000,
    placeholderData: keepPreviousData,
    retry: false,
    enabled: !mock && !!user,
  });

  const d = q.data;
  const preview = !mock && !q.isLoading && !q.isError && (!d || !d.connected);
  const invalidKey = !mock && d && d.connected && "invalidKey" in d;

  const h: History | null = useMemo(() => {
    if (mock) {
      const m = mockHistory(fromUnix, toUnix);
      return { ...m.summary, series: m.series, hours: hourlySeries(mockSalesForRange(fromUnix, toUnix), m.summary.currency, fromUnix, toUnix, -new Date().getTimezoneOffset()), bestDay: m.bestDay, recent: m.recent, truncated: m.truncated, declines: m.declines };
    }
    if (preview) return previewHistory();
    if (!d || !d.connected || "invalidKey" in d) return null;
    const { summary, series, hours, bestDay, recent, truncated, declines } = d;
    return { ...summary, series, hours, bestDay, recent, truncated, declines: declines ?? null };
  }, [d, preview, mock, fromUnix, toUnix]);

  if (invalidKey) return null; // the globe panel above already explains how to reconnect

  const rangeLabel =
    format(range.from, "dd MMM", { locale: ptBR }) +
    (format(range.from, "yyyy-MM-dd") === format(range.to, "yyyy-MM-dd") ? "" : ` – ${format(range.to, "dd MMM yyyy", { locale: ptBR })}`);

  return (
    <section className="nb-panel p-5 sm:p-7 space-y-6">
      <SectionHead
        icon={History}
        eyebrow="Stripe"
        title="Histórico de vendas"
        badge={preview ? <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-normal uppercase tracking-[0.14em] text-muted-foreground">Prévia</span> : undefined}
        subtitle={preview ? "Exemplo do que aparece com sua Stripe conectada" : rangeLabel}
        actions={<div className={`flex flex-wrap items-center gap-2 ${preview ? "pointer-events-none opacity-50" : ""}`}>
          <PeriodPill options={PRESETS.map((p) => ({ value: p.id, label: p.label }))} value={preset === "custom" ? null : preset} onChange={(v) => setPreset(v)} />
          <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
            <PopoverTrigger asChild>
              <button
                aria-pressed={preset === "custom"}
                className={`cmd-period-solo ${preset === "custom" ? "is-on" : ""}`}
              >
                <CalendarRange className="h-3.5 w-3.5" />
                {preset === "custom" && custom?.from ? rangeLabel : "Personalizado"}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <Calendar
                mode="range"
                locale={ptBR}
                numberOfMonths={2}
                selected={custom}
                defaultMonth={custom?.from ?? new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)}
                disabled={{ after: new Date() }}
                onSelect={(r) => {
                  setCustom(r);
                  if (r?.from) setPreset("custom");
                  if (r?.from && r?.to) setPickerOpen(false);
                }}
                className="p-3 pointer-events-auto"
              />
            </PopoverContent>
          </Popover>
        </div>}
      />

      {!mock && q.isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <p className="text-xs text-muted-foreground">Buscando vendas na Stripe…</p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[{ w: "w-20" }, { w: "w-16" }, { w: "w-24" }, { w: "w-14" }].map((s, i) => (
              <div key={i} className="rounded-xl border border-border bg-muted/20 p-3.5">
                <div className="h-3 w-14 rounded dash-skel" />
                <div className={`h-5 ${s.w} rounded dash-skel mt-2`} />
              </div>
            ))}
          </div>
          <div className="h-56 rounded-xl border border-border bg-muted/10 p-4">
            <div className="flex items-end gap-1 h-full">
              {Array.from({ length: 15 }, (_, i) => <div key={i} className="flex-1 rounded-t dash-skel" style={{ height: `${20 + Math.sin(i * 0.8) * 30 + 30}%` }} />)}
            </div>
          </div>
        </div>
      ) : !mock && q.isError ? (
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{(q.error as Error).message || "Não foi possível carregar o histórico."}</span>
          <button onClick={() => q.refetch()} className="text-xs text-foreground hover:underline">Tentar de novo</button>
        </div>
      ) : h ? (
        <div className={`space-y-6 ${preview ? "select-none" : ""}`}>
          <Kpis h={h} />
          <RevenueChart series={h.series} hours={h.hours} currency={h.currency} />
          <HistoryTabs h={h} preview={preview} />
          {(h.withoutCampaign > 0 || h.truncated) && (
            <div className="space-y-1 text-[11px] text-muted-foreground">
              {h.withoutCampaign > 0 && <p>{h.withoutCampaign} {h.withoutCampaign === 1 ? "venda sem" : "vendas sem"} utm_campaign no período.</p>}
              {h.truncated && <p>Muitas vendas no período: alguns dias podem aparecer incompletos. Escolha um período menor para ver tudo.</p>}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}

function Kpis({ h }: { h: History }) {
  const items = [
    { label: "Faturamento", value: money(h.revenue, h.currency), icon: Wallet, accent: true },
    { label: "Vendas", value: h.orders.toLocaleString("pt-BR"), icon: ShoppingBag },
    { label: "Ticket médio", value: money(h.avgTicket, h.currency), icon: Receipt },
    {
      label: "Melhor dia",
      value: h.bestDay ? money(h.bestDay.revenue, h.currency) : "—",
      hint: h.bestDay ? format(new Date(`${h.bestDay.date}T12:00:00`), "dd 'de' MMM", { locale: ptBR }) : "sem vendas",
      icon: CalendarDays,
    },
  ];
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {items.map((it) => {
        const Icon = it.icon;
        return (
          <div key={it.label} className={`nb-tile min-w-0 ${it.accent ? "nb-tile-accent" : ""}`}>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Icon className={`h-3.5 w-3.5 shrink-0 ${it.accent ? "text-primary" : ""}`} />
              <span className="text-[11px] truncate">{it.label}</span>
            </div>
            <div className={`mt-1.5 text-base sm:text-xl font-semibold tabular-nums tracking-tight truncate ${it.accent ? "text-gradient-primary" : ""}`} title={it.value}>
              {it.value}
            </div>
            {"hint" in it && it.hint && <div className="text-[11px] text-muted-foreground mt-0.5 truncate">{it.hint}</div>}
          </div>
        );
      })}
    </div>
  );
}

function RevenueChart({ series, hours, currency }: { series: DayPoint[]; hours: HourPoint[] | null; currency: string | null }) {
  const [mode, setMode] = useState<"day" | "hour">("day");
  const hourly = mode === "hour" && hours !== null;
  const points = hourly ? hours.map((p) => ({ date: p.hour, revenue: p.revenue, orders: p.orders })) : series;
  const data = points.map((p) => ({ ...p, major: currency ? toMajor(p.revenue, currency) : 0 }));
  // A line needs at least a few days; 1–3 days read better as bars.
  const few = data.length <= 3;
  const compact = (v: number) =>
    new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(v);
  return (
    <div className="nb-tile p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <p className="text-xs text-muted-foreground">{hourly ? "Vendas por hora" : "Faturamento por dia"}</p>
          {hourly && <p className="text-[10px] text-muted-foreground mt-1">Total por horário no período · hora local</p>}
        </div>
        <div role="group" aria-label="Agrupar vendas" className="flex items-center gap-1 rounded-lg border border-border p-0.5">
          <Button size="sm" variant={!hourly ? "secondary" : "ghost"} aria-pressed={!hourly} onClick={() => setMode("day")} className="h-7">Por dia</Button>
          <Button size="sm" variant={hourly ? "secondary" : "ghost"} aria-pressed={hourly} disabled={!hours} onClick={() => setMode("hour")} className="h-7">Por hora</Button>
        </div>
      </div>
      <div className="h-56 text-primary">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="salesHistoryFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: "var(--primary)", stopOpacity: 0.35 }} />
                <stop offset="100%" style={{ stopColor: "var(--primary)", stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" strokeOpacity={0.5} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              fontSize={10}
              minTickGap={24}
              tick={{ fill: "var(--muted-foreground)" }}
              tickFormatter={(v: string) => hourly ? v : format(new Date(`${v}T12:00:00`), "dd/MM")}
            />
            <YAxis tickLine={false} axisLine={false} fontSize={10} width={48} tick={{ fill: "var(--muted-foreground)" }} tickFormatter={compact} />
            <Tooltip
              cursor={few ? { fill: "var(--muted)", fillOpacity: 0.3 } : { stroke: "var(--border)" }}
              content={({ active, payload }) => {
                const p = active ? (payload?.[0]?.payload as (DayPoint & { major: number }) | undefined) : undefined;
                if (!p) return null;
                return (
                  <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-md">
                    <p className="text-muted-foreground">{hourly ? `${p.date} – ${p.date.slice(0, 2)}:59 · período selecionado` : format(new Date(`${p.date}T12:00:00`), "EEE, dd 'de' MMM", { locale: ptBR })}</p>
                    <p className="font-medium tabular-nums mt-0.5">{money(p.revenue, currency)}</p>
                    <p className="text-muted-foreground">{p.orders} {p.orders === 1 ? "venda" : "vendas"}</p>
                  </div>
                );
              }}
            />
            {few ? (
              <Bar dataKey="major" fill="currentColor" fillOpacity={0.85} radius={[6, 6, 0, 0]} maxBarSize={56} />
            ) : (
              <Area type="monotone" dataKey="major" stroke="currentColor" strokeWidth={2} fill="url(#salesHistoryFill)" />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

type HistoryTab = "rankings" | "recent" | "declines";

/** Below the chart: one tab at a time instead of every list (and the decline diagnosis) at once. */
function HistoryTabs({ h, preview }: { h: History; preview: boolean }) {
  const [tab, setTab] = useState<HistoryTab>("rankings");
  const d = h.declines;
  const tabs: { id: HistoryTab; label: string; badge?: string; alert?: boolean }[] = [
    { id: "rankings", label: "Rankings" },
    { id: "recent", label: "Últimas vendas", badge: h.recent.length ? String(h.recent.length) : undefined },
    ...(d ? [{ id: "declines" as const, label: "Recusas", badge: d.count ? `${declineCountLabel(d.count, d.truncated)} · ${declineRateLabel(d.rate, d.truncated)}` : "0", alert: d.count > 0 && d.rate >= 10 }] : []),
  ];
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = tabs.findIndex((t) => t.id === tab);
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    if (next) { setTab(next.id); document.getElementById(`hist-tab-${next.id}`)?.focus(); }
  };
  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Detalhes do período" className="nb-tabs" onKeyDown={onKey}>
        {tabs.map((t) => (
          <button
            key={t.id}
            id={`hist-tab-${t.id}`}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            aria-controls={`hist-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            className="nb-tab"
          >
            {t.id === "declines" && <XCircle className={`h-3.5 w-3.5 ${t.alert ? "text-destructive" : ""}`} />}
            {t.label}
            {t.badge && <span className={`nb-tab-badge ${t.alert ? "is-alert" : ""}`}>{t.badge}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`hist-panel-${tab}`} aria-labelledby={`hist-tab-${tab}`} key={tab} className="nb-tabpanel">
        {tab === "rankings" && (
          <div className="grid gap-6 md:grid-cols-2">
            <CampaignBlock h={h} />
            <TopList
              icon={Globe2}
              title="Top 5 países"
              rows={h.countries.slice(0, 5)}
              total={h.revenue}
              cur={h.currency}
              label={(k) => <span className="inline-flex items-center gap-2 min-w-0"><Flag code={k} /><span className="truncate">{countryName(k)}</span></span>}
              empty="Nenhuma venda com país identificado."
            />
          </div>
        )}
        {tab === "recent" && <RecentSales sales={h.recent} preview={preview} />}
        {tab === "declines" && d && <Declines d={d} />}
      </div>
    </div>
  );
}

function CampaignBlock({ h }: { h: History }) {
  const { copied, copy } = useCopy();
  return (
    <div className="space-y-4 min-w-0">
      <div className="cmd-champion rounded-xl p-4 min-w-0">
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Trophy className="h-3.5 w-3.5 text-primary" /> <span className="flex-1">Campanha que mais vendeu</span>
          {h.topCampaign && <CopyButton text={h.topCampaign.key} copied={copied === h.topCampaign.key} onCopy={copy} />}
        </div>
        {h.topCampaign ? <CampaignName raw={h.topCampaign.key} lines={2} className="mt-2 block text-sm font-medium leading-snug" /> : <p className="mt-2 text-sm font-medium">—</p>}
        <p className="mt-1 text-xs text-muted-foreground">
          {h.topCampaign ? <><span className="text-primary tabular-nums">{money(h.topCampaign.revenue, h.currency)}</span> · {h.topCampaign.orders} {h.topCampaign.orders === 1 ? "venda" : "vendas"}</> : "Nenhuma venda com utm_campaign"}
        </p>
      </div>
      <TopList
        icon={Megaphone}
        title="Top 5 campanhas"
        rows={h.campaigns.slice(0, 5)}
        total={h.revenue}
        cur={h.currency}
        label={(k) => <CampaignName raw={k} />}
        action={(k) => <CopyButton text={k} copied={copied === k} onCopy={copy} className="opacity-50 group-hover:opacity-100 focus-visible:opacity-100" />}
        empty="Nenhuma campanha no período."
      />
    </div>
  );
}

function TopList({ icon: Icon, title, rows, total, cur, label, empty, action }: { icon: typeof Globe2; title: string; rows: Ranked[]; total: number; cur: string | null; label: (k: string) => ReactNode; empty: string; action?: (k: string) => ReactNode }) {
  return (
    <div className="min-w-0">
      <h3 className="text-xs font-medium text-muted-foreground mb-3 flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" /> {title}
      </h3>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ol className="space-y-2.5">
          {rows.map((r, i) => (
            <li key={r.key} className="min-w-0">
              <div className="group flex items-center gap-2 text-xs">
                <span className="w-4 text-muted-foreground tabular-nums">{i + 1}</span>
                <span className="flex-1 min-w-0">{label(r.key)}</span>
                <span className="tabular-nums shrink-0">{money(r.revenue, cur)}</span>
                {action?.(r.key)}
              </div>
              <div className="mt-1 ml-6 flex items-center gap-2">
                <div className="flex-1 h-1 rounded-full bg-muted/60 overflow-hidden">
                  <div className="cmd-rank-fill h-full rounded-full" style={{ width: `${total ? Math.max(2, (r.revenue / total) * 100) : 0}%`, animationDelay: `${150 + i * 80}ms` }} />
                </div>
                <span className="text-[10px] text-muted-foreground tabular-nums w-14 text-right">
                  {r.orders} {r.orders === 1 ? "venda" : "vendas"}
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function RecentSales({ sales, preview, className = "" }: { sales: Sale[]; preview: boolean; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <h3 className="text-xs font-medium text-muted-foreground mb-3 flex items-center gap-1.5">
        <ShoppingBag className="h-3.5 w-3.5" /> Últimas vendas
      </h3>
      {preview ? (
        <p className="text-xs text-muted-foreground">Suas vendas mais recentes aparecem aqui, com data, valor, país e campanha.</p>
      ) : sales.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhuma venda no período.</p>
      ) : (
        <ul className="divide-y divide-border">
          {sales.map((s, i) => (
            <li key={`${s.created}-${i}`} className="py-2 first:pt-0 flex items-center gap-3 text-xs min-w-0">
              <span className="text-base leading-none w-5 text-center shrink-0" title={s.country ? countryName(s.country) : "País desconhecido"}>
                {s.country ? <Flag code={s.country} /> : "·"}
              </span>
              <div className="flex-1 min-w-0">
                <div className="truncate">{s.campaign ?? <span className="text-muted-foreground">sem campanha</span>}</div>
                <div className="text-[10px] text-muted-foreground">{format(new Date(s.created * 1000), "dd/MM · HH:mm")}</div>
              </div>
              <span className="tabular-nums font-medium shrink-0">{money(s.amount, s.currency)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Declines({ d }: { d: DeclineSummary & { truncated: boolean } }) {
  const max = d.reasons[0]?.count ?? 1;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h3 className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
          <XCircle className="h-3.5 w-3.5 text-destructive" /> Vendas recusadas
        </h3>
        <span className="text-sm font-semibold tabular-nums">{declineCountLabel(d.count, d.truncated)}</span>
        <span className="text-xs text-muted-foreground tabular-nums">{declineRateLabel(d.rate, d.truncated)} das tentativas</span>
        {d.truncated && <span className="text-[11px] text-muted-foreground">(contando só as mais recentes)</span>}
      </div>
      {d.count === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhuma tentativa recusada no período.</p>
      ) : (
        <>
        <DeclineDiagnosisBox d={d} />
        <div className="grid gap-5 md:grid-cols-2">
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground mb-2">Motivos</p>
            <ul className="space-y-2">
              {d.reasons.slice(0, 6).map((r) => (
                <li key={r.reason} className="text-xs">
                  <div className="flex justify-between gap-3 mb-1">
                    <span className="truncate">{r.reason}</span>
                    <span className="tabular-nums text-muted-foreground shrink-0">{r.count}</span>
                  </div>
                  <div className="h-1 rounded-full bg-muted overflow-hidden">
                    <div className="h-full rounded-full bg-destructive/45" style={{ width: `${(r.count / max) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground mb-2">Últimas recusas</p>
            <ul className="divide-y divide-border">
              {d.recent.map((x, i) => (
                <li key={`${x.created}-${i}`} className="py-2 first:pt-0 flex items-center gap-3 text-xs min-w-0">
                  <span className="text-base leading-none w-5 text-center shrink-0" title={x.country ? countryName(x.country) : "País desconhecido"}>
                    {x.country ? <Flag code={x.country} /> : "·"}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="truncate">{x.reason}</div>
                    <div className="text-[10px] text-muted-foreground truncate">
                      {format(new Date(x.created * 1000), "dd/MM · HH:mm")}{x.campaign ? ` · ${x.campaign}` : ""}
                    </div>
                  </div>
                  <span className="tabular-nums text-muted-foreground line-through shrink-0">{money(x.amount, x.currency)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        </>
      )}
    </div>
  );
}

const SOURCE_LABEL: Record<DeclineSource, string> = { stripe: "Stripe", checkout: "Checkout", cliente: "Banco do cliente" };

function DeclineDiagnosisBox({ d }: { d: DeclineSummary }) {
  const dx = diagnoseDeclines(d.reasons, d.recent);
  if (!dx.main) return null;
  const total = dx.share.stripe + dx.share.checkout + dx.share.cliente;
  const verdict = dx.main === "stripe" ? "O problema principal está na Stripe (antifraude)."
    : dx.main === "checkout" ? "O problema principal está no seu checkout."
    : "A maioria das recusas vem do banco do cliente, não da Stripe nem do checkout.";
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-xs font-semibold">Diagnóstico: {verdict}</p>
        <div className="flex gap-3 text-[11px] text-muted-foreground tabular-nums">
          {(Object.keys(SOURCE_LABEL) as DeclineSource[]).map((k) => (
            <span key={k}>{SOURCE_LABEL[k]} {total ? Math.round((dx.share[k] / total) * 100) : 0}%</span>
          ))}
        </div>
      </div>
      <ul className="space-y-2">
        {dx.findings.slice(0, 4).map((f) => (
          <li key={f.title} className="text-xs">
            <span className="text-[10px] uppercase tracking-wide text-muted-foreground mr-2">{SOURCE_LABEL[f.source]}</span>
            <span className="font-medium">{f.title}</span> <span className="text-muted-foreground tabular-nums">({f.count})</span>
            <p className="text-muted-foreground mt-0.5">{f.detail}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
