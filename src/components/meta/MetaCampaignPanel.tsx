import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Facebook, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Link } from "@tanstack/react-router";
import { PeriodPill, SectionHead } from "@/components/dashboard/DashUI";
import { useMetaConnection } from "@/hooks/use-meta-connection";
import { getMetaCampaigns } from "@/lib/meta.functions";
import { META_PERIODS, type MetaPeriod } from "@/lib/meta/core";

const STATUS: Record<string, string> = { ACTIVE: "Ativa", PAUSED: "Pausada", CAMPAIGN_PAUSED: "Pausada", IN_PROCESS: "Em análise", WITH_ISSUES: "Com pendências", DISAPPROVED: "Reprovada" };
export function MetaCampaignPanel({ period: extPeriod, onPeriodChange }: { period?: MetaPeriod; onPeriodChange?: (p: MetaPeriod) => void } = {}) {
  const { connection, userId } = useMetaConnection();
  const [selectedAccount, setAccount] = useState("");
  const [innerPeriod, _setInnerPeriod] = useState<MetaPeriod>(() => {
    try { const v = localStorage.getItem("nebula_meta_period"); if (v === "today" || v === "7" || v === "30" || v === "90") return v === "today" ? v : Number(v) as 7 | 30 | 90; } catch {}
    return 30;
  });
  const period = extPeriod ?? innerPeriod;
  const setPeriod = (p: MetaPeriod) => { _setInnerPeriod(p); onPeriodChange?.(p); try { localStorage.setItem("nebula_meta_period", String(p)); } catch {} };
  const getCampaigns = useServerFn(getMetaCampaigns);
  const accounts = connection.data?.accounts ?? [];
  const accountId = accounts.find((account) => account.id === selectedAccount)?.id ?? accounts[0]?.id ?? "";
  const query = useQuery({ queryKey: ["meta", userId, "campaigns", accountId, period], queryFn: () => getCampaigns({ data: { accountId, period } }), enabled: !!userId && !!accountId, staleTime: 15 * 60_000, gcTime: 60 * 60_000, retry: false });
  const report = query.data;
  const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: report?.account.currency ?? "BRL" }).format(value);
  const totals = report?.campaigns.reduce((sum, campaign) => ({ spend: sum.spend + campaign.spend, impressions: sum.impressions + campaign.impressions, clicks: sum.clicks + campaign.linkClicks }), { spend: 0, impressions: 0, clicks: 0 });
  return <section aria-label="Campanhas Meta" className="nb-panel p-5 sm:p-7 space-y-6">
    <SectionHead
      icon={Facebook}
      eyebrow="Meta Ads"
      title="Campanhas Meta"
      subtitle="Facebook · Instagram"
      actions={accounts.length > 0 ? <>
        <Select value={accountId} onValueChange={setAccount}><SelectTrigger aria-label="Conta de anúncios" className="nb-select w-52 max-w-full"><SelectValue data-sensitive /></SelectTrigger><SelectContent>{accounts.map((account) => <SelectItem data-sensitive key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent></Select>
        <PeriodPill label="Período das campanhas" options={META_PERIODS.map((value) => ({ value, label: value === "today" ? "Hoje" : `${value}d` }))} value={period} onChange={setPeriod} />
        <Button size="icon" variant="ghost" title="Atualizar campanhas" aria-label="Atualizar campanhas" disabled={query.isFetching} onClick={() => query.refetch()}><RefreshCw className={query.isFetching ? "animate-spin" : ""} /></Button>
      </> : undefined}
    />
    {!accountId ? <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card/60 p-4">
      <div className="min-w-0">
        <p className="text-sm font-medium">{connection.isPending ? "Consultando sua conexão…" : connection.data?.connected ? "Nenhuma conta de anúncio ativa" : "Veja suas campanhas aqui"}</p>
        <p className="text-xs text-muted-foreground">{connection.data?.connected ? "Ative uma conta de anúncio ou revise a conexão nas Configurações." : "Conecte o seu próprio app Meta nas Configurações, com passo a passo."}</p>
      </div>
      <Button asChild size="sm"><Link to="/settings" search={{ tab: "integrations" } as never}>{connection.data?.connected ? "Abrir integrações" : "Conectar meu app"}</Link></Button>
    </div> : <>
      {query.isError && <><div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-destructive"><span>{query.error.message}</span><Button size="sm" variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button></div></>}
      {query.isPending && <div className="space-y-5" aria-busy="true">
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Buscando campanhas na Meta…</div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => <div key={i} className="border-l border-border pl-4"><div className="h-3 w-16 rounded animate-pulse bg-muted" /><div className="h-5 w-20 rounded animate-pulse bg-muted mt-2" /></div>)}
        </div>
        <div className="space-y-1">{[1, 2, 3].map((i) => <div key={i} className="h-10 w-full rounded animate-pulse bg-muted/60" />)}</div>
      </div>}
      {report && totals && <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[{ label: "Investimento", value: money(totals.spend) }, { label: "Impressões", value: totals.impressions.toLocaleString("pt-BR") }, { label: "Cliques no link", value: totals.clicks.toLocaleString("pt-BR") }, { label: "Campanhas", value: report.campaigns.length.toLocaleString("pt-BR") }].map((metric) => <div key={metric.label} className="nb-tile min-w-0"><p className="text-xs text-muted-foreground">{metric.label}</p><p className="text-xl font-semibold tabular-nums tracking-tight mt-2 break-words">{report.partial ? "≈ " : ""}{metric.value}</p></div>)}
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>{report.range.since.split("-").reverse().join("/")} – {report.range.until.split("-").reverse().join("/")} · {report.account.timezone_name}</span><span>Atualizado às {new Date(report.fetchedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span></div>
        {report.partial && <p role="status" className="text-xs text-muted-foreground">Relatório parcial; os totais não incluem todas as campanhas.</p>}
        {report.warning && <p role="status" className="text-xs text-muted-foreground">{report.warning}{report.retryAt ? ` · Nova consulta após ${new Date(report.retryAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.` : ""}</p>}
        {connection.data?.profiles.some((p) => p.partial) && <p role="status" className="text-xs text-muted-foreground">Lista de contas parcial.</p>}
        {report.campaigns.length === 0 ? <p className="py-6 text-sm text-muted-foreground">Nenhuma campanha encontrada nesta conta.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead className="text-xs text-muted-foreground"><tr className="border-b border-border">{["Campanha", "Status", "Investimento", "Cliques no link", "CTR do link", "Compras Meta", "ROAS Meta"].map((label, index) => <th key={label} className={`py-3 font-medium ${index < 2 ? "text-left" : "text-right"} pr-3`}>{label}</th>)}</tr></thead><tbody>{report.campaigns.map((campaign) => <tr key={campaign.id} className="border-b border-border/50"><td className="py-3 pr-4 max-w-64"><p data-sensitive className="truncate" title={campaign.name}>{campaign.name}</p><p className="text-xs text-muted-foreground">{campaign.objective}</p></td><td className="pr-3 text-xs"><span className={campaign.status === "ACTIVE" ? "text-primary" : "text-muted-foreground"}>{STATUS[campaign.status] ?? campaign.status}</span></td><td className="text-right pr-3 tabular-nums">{campaign.metricsAvailable ? money(campaign.spend) : "—"}</td><td className="text-right pr-3 tabular-nums">{campaign.metricsAvailable ? campaign.linkClicks.toLocaleString("pt-BR") : "—"}</td><td className="text-right pr-3 tabular-nums">{campaign.metricsAvailable ? `${campaign.ctr.toFixed(2)}%` : "—"}</td><td className="text-right pr-3 tabular-nums">{campaign.purchases ?? "—"}</td><td className="text-right pr-3 tabular-nums">{campaign.roas === null ? "—" : `${campaign.roas.toFixed(2)}×`}</td></tr>)}</tbody></table></div>}
      </>}
    </>}
  </section>;
}