import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowRight, Banknote, Clock3, RefreshCw, ShieldCheck, ShieldAlert, Undo2, Gavel, Radar, Wallet, Lock } from "lucide-react";
import { getStripeHealth } from "@/lib/stripe-connect.functions";
import { DISPUTE_SAFE, DISPUTE_WARN, NETWORK_LIMIT, finalBalances, simulatedRate, type HealthStatus, type Occurrence } from "@/lib/stripe-health";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

import { PageHeader, BetaBadge } from "@/components/members/PageHeader";
export const Route = createFileRoute("/_app/stripe-health")({
  component: StripeHealthPage,
  head: () => ({
    meta: [
      { title: "Stripe Health — Nebula Members" },
      { name: "description", content: "Acompanhe contestações, estornos, alertas de fraude e saques da sua Stripe." },
      { property: "og:title", content: "Stripe Health — Nebula Members" },
      { property: "og:description", content: "Acompanhe contestações, estornos, alertas de fraude e saques da sua Stripe." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const STATUS: Record<HealthStatus, { label: string; tone: string; stroke: string; hint: string; next: string }> = {
  EXCELLENT: { label: "Saudável", tone: "text-primary", stroke: "var(--primary)", hint: "Taxa de contestação dentro do padrão das bandeiras.", next: "Mantenha: responda toda contestação com comprovantes e deixe o nome na fatura fácil de reconhecer." },
  MONITORING: { label: "Em observação", tone: "text-warning", stroke: "var(--warning)", hint: "Taxa acima de 0,7%, mas com poucas contestações.", next: "Responda as contestações abertas e reembolse pedidos com reclamação antes que virem contestação." },
  WARNING: { label: "Atenção", tone: "text-warning", stroke: "var(--warning)", hint: "Taxa acima de 0,7% com volume relevante de contestações.", next: "Responda todas as contestações abertas com evidências, reembolse pedidos problemáticos e reveja a oferta com mais reclamações." },
  CRITICAL: { label: "Crítico", tone: "text-destructive", stroke: "var(--destructive)", hint: "Risco alto de bloqueio — aja agora.", next: "Priorize as contestações abertas hoje, reembolse quem reclamou e pause o que está gerando contestação até entender a causa." },
};

const KIND: Record<Occurrence["kind"], { label: string; icon: typeof Gavel }> = {
  dispute: { label: "Contestação", icon: Gavel },
  efw: { label: "Alerta de fraude", icon: Radar },
  refund: { label: "Reembolso", icon: Undo2 },
};

const PAYOUT: Record<string, { label: string; tone: string }> = {
  paid: { label: "Depositado", tone: "text-primary" },
  in_transit: { label: "A caminho", tone: "text-warning" },
  pending: { label: "Pendente", tone: "text-warning" },
  failed: { label: "Falhou", tone: "text-destructive" },
  canceled: { label: "Cancelado", tone: "text-destructive" },
};

const money = (v: number, cur: string) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: cur.toUpperCase(), maximumFractionDigits: 2 }).format(v);
const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}%`;
const date = (unix: number) => new Date(unix * 1000).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });

function StripeHealthPage() {
  const fetchHealth = useServerFn(getStripeHealth);
  const q = useQuery({
    queryKey: ["stripe-health"],
    queryFn: () => fetchHealth(),
    staleTime: 10 * 60_000,
    gcTime: 60 * 60_000,
    retry: false,
  });
  const d = q.data;

  return (
    <div className="dash sh mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        icon={ShieldCheck}
        eyebrow="Stripe"
        title="Saúde da conta"
        badge={<BetaBadge />}
        subtitle={
          d && d.connected && "syncedAt" in d && d.syncedAt
            ? `${d.accountName ?? "Sua conta"} · ${d.livemode ? "produção" : "teste"} · atualizado ${new Date(d.syncedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
            : "Contestações, estornos, alertas de fraude e saques em um só lugar."
        }
        actions={
          <button
            type="button"
            onClick={() => q.refetch()}
            disabled={q.isFetching}
            className="sh-refresh"
          >
            <RefreshCw className={cn("h-4 w-4", q.isFetching && "animate-spin")} />
            <span className="hidden sm:inline">Atualizar</span>
          </button>
        }
      />

      {q.isLoading ? <Skeletons /> : q.isError ? (
        <Notice icon={AlertTriangle} title="Não foi possível carregar" text={(q.error as Error).message} />
      ) : !d || !d.connected ? (
        <Notice icon={Lock} title="Conecte sua Stripe" text="Use a mesma chave restrita de leitura do Dashboard para ver a saúde da sua conta.">
          <Link to="/settings" search={{ tab: "integrations" } as never} className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90">
            Conectar Stripe <ArrowRight className="h-4 w-4" />
          </Link>
        </Notice>
      ) : "invalidKey" in d ? (
        <Notice icon={AlertTriangle} title="A Stripe recusou sua chave" text="Gere uma nova chave restrita e conecte de novo.">
          <Link to="/settings" search={{ tab: "integrations" } as never} className="mt-4 inline-flex text-sm text-primary hover:underline">Conectar de novo</Link>
        </Notice>
      ) : (
        <HealthView data={d} />
      )}
    </div>
  );
}

type Loaded = Extract<Awaited<ReturnType<typeof getStripeHealth>>, { health: unknown }>;

function HealthView({ data }: { data: Loaded }) {
  const h = data.health;
  const st = STATUS[h.status];
  const cur = h.currency;
  const pendingPayouts = (data.payouts ?? []).filter((p) => p.status === "in_transit" || p.status === "pending");
  const payoutCurrencies = [...new Set(pendingPayouts.map((p) => p.currency))];
  const pendingPayoutValue = payoutCurrencies.map((currency) => money(
    pendingPayouts.filter((p) => p.currency === currency).reduce((total, p) => total + p.amount, 0), currency,
  )).join(" · ");
  const balanceValue = (field: "available" | "pending") => data.balance.map((b) => money(b[field], b.currency)).join(" · ") || "—";
  const finalBalance = finalBalances(data.balance, data.payouts);

  return (
    <>
      {data.missing.length > 0 && (
        <div className="dash-card flex items-start gap-3 p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <p className="min-w-0 text-muted-foreground">
            Sua chave não tem leitura em <span className="text-foreground">{data.missing.join(", ")}</span>. Ative “Leitura” nessas permissões da chave restrita para completar o painel.
          </p>
        </div>
      )}

      {h.account && (!h.account.payoutsEnabled || !h.account.chargesEnabled || h.account.requirementsDue > 0) && (
        <div className="dash-card flex items-start gap-3 border-destructive/40 p-4 text-sm">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <p className="min-w-0">
            {!h.account.payoutsEnabled ? "Saques desativados pela Stripe. " : ""}
            {!h.account.chargesEnabled ? "Cobranças desativadas. " : ""}
            {h.account.requirementsDue > 0 ? `${h.account.requirementsDue} pendência(s) de cadastro na Stripe.` : ""}
          </p>
        </div>
      )}

      <section className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div className="dash-card shx-hero flex flex-col items-center gap-6 p-6 sm:flex-row" data-status={h.status} style={{ ["--st" as string]: st.stroke }}>
          <RiskRing rate={h.disputeRate} stroke={st.stroke} />
          <div className="min-w-0 space-y-2 text-center sm:text-left">
            <div className={cn("inline-flex items-center gap-2 text-sm font-medium", st.tone)}>
              {h.status === "EXCELLENT" ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
              {st.label}
            </div>
            <p className="text-sm text-muted-foreground">{st.hint}</p>
            <p className="text-sm">
              <span className="font-semibold">{h.disputesCount}</span> contestações em <span className="font-semibold">{h.salesCount}</span> vendas este mês
            </p>
            {h.salesToSafe > 0 && (
              <p className="text-xs text-muted-foreground">Faltam ~{h.salesToSafe} vendas sem contestação para voltar abaixo de 0,7%.</p>
            )}
            <p className="sh-next"><span className="font-semibold text-foreground">Próximo passo:</span> {st.next}</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0 sm:col-span-2">
            <Stat icon={Wallet} label="Saldo final" value={finalBalance?.map((b) => money(b.amount, b.currency)).join(" · ") || "—"} sub={finalBalance ? "pendente + a caminho do banco + disponível" : "sem leitura completa de saldo e saques"} tone={finalBalance?.some((b) => b.amount < 0) ? "text-destructive" : "text-primary"} />
          </div>
          <Stat icon={Wallet} label="Disponível na Stripe" value={balanceValue("available")} sub={data.balance.length ? "saldo liberado para saque" : "sem leitura de saldo"} />
          <Stat icon={Clock3} label="Saldo pendente" value={balanceValue("pending")} sub={data.balance.length ? "aguardando liberação na Stripe" : "sem leitura de saldo"} tone="text-primary" />
          <Stat icon={Banknote} label="A caminho do banco" value={data.payouts == null ? "—" : pendingPayoutValue || "Nenhum"} sub={data.payouts == null ? "sem leitura de saques" : pendingPayouts.length ? `${pendingPayouts.length} saque(s) aguardando depósito` : "nenhum saque pendente"} />
          <Stat icon={Gavel} label="Em aberto" value={String(h.openDisputes)} sub={h.openDisputes ? `${money(h.openVolume, cur)} contestados` : "nenhuma contestação aberta"} tone={h.openDisputes ? "text-warning" : undefined} />
          <Stat icon={Undo2} label="Estornos do mês" value={pct(h.refundRate)} sub={`${h.refundsCount} · ${money(h.refundVolume, cur)}`} tone={h.refundStatus === "EXCELLENT" ? undefined : "text-warning"} />
          <Stat icon={Radar} label="Blindagem Radar" value={h.shieldRate == null ? "—" : pct(h.shieldRate)} sub={h.efwTotal ? `${h.shielded} de ${h.efwTotal} alertas sem disputa` : "nenhum alerta de fraude"} />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="dash-card space-y-5 p-6">
          <h2 className="sh-h2">Limites das bandeiras</h2>
          <Bar label="Contestações no mês" value={`${h.disputesCount} / ${NETWORK_LIMIT}`} ratio={h.disputesCount / NETWORK_LIMIT} marks={[0.5, 0.8]} />
          <Bar label="Taxa de contestação" value={pct(h.disputeRate)} ratio={h.disputeRate / 2} marks={[DISPUTE_SAFE / 2, DISPUTE_WARN / 2]} />
          <p className="text-xs text-muted-foreground">Marcas em 0,70% (seguro) e 0,90% (limite das bandeiras). Restam {h.disputesLeft} contestações até o teto mensal.</p>
        </div>
        <Simulator disputes={h.disputesCount} sales={h.salesCount} />
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Occurrences items={h.occurrences} />

        <div className="dash-card p-6">
          <h2 className="sh-h2 mb-4"><Banknote className="h-4 w-4 text-primary" /> Saques (90 dias)</h2>
          {data.payouts == null ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Sem leitura de saques nesta chave.</p>
          ) : data.payouts.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Nenhum saque no período.</p>
          ) : (
            <>
              {pendingPayouts.length > 0 && (
                <p className="mb-3 text-xs text-muted-foreground">
                  {pendingPayouts.length} aguardando depósito · {pendingPayoutValue}
                </p>
              )}
              <ul className="divide-y divide-border">
                {data.payouts.slice(0, 10).map((p) => {
                  const s = PAYOUT[p.status] ?? { label: p.status, tone: "text-muted-foreground" };
                  return (
                    <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <div className="tabular-nums">{money(p.amount, p.currency)}</div>
                        <div className="text-xs text-muted-foreground">chega {date(p.arrival)}</div>
                      </div>
                      <span className={cn("text-xs font-medium", s.tone)}>{s.label}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </section>
    </>
  );
}

type Kind = Occurrence["kind"] | "all";

function Occurrences({ items }: { items: Occurrence[] }) {
  const [kind, setKind] = useState<Kind>("all");
  const [all, setAll] = useState(false);
  const counts = useMemo(() => {
    const c: Record<Kind, number> = { all: items.length, dispute: 0, efw: 0, refund: 0 };
    items.forEach((o) => { c[o.kind]++; });
    return c;
  }, [items]);
  const list = kind === "all" ? items : items.filter((o) => o.kind === kind);
  const shown = all ? list : list.slice(0, 12);
  const chips: { value: Kind; label: string }[] = [
    { value: "all", label: "Todas" },
    { value: "dispute", label: "Contestações" },
    { value: "efw", label: "Alertas" },
    { value: "refund", label: "Reembolsos" },
  ];
  return (
    <div className="dash-card p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="sh-h2">Ocorrências recentes</h2>
        {items.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar ocorrências">
            {chips.filter((c) => c.value === "all" || counts[c.value] > 0).map((c) => (
              <button key={c.value} type="button" className="sh-chip" aria-pressed={kind === c.value} onClick={() => { setKind(c.value); setAll(false); }}>
                {c.label} <span className="tabular-nums opacity-70">{counts[c.value]}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {items.length === 0 ? (
        <div className="py-8 text-center">
          <ShieldCheck className="mx-auto h-7 w-7 text-primary" />
          <p className="mt-2 text-sm text-muted-foreground">Nenhuma contestação, alerta ou reembolso no período.</p>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-border/60">
            {shown.map((o) => {
              const k = KIND[o.kind];
              return (
                <li key={`${o.kind}-${o.id}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-sm">
                  <span className="sh-kind" data-kind={o.kind}><k.icon className="h-4 w-4" /></span>
                  <div className="min-w-0">
                    <div className="truncate">{k.label}{o.reason ? <span className="text-muted-foreground"> · {o.reason.replace(/_/g, " ")}</span> : null}</div>
                    <div className="text-xs text-muted-foreground">{date(o.created)} · {o.status.replace(/_/g, " ")}</div>
                  </div>
                  <span className="shrink-0 font-medium tabular-nums">{o.amount ? money(o.amount, o.currency) : "—"}</span>
                </li>
              );
            })}
          </ul>
          {list.length > 12 && (
            <button type="button" onClick={() => setAll(!all)} className="sh-more">
              {all ? "Mostrar menos" : `Ver todas as ${list.length}`}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function RiskRing({ rate, stroke }: { rate: number; stroke: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const ratio = Math.min(1, rate / 2); // anel cheio = 2%
  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--border)" strokeWidth="8" />
        <circle className="health-ring" cx="60" cy="60" r={r} fill="none" stroke={stroke} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - ratio)} style={{ filter: `drop-shadow(0 0 6px ${stroke})` }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tabular-nums">{pct(rate)}</span>
        <span className="text-[11px] text-muted-foreground">contestação</span>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub, tone }: { icon: typeof Gavel; label: string; value: string; sub: string; tone?: string | undefined }) {
  return (
    <div className="dash-card dash-card-hover min-w-0 p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5" />{label}</div>
      <div className={cn("mt-2 break-words text-xl font-semibold tabular-nums", tone)}>{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{sub}</div>
    </div>
  );
}

function Bar({ label, value, ratio, marks }: { label: string; value: string; ratio: number; marks: number[] }) {
  const w = Math.min(1, Math.max(0, ratio));
  const tone = w >= (marks[1] ?? 1) ? "bg-destructive" : w >= (marks[0] ?? 1) ? "bg-warning" : "bg-primary";
  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm"><span className="text-muted-foreground">{label}</span><span className="tabular-nums">{value}</span></div>
      <div className="health-bar relative h-2 rounded-full bg-muted">
        <span className={cn("absolute inset-y-0 left-0 rounded-full", tone)} style={{ width: `${w * 100}%` }} />
        {marks.map((m) => <i key={m} className="absolute -top-1 h-4 w-px bg-foreground/40" style={{ left: `${m * 100}%` }} />)}
      </div>
    </div>
  );
}

function Simulator({ disputes, sales }: { disputes: number; sales: number }) {
  const [extra, setExtra] = useState(0);
  const max = Math.max(200, sales * 2);
  const rate = useMemo(() => simulatedRate(disputes, sales, extra), [disputes, sales, extra]);
  const tone = rate >= DISPUTE_WARN ? "text-destructive" : rate >= DISPUTE_SAFE ? "text-warning" : "text-primary";
  return (
    <div className="dash-card space-y-5 p-6">
      <h2 className="sh-h2">Simulador de diluição</h2>
      <p className="text-xs text-muted-foreground">Quantas vendas limpas a mais você precisa para diluir as contestações deste mês.</p>
      <div className="flex items-baseline justify-between">
        <span className="text-sm">+<span className="font-semibold tabular-nums">{extra}</span> vendas</span>
        <span className={cn("text-2xl font-semibold tabular-nums", tone)}>{pct(rate)}</span>
      </div>
      <Slider value={[extra]} min={0} max={max} step={1} onValueChange={(v) => setExtra(v[0] ?? 0)} aria-label="Vendas adicionais" />
    </div>
  );
}

function Notice({ icon: Icon, title, text, children }: { icon: typeof Gavel; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="dash-card flex flex-col items-center p-10 text-center">
      <Icon className="h-8 w-8 text-primary" />
      <h2 className="mt-3 text-lg font-semibold">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{text}</p>
      {children}
    </div>
  );
}

function Skeletons() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2"><div className="dash-skel h-48 rounded-2xl" /><div className="dash-skel h-48 rounded-2xl" /></div>
      <div className="grid gap-4 lg:grid-cols-2"><div className="dash-skel h-40 rounded-2xl" /><div className="dash-skel h-40 rounded-2xl" /></div>
    </div>
  );
}
