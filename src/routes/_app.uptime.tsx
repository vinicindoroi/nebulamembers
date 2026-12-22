import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Plus, Trash2, RefreshCw, Pencil, HeartPulse, Globe, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BetaBadge, EmptyState, PageHeader } from "@/components/members/PageHeader";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { agoLabel, intervalLabel, pctLabel, siteState, sortSites, uptimeSummary, type SiteState } from "@/lib/uptime-ui";

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
import {
  listMonitoredSites, addMonitoredSite, removeMonitoredSite, toggleMonitoredSite, getUptimeStats, checkSiteNow,
  updateMonitoredSite,
} from "@/lib/uptime.functions";

const INTERVALS = [
  { v: 60, label: "1 minuto" },
  { v: 300, label: "5 minutos" },
  { v: 900, label: "15 minutos" },
  { v: 1800, label: "30 minutos" },
  { v: 3600, label: "1 hora" },
  { v: 86400, label: "24 horas" },
  { v: 172800, label: "48 horas" },
];

export const Route = createFileRoute("/_app/uptime")({
  component: UptimePage,
  head: () => ({
    meta: [
      { title: "Uptime — Nebula" },
      { property: "og:title", content: "Uptime — Nebula" },
      { property: "og:description", content: "Monitore se seus domínios estão no ar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "description", content: "Monitore se seus domínios estão no ar, com verificação a cada 5 minutos." },
    ],
  }),
});

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-center">
      <div className="text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-sm font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function UptimePage() {
  const { user } = useAuth();
  const workspaceId = user?.id ?? "";
  const qc = useQueryClient();
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");

  const listSites = useServerFn(listMonitoredSites);
  const fetchStats = useServerFn(getUptimeStats);
  const addSite = useServerFn(addMonitoredSite);
  const removeSite = useServerFn(removeMonitoredSite);
  const toggleSite = useServerFn(toggleMonitoredSite);

  const { data: sites, isLoading } = useQuery({
    queryKey: ["uptime-sites", workspaceId],
    queryFn: () => listSites({ data: { workspaceId } }),
    enabled: !!workspaceId,
  });
  const { data: stats } = useQuery({
    queryKey: ["uptime-stats", workspaceId],
    queryFn: () => fetchStats({ data: { workspaceId } }),
    enabled: !!workspaceId,
    refetchInterval: 30000,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["uptime-sites", workspaceId] });
    qc.invalidateQueries({ queryKey: ["uptime-stats", workspaceId] });
  };

  const addMut = useMutation({
    mutationFn: () => addSite({ data: { workspaceId, url, label: label || undefined } }),
    onSuccess: () => { setUrl(""); setLabel(""); invalidate(); toast.success("Domínio adicionado — primeira verificação feita agora."); },
    onError: (e) => toast.error(errMsg(e, "Erro ao adicionar")),
  });

  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const removeMut = useMutation({
    mutationFn: (siteId: string) => removeSite({ data: { siteId } }),
    onSuccess: () => { invalidate(); toast.success("Domínio removido do monitoramento."); },
    onError: (e) => toast.error(errMsg(e, "Erro ao remover")),
  });
  const toggleMut = useMutation({
    mutationFn: (v: { siteId: string; active: boolean }) => toggleSite({ data: v }),
    onSuccess: invalidate,
  });
  const checkNowFn = useServerFn(checkSiteNow);
  const checkMut = useMutation({
    mutationFn: (siteId: string) => checkNowFn({ data: { siteId } }),
    onSuccess: (r) => { invalidate(); if (r.ok) toast.success("Domínio no ar"); else toast.error("Domínio FORA DO AR"); },
    onError: (e) => toast.error(errMsg(e, "Erro ao verificar")),
  });

  const updateSite = useServerFn(updateMonitoredSite);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState({
    url: "", label: "", check_interval_seconds: 300, notify_email: false, notify_push: true,
  });
  const openEdit = (site: any) => {
    setEditing(site);
    setForm({
      url: site.url,
      label: site.label ?? "",
      check_interval_seconds: site.check_interval_seconds ?? 300,
      notify_email: !!site.notify_email,
      notify_push: site.notify_push !== false,
    });
  };
  const editMut = useMutation({
    mutationFn: () => updateSite({ data: { siteId: editing.id, ...form, label: form.label || undefined } }),
    onSuccess: () => { setEditing(null); invalidate(); toast.success("Domínio atualizado."); },
    onError: (e) => toast.error(errMsg(e, "Erro ao salvar")),
  });

  const rows = useMemo(() => {
    const list = (sites ?? []).map((site: any) => {
      const st = stats?.[site.id];
      return { site, st, state: siteState(site.active, st?.last?.ok) as SiteState };
    });
    return sortSites(list, (r) => r.state);
  }, [sites, stats]);
  const summary = useMemo(() => uptimeSummary(rows.map((r) => ({ state: r.state, uptime24h: r.st?.uptime24h }))), [rows]);
  const checkingId = checkMut.isPending ? (checkMut.variables as string | undefined) : undefined;
  const submit = (e: FormEvent) => { e.preventDefault(); if (url.trim() && !addMut.isPending) addMut.mutate(); };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader icon={HeartPulse} eyebrow="Ferramentas" title="Uptime" badge={<BetaBadge />} subtitle="Verificamos seus domínios no intervalo que você escolher e guardamos 7 dias de histórico." />

      {rows.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="nb-tile">
            <p className="nb-eyebrow">Monitorados</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums">{summary.total}</p>
            <p className="mt-1 text-xs text-muted-foreground">{summary.paused ? `${summary.paused} pausado(s)` : "todos ativos"}</p>
          </div>
          <div className="nb-tile">
            <p className="nb-eyebrow">No ar</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-emerald-400">{summary.up}</p>
            <p className="mt-1 text-xs text-muted-foreground">na última verificação</p>
          </div>
          <div className={cn("nb-tile", summary.down > 0 && "up-tile-down")}>
            <p className="nb-eyebrow">Fora do ar</p>
            <p className={cn("mt-1.5 text-2xl font-semibold tabular-nums", summary.down > 0 && "text-red-400")}>{summary.down}</p>
            <p className="mt-1 text-xs text-muted-foreground">{summary.down ? "precisam de atenção" : "nenhum problema"}</p>
          </div>
          <div className="nb-tile nb-tile-accent">
            <p className="nb-eyebrow">Uptime médio 24h</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums">{pctLabel(summary.avg24h)}</p>
            <p className="mt-1 text-xs text-muted-foreground">entre os domínios medidos</p>
          </div>
        </div>
      )}

      <form onSubmit={submit} className="up-add">
        <label className="up-field flex-1">
          <Globe className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input placeholder="minhaoferta.com.br" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Domínio ou URL" />
        </label>
        <label className="up-field sm:w-56">
          <input placeholder="Apelido (opcional)" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Apelido" />
        </label>
        <Button type="submit" disabled={!url.trim() || addMut.isPending} className="h-11">
          {addMut.isPending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Monitorar
        </Button>
      </form>

      {isLoading && (
        <div className="space-y-3" aria-hidden>{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-foreground/[0.05]" />)}</div>
      )}
      {!isLoading && !sites?.length && (
        <EmptyState icon={HeartPulse} title="Nenhum domínio monitorado ainda" text="Adicione o primeiro domínio acima para começar a receber o histórico de disponibilidade." />
      )}

      <div className="space-y-3">
        {rows.map(({ site, st: s, state }) => {
          const recent: any[] = s?.recent ?? [];
          const total = 48;
          const empty = Math.max(0, total - recent.length);
          const pct = recent.length ? (recent.filter((r: any) => r.ok).length / recent.length) * 100 : null;
          const name = site.label || site.url;
          return (
            <article key={site.id} className="up-site" data-state={state}>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="up-dot" data-state={state} aria-hidden />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span data-sensitive className="truncate font-semibold">{name}</span>
                      <span className="up-badge" data-state={state}>
                        {state === "up" ? "No ar" : state === "down" ? "Fora do ar" : state === "paused" ? "Pausado" : "Aguardando"}
                      </span>
                    </div>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 truncate text-xs text-muted-foreground">
                      <a href={/^https?:/i.test(site.url) ? site.url : `https://${site.url}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-primary">
                        {site.url} <ExternalLink className="h-3 w-3" />
                      </a>
                      {s?.last?.status_code ? <span>· HTTP {s.last.status_code}</span> : null}
                      {s?.last?.error ? <span className="text-red-400">· {s.last.error}</span> : null}
                      {s?.last?.checked_at ? <span>· verificado {agoLabel(s.last.checked_at)}</span> : null}
                      <span>· {intervalLabel(site.check_interval_seconds)}</span>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex gap-5 text-xs">
                    <Metric label="24h" value={pctLabel(s?.uptime24h)} />
                    <Metric label="7 dias" value={pctLabel(s?.uptime7d)} />
                    <Metric label="Resposta" value={s?.avgMs24h != null ? `${s.avgMs24h} ms` : "—"} />
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" title="Verificar agora" aria-label={`Verificar ${name} agora`} disabled={checkingId === site.id} onClick={() => checkMut.mutate(site.id)}>
                      <RefreshCw className={cn("h-4 w-4", checkingId === site.id && "animate-spin")} />
                    </Button>
                    <Button variant="ghost" size="icon" title="Editar" aria-label={`Editar ${name}`} onClick={() => openEdit(site)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Switch
                      checked={site.active}
                      onCheckedChange={(active) => toggleMut.mutate({ siteId: site.id, active })}
                      aria-label={site.active ? `Pausar ${name}` : `Retomar ${name}`}
                      className="mx-1"
                    />
                    <Button variant="ghost" size="icon" title="Remover" aria-label={`Remover ${name}`} onClick={() => setRemoving({ id: site.id, name })} className="hover:text-red-400">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <div className="up-bars" role="img" aria-label={`Últimas ${recent.length} verificações: ${pct != null ? pctLabel(pct) : "sem dados"} no ar`}>
                  {Array.from({ length: empty }).map((_, i) => <span key={`e${i}`} data-ok="none" />)}
                  {recent.map((r: any, i: number) => (
                    <span key={i} data-ok={r.ok ? "1" : "0"} title={`${new Date(r.at).toLocaleString("pt-BR")} — ${r.ok ? "no ar" : "fora do ar"}`} />
                  ))}
                </div>
                <span className="w-14 shrink-0 text-right text-xs font-medium tabular-nums text-muted-foreground">{pctLabel(pct)}</span>
              </div>
            </article>
          );
        })}
      </div>

      <ConfirmDialog
        open={!!removing}
        title={`Parar de monitorar ${removing?.name ?? ""}?`}
        description="O histórico desse domínio deixa de aparecer aqui."
        confirmLabel="Remover"
        cancelLabel="Manter"
        onConfirm={() => { if (removing) removeMut.mutate(removing.id); setRemoving(null); }}
        onCancel={() => setRemoving(null)}
      />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar domínio</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Domínio ou URL</label>
              <Input value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Tag / apelido</label>
              <Input
                placeholder="OFFER 1 — VERDINHA"
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">Intervalo de monitoramento</label>
              <Select
                value={String(form.check_interval_seconds)}
                onValueChange={(v) => setForm((f) => ({ ...f, check_interval_seconds: Number(v) }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {INTERVALS.map((i) => (
                    <SelectItem key={i.v} value={String(i.v)}>{i.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <div className="text-sm font-medium">Avisar no celular</div>
                <div className="text-xs text-muted-foreground">Notificação push se o domínio cair ou voltar.</div>
              </div>
              <Switch
                checked={form.notify_push}
                onCheckedChange={(v) => setForm((f) => ({ ...f, notify_push: v }))}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <div className="text-sm font-medium">Avisar por e-mail</div>
                <div className="text-xs text-muted-foreground">Requer domínio de envio configurado.</div>
              </div>
              <Switch
                checked={form.notify_email}
                onCheckedChange={(v) => setForm((f) => ({ ...f, notify_email: v }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button disabled={!form.url.trim() || editMut.isPending} onClick={() => editMut.mutate()}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
