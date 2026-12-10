import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Download, Facebook, Megaphone } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FiltersBar } from "@/components/campaigns/filters-bar";
import { campaignPeriodRange, type CampaignPeriod } from "@/lib/campaign-period";
import { CampaignsTable } from "@/components/campaigns/campaigns-table";
import { ColumnsModal } from "@/components/campaigns/columns-modal";
import { DEFAULT_COLUMNS } from "@/lib/campaigns/columns";
import { listCampaignRows, listCampaignAccounts, triggerMetaResync, getUserTablePreference, saveUserTablePreference, type CampaignLevel } from "@/lib/meta-campaigns.functions";
import { useAuth } from "@/hooks/use-auth";
import { money } from "@/lib/utils-format";
import { exportCsv } from "@/lib/csv";
import { AttributionBadge } from "@/components/campaigns/attribution-badge";

import { BetaBadge, EmptyState, PageHeader } from "@/components/members/PageHeader";
export const Route = createFileRoute("/_app/campaigns")({
  validateSearch: (search: Record<string, unknown>) => {
    const valid: CampaignPeriod[] = ["today", "yesterday", "7d", "30d", "custom"];
    let fallback: CampaignPeriod = "7d";
    if (!search["period"]) { try { const s = typeof window !== "undefined" ? localStorage.getItem("nebula_campaign_period") : null; if (s && valid.includes(s as CampaignPeriod)) fallback = s as CampaignPeriod; } catch {} }
    const period: CampaignPeriod = valid.includes(String(search["period"]) as CampaignPeriod) ? search["period"] as CampaignPeriod : fallback;
    const date = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) ? value : undefined;
    const from = date(search["from"]), to = date(search["to"]);
    return { period: period === "custom" && (!from || !to || from > to) ? fallback : period, from, to };
  },
  head: () => ({
    meta: [
      { title: "Campanhas — Nebula Members" },
      { name: "description", content: "Acompanhe gastos, vendas e resultados das suas campanhas do Facebook Ads." },
      { property: "og:title", content: "Campanhas — Nebula Members" },
      { property: "og:description", content: "Acompanhe gastos, vendas e resultados das suas campanhas do Facebook Ads." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CampaignsPage,
});

function CampaignsPage() {
  const { user } = useAuth();
  const workspaceId = user?.id ?? "me";
  const qc = useQueryClient();
  const [level, setLevel] = useState<CampaignLevel>("campaign");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("any");
  const { period, from, to } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [adAccountIds, setAdAccountIds] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [campaignFilter, setCampaignFilter] = useState<string[]>([]);
  const [adSetFilter, setAdSetFilter] = useState<string[]>([]);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const range = useMemo(() => campaignPeriodRange(period, from, to), [period, from, to]);

  const accountsFn = useServerFn(listCampaignAccounts);
  const listFn = useServerFn(listCampaignRows);
  const resyncFn = useServerFn(triggerMetaResync);
  const getPrefFn = useServerFn(getUserTablePreference);
  const savePrefFn = useServerFn(saveUserTablePreference);

  const { data: accounts, isPending: accountsPending } = useQuery({ queryKey: ["meta", user?.id, "campaign-accounts"], queryFn: () => accountsFn(), enabled: !!user, staleTime: 5 * 60_000 });
  const viewKey = `campaigns.${level}`;
  const { data: pref } = useQuery({ queryKey: ["table-pref", viewKey], queryFn: () => getPrefFn({ data: { viewKey } }), enabled: !!user });
  const visibleColumns = pref?.columns?.length ? pref.columns : DEFAULT_COLUMNS;
  const savePref = useMutation({
    mutationFn: (cols: string[]) => Promise.all(["account", "campaign", "adset", "ad"].map((l) => savePrefFn({ data: { viewKey: `campaigns.${l}`, columns: cols } }))),
    onMutate: (cols: string[]) => { ["account", "campaign", "adset", "ad"].forEach((l) => qc.setQueryData(["table-pref", `campaigns.${l}`], { columns: cols })); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["table-pref"] }),
  });

  const rowsQuery = useQuery({
    queryKey: ["campaign-rows", workspaceId, level, range.from, range.to, adAccountIds.join(","), status, search, campaignFilter.join(","), adSetFilter.join(",")],
    queryFn: () => listFn({ data: { workspaceId, level, from: range.from, to: range.to, tzOffset: new Date().getTimezoneOffset(), adAccountIds: adAccountIds.length ? adAccountIds : undefined, status, search: search || undefined, campaignIds: campaignFilter.length ? campaignFilter : undefined, adSetIds: adSetFilter.length ? adSetFilter : undefined } }),
    enabled: !!user && (accounts?.length ?? 0) > 0, staleTime: 60_000,
  });

  const resync = useMutation({
    mutationFn: () => resyncFn({ data: { workspaceId } }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["campaign-rows", workspaceId] }); toast.success("Dados do Meta atualizados"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Falha ao sincronizar"),
  });

  const allRows = rowsQuery.data?.rows ?? [];
  const rows = period === "today" || period === "yesterday" ? allRows.filter((r) => (r.spend ?? 0) > 0 || (r.sales ?? 0) > 0) : allRows;
  const totals = rowsQuery.data?.totals ?? { sales: 0, spend: 0, revenue: 0, ic: 0, impressions: 0, clicks: 0, budget: 0, reach: 0, inline_link_clicks: 0, outbound_clicks: 0, unique_clicks: 0, landing_page_views: 0, add_to_cart: 0, purchases_meta: 0, leads: 0, complete_registration: 0, add_payment_info: 0, video_plays: 0, video_p25: 0, video_p50: 0, video_p75: 0, video_p95: 0, video_p100: 0, video_thruplay: 0, sales_pending: 0, sales_refunded: 0, sales_rejected: 0, sales_incomplete: 0, sales_total: 0, revenue_pending: 0, revenue_refunded: 0, revenue_gross: 0 };
  const currency = rowsQuery.data?.displayCurrency ?? "BRL";
  const toggleSelected = (id: string) => setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = (all: boolean) => setSelected(all ? new Set(rows.map((r) => r.id)) : new Set());

  if (!accountsPending && !accounts?.length) return <div>
    <PageHeader icon={Megaphone} eyebrow="Ferramentas" title="Campanhas" badge={<BetaBadge />} subtitle="Gastos do Meta cruzados com as vendas reais da sua Stripe." />
    <EmptyState
      icon={Facebook}
      title="Conecte o Facebook para ver suas campanhas"
      text="Conecte um perfil do Facebook e ative pelo menos uma conta de anúncios para ver suas campanhas aqui."
      action={<Button asChild><Link to="/settings" search={{ tab: "integrations" } as never}>Conectar Facebook</Link></Button>}
    />
  </div>;

  const salesFromStripe = rowsQuery.data?.salesSource === "stripe";
  const revenueCurrency = (salesFromStripe ? rowsQuery.data?.salesCurrency : null)?.toUpperCase() ?? currency;
  const sameCurrency = revenueCurrency === currency;
  const coverage = rowsQuery.data?.coverage ?? { totalPaid: 0, attributed: 0, unattributed: 0, totalRevenue: 0 };
  const profit = totals.revenue - totals.spend;
  const margin = totals.revenue > 0 ? profit / totals.revenue : 0;

  return <div className="space-y-0">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <PageHeader icon={Megaphone} eyebrow="Ferramentas" title="Campanhas" badge={<BetaBadge />} subtitle="Gastos do Meta cruzados com as vendas reais da sua Stripe, pelos IDs da Meta nas UTMs (campanha, conjunto e anúncio)." className="!mb-0" />
      <div className="flex items-center gap-2">{salesFromStripe && <AttributionBadge totalPaid={coverage.totalPaid} attributed={coverage.attributed} />}
      <Button variant="outline" disabled={!rows.length} onClick={() => exportCsv(`campanhas-${level}-${range.from}_${range.to}.csv`, rows, [
        { header: "ID", value: (r) => r.id }, { header: "Nome", value: (r) => r.name ?? "" }, { header: "Nível", value: () => level }, { header: "Status", value: (r) => r.status ?? "" },
        { header: "Conta", value: (r) => r.account_name ?? "" }, { header: "Moeda", value: (r) => r.currency ?? "" },
        { header: "Gasto", value: (r) => r.spend.toFixed(2) }, { header: salesFromStripe ? "Faturamento (Stripe)" : "Faturamento (Pixel)", value: (r) => r.revenue.toFixed(2) }, { header: salesFromStripe ? "Vendas (Stripe)" : "Vendas (Pixel)", value: (r) => r.sales },
        { header: "Impressões", value: (r) => r.impressions }, { header: "Cliques", value: (r) => r.clicks }, { header: "IC", value: (r) => r.ic },
        { header: "ROAS", value: (r) => (r.spend ? r.revenue / r.spend : 0).toFixed(2) }, { header: "CPA", value: (r) => (r.sales ? r.spend / r.sales : 0).toFixed(2) },
        { header: "CTR", value: (r) => (r.impressions ? r.clicks / r.impressions : 0).toFixed(4) }, { header: "CPC", value: (r) => (r.clicks ? r.spend / r.clicks : 0).toFixed(2) }, { header: "CPM", value: (r) => (r.impressions ? (r.spend / r.impressions) * 1000 : 0).toFixed(2) },
      ])}><Download className="mr-1 h-4 w-4" />CSV</Button></div>
    </div>

    <Tabs value={level} onValueChange={(v) => {
      const next = v as CampaignLevel; const order: CampaignLevel[] = ["account", "campaign", "adset", "ad"];
      const cur = order.indexOf(level), nx = order.indexOf(next);
      if (nx > cur && selected.size > 0) { if (level === "campaign") { setCampaignFilter([...selected]); setAdSetFilter([]); } else if (level === "adset") setAdSetFilter([...selected]); }
      else if (nx <= cur) { if (next === "campaign" || next === "account") { setCampaignFilter([]); setAdSetFilter([]); } else if (next === "adset") setAdSetFilter([]); }
      setLevel(next); setSelected(new Set());
    }}>
      <TabsList className="mb-3 w-full justify-start overflow-x-auto sm:w-auto">
        <TabsTrigger value="account">Contas</TabsTrigger>
        <TabsTrigger value="campaign">Campanhas</TabsTrigger>
        <TabsTrigger value="adset">Conjuntos {campaignFilter.length > 0 && level === "adset" ? `(${campaignFilter.length})` : ""}</TabsTrigger>
        <TabsTrigger value="ad">Anúncios {(adSetFilter.length > 0 || campaignFilter.length > 0) && level === "ad" ? "(filtrado)" : ""}</TabsTrigger>
      </TabsList>
    </Tabs>
    {(campaignFilter.length > 0 || adSetFilter.length > 0) && (level === "adset" || level === "ad") && <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
      <span>Filtrado por {campaignFilter.length > 0 ? `${campaignFilter.length} campanha(s)` : ""}{campaignFilter.length > 0 && adSetFilter.length > 0 ? " · " : ""}{adSetFilter.length > 0 ? `${adSetFilter.length} conjunto(s)` : ""}</span>
      <button className="underline underline-offset-2 hover:no-underline" onClick={() => { setCampaignFilter([]); setAdSetFilter([]); }}>limpar filtro</button>
    </div>}

    <FiltersBar search={search} onSearch={setSearch} status={status} onStatus={setStatus}
      period={period} onPeriod={(p) => { try { localStorage.setItem("nebula_campaign_period", p); } catch {} void navigate({ search: (previous) => ({ ...previous, period: p }) }); }}
      from={range.from} to={range.to} onCustom={(from, to) => { void navigate({ search: { period: "custom", from, to } }); setSelected(new Set()); }}
      adAccountIds={adAccountIds} onAdAccountIds={setAdAccountIds} accounts={accounts ?? []}
      onRefresh={() => resync.mutate()} refreshing={resync.isPending || rowsQuery.isFetching}
      lastSyncAt={rowsQuery.data?.lastSyncAt ?? null} onOpenColumns={() => setColumnsOpen(true)} />

    {rowsQuery.data?.mixedCurrencies && <p className="mb-3 text-xs text-destructive">Algumas contas ficaram sem cotação e não foram convertidas; os totais misturam moedas. Filtre uma conta para comparar com precisão.</p>}
    {!!rowsQuery.data?.converted?.length && <p className="mb-3 text-xs text-muted-foreground">Gastos convertidos para {currency}: {rowsQuery.data.converted.map((c) => `1 ${c.from} = ${c.rate.toFixed(4)} ${c.to}`).join(" · ")} (cotação do dia, BCE).</p>}
    {rowsQuery.data?.warnings.map((w) => <p key={w} role="status" className="mb-2 text-xs text-destructive">{w}</p>)}
    {rowsQuery.isError && <p role="alert" className="mb-3 text-xs text-destructive">{rowsQuery.error.message}</p>}

    {level === "campaign" && !salesFromStripe && rowsQuery.data && <p className="mb-3 text-xs text-muted-foreground">Conecte sua Stripe em Configurações → Integrações para ver as vendas reais por campanha. Por enquanto, as vendas vêm do Pixel.</p>}
    {salesFromStripe && coverage.unattributed > 0 && <p className="mb-3 rounded-md border border-border bg-card/60 p-3 text-xs text-muted-foreground"><span className="font-semibold text-foreground">{coverage.unattributed} {coverage.unattributed === 1 ? "venda paga sem campanha" : "vendas pagas sem campanha"}</span> no período: as UTMs delas não têm o ID de nenhuma linha desta lista (nem o nome da campanha), então não entram no ROAS das linhas.</p>}
    {salesFromStripe && !sameCurrency && <p className="mb-3 text-xs text-muted-foreground">Gastos em {currency} e vendas em {revenueCurrency}: lucro, ROAS e CPA comparam moedas diferentes sem conversão.</p>}
    <Card className="mb-3"><CardContent className="flex flex-wrap items-center gap-6 p-4">
      <div><div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Lucro Bruto</div><div className={`mt-0.5 text-xl font-semibold tabular-nums ${profit > 0 ? "text-metric-positive" : profit < 0 ? "text-metric-negative" : ""}`}>{money(profit, currency)}</div></div>
      <div><div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Margem</div><div className={`mt-0.5 text-xl font-semibold tabular-nums ${margin > 0 ? "text-metric-positive" : margin < 0 ? "text-metric-negative" : ""}`}>{(margin * 100).toFixed(1)}%</div></div>
      <div><div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Gastos</div><div className="mt-0.5 text-xl font-semibold tabular-nums">{money(totals.spend, currency)}</div></div>
      <div><div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Faturamento ({salesFromStripe ? "Stripe" : "Pixel"})</div><div className={`mt-0.5 text-xl font-semibold tabular-nums ${totals.revenue > 0 ? "text-metric-positive" : ""}`}>{money(totals.revenue, revenueCurrency)}</div></div>
    </CardContent></Card>

    <CampaignsTable rows={rows} totals={totals} visibleColumns={visibleColumns} selected={selected} onToggleSelected={toggleSelected} onToggleAll={toggleAll} workspaceId={workspaceId} level={level} currency={currency} loading={rowsQuery.isPending || (rowsQuery.isFetching && !rowsQuery.data)} />
    <ColumnsModal open={columnsOpen} onOpenChange={setColumnsOpen} value={visibleColumns} onSave={(cols) => savePref.mutate(cols)} />
  </div>;
}
