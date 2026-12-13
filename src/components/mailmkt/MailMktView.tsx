import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  LayoutDashboard,
  Mail,
  Play,
  Plus,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Workflow,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FLOW_TEMPLATES,
  TRIGGER_LABELS,
  type FlowTemplate,
  type MailFlowRecord,
} from "@/lib/mailmkt/core";
import {
  clearMailMktLogs,
  deleteMailMktFlow,
  getMailMktState,
  processMyDueEnrollments,
  saveMailMktConfig,
  sendTestEmailFn,
  testResendConnectionFn,
  toggleMailMktFlow,
  triggerMailMktFlowManual,
  upsertMailMktFlow,
} from "@/lib/mailmkt.functions";
import { MailFlowCanvas } from "./MailFlowCanvas";
import { MailFlowTestDialog } from "./MailFlowTestDialog";
import { MailResendPanel } from "./MailResendPanel";
import { MailLogsPanel } from "./MailLogsPanel";
import { MailPromptPanel } from "./MailPromptPanel";
import { PageHeader } from "@/components/members/PageHeader";
import { PageSkeleton } from "@/components/members/PageSkeleton";

type SubTab = "overview" | "flows" | "deliveries" | "resend" | "prompt";

const formatDateShort = (iso?: string) =>
  iso
    ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso))
    : "—";

export function MailMktView() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const getStateFn = useServerFn(getMailMktState);
  const saveConfigFn = useServerFn(saveMailMktConfig);
  const testResendFn = useServerFn(testResendConnectionFn);
  const sendTestFn = useServerFn(sendTestEmailFn);
  const upsertFlowFn = useServerFn(upsertMailMktFlow);
  const toggleFlowFn = useServerFn(toggleMailMktFlow);
  const deleteFlowFn = useServerFn(deleteMailMktFlow);
  const triggerManualFn = useServerFn(triggerMailMktFlowManual);
  const processDueFn = useServerFn(processMyDueEnrollments);
  const clearLogsFn = useServerFn(clearMailMktLogs);

  const stateQuery = useQuery({
    queryKey: ["mailmkt-state", user?.id],
    queryFn: () => getStateFn(),
    enabled: !!user?.id,
  });

  const [activeTab, setActiveTab] = useState<SubTab>("flows");
  const [editingFlowId, setEditingFlowId] = useState<string | null>(null);
  const [testingFlow, setTestingFlow] = useState<MailFlowRecord | null>(null);
  const [promptFlowId, setPromptFlowId] = useState<string | null>(null);
  const [newFlowModalOpen, setNewFlowModalOpen] = useState(false);
  const [creatingFromTpl, setCreatingFromTpl] = useState(false);
  const [newFlowName, setNewFlowName] = useState("");
  const [savingFlow, setSavingFlow] = useState(false);

  const data = stateQuery.data;
  const flows = (data?.flows ?? []) as MailFlowRecord[];
  const logs = data?.logs ?? [];
  const enrollments = data?.enrollments ?? [];
  const config = data?.config ?? {
    hasApiKey: false,
    maskedApiKey: "",
    defaultFromName: "",
    defaultFromEmail: "",
    defaultReplyTo: "",
    webhookSecret: "",
    updatedAt: null,
  };

  useEffect(() => {
    if (!promptFlowId && flows.length > 0) setPromptFlowId(flows[0].id);
  }, [flows, promptFlowId]);

  const editingFlow = useMemo(
    () => (editingFlowId ? flows.find((f) => f.id === editingFlowId) ?? null : null),
    [flows, editingFlowId],
  );

  const flowsById = useMemo(
    () => Object.fromEntries(flows.map((f) => [f.id, f.name])),
    [flows],
  );

  const refresh = () => qc.invalidateQueries({ queryKey: ["mailmkt-state", user?.id] });

  const handleCreateTemplate = async (tpl: FlowTemplate) => {
    setCreatingFromTpl(true);
    try {
      const finalName = newFlowName.trim() || tpl.name;
      const created = await upsertFlowFn({
        data: {
          name: finalName,
          description: tpl.description,
          trigger_type: tpl.triggerType,
          trigger_event: tpl.triggerEvent,
          active: false,
          nodes: tpl.nodes as any,
          edges: tpl.edges as any,
        },
      });
      await refresh();
      setEditingFlowId(created.id);
      setPromptFlowId(created.id);
      setNewFlowModalOpen(false);
      setActiveTab("flows");
      toast.success(`Fluxo "${finalName}" criado!`);
      setNewFlowName("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao criar fluxo.");
    } finally {
      setCreatingFromTpl(false);
    }
  };

  const activeCount = flows.filter((f) => f.active).length;
  const waitingCount = enrollments.filter((e: any) => e.status === "waiting" || e.status === "active").length;
  const sentSuccessCount = logs.filter((l: any) => l.ok).length;
  const failedCount = logs.filter((l: any) => !l.ok).length;

  if (stateQuery.isLoading) {
    return (
      <div aria-busy="true">
        <span className="sr-only">Carregando MailMKT...</span>
        <PageSkeleton variant="dashboard" />
      </div>
    );
  }

  if (data?.needsMigration) {
    return (
      <div className="max-w-3xl mx-auto rounded-xl border border-warning/40 bg-card p-6 space-y-4">
        <div className="flex items-center gap-2.5 text-warning">
          <AlertTriangle className="h-5 w-5" />
          <h1 className="text-lg font-semibold">Tabela do MailMKT aguardando migração no Supabase</h1>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          As tabelas <code className="font-mono text-foreground">mailmkt_configs</code>,{" "}
          <code className="font-mono text-foreground">mailmkt_flows</code>,{" "}
          <code className="font-mono text-foreground">mailmkt_enrollments</code> e{" "}
          <code className="font-mono text-foreground">mailmkt_logs</code> ainda não existem neste banco.
        </p>
        <Button variant="outline" size="sm" onClick={() => refresh()} className="text-xs">
          Verificar novamente
        </Button>
      </div>
    );
  }

  // If user opened a flow in Canvas editor, render full Nexo-style 3-column studio!
  if (activeTab === "flows" && editingFlow) {
    return (
      <div className="mailmkt-studio">
        <MailFlowCanvas
          flow={editingFlow}
          isSaving={savingFlow}
          onBack={() => setEditingFlowId(null)}
          onOpenFlowTest={() => setTestingFlow(editingFlow)}
          onOpenPrompt={() => {
            setPromptFlowId(editingFlow.id);
            setEditingFlowId(null);
            setActiveTab("prompt");
          }}
          onSave={async (patch) => {
            setSavingFlow(true);
            try {
              await upsertFlowFn({ data: patch as any });
              await refresh();
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Erro ao salvar fluxo.");
            } finally {
              setSavingFlow(false);
            }
          }}
          onSendTestEmail={async (params) => {
            await sendTestFn({ data: params });
            refresh();
          }}
        />

        {testingFlow && (
          <MailFlowTestDialog
            flow={testingFlow}
            defaultEmail={user?.email ?? ""}
            onClose={() => setTestingFlow(null)}
            onEditCanvas={() => setTestingFlow(null)}
            onRunTest={async ({ flowId, email, name, variables, skipWaits }) => {
              const res = await triggerManualFn({
                data: { flowId, email, name, variables, skipWaits },
              });
              refresh();
              return res;
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="mailmkt-studio space-y-6">
      <PageHeader
        icon={Mail}
        eyebrow="Automação"
        title="MailMKT"
        subtitle="Desenhe fluxos visuais de e-mail e exporte prompts prontos."
        className="!mb-0"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveTab("resend")}
              className="h-9 text-xs gap-1.5"
            >
              {config.hasApiKey ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : <Settings2 className="h-3.5 w-3.5 text-primary" />}
              {config.hasApiKey ? "Resend conectado" : "Conectar Resend"}
            </Button>
            <Button
              size="sm"
              onClick={() => setNewFlowModalOpen(true)}
              className="h-9 text-xs gap-1.5 gradient-primary text-primary-foreground shadow-[0_8px_24px_-8px_oklch(0.65_0.22_290/0.6)]"
            >
              <Plus className="h-3.5 w-3.5" /> Novo fluxo
            </Button>
          </div>
        }
      />

      {/* Sub-navigation Tabs */}
      <div role="group" aria-label="Seções do MailMKT" className="flex items-center gap-1 overflow-x-auto no-scrollbar sm:flex-wrap rounded-xl bg-muted/30 p-1 border border-border/50">
        {(
          [
            { id: "overview", label: "Visão geral", icon: LayoutDashboard },
            { id: "flows", label: `Automações (${flows.length})`, icon: Workflow },
            { id: "deliveries", label: "Envios", icon: Send },
            { id: "resend", label: "Resend", icon: Settings2 },
            { id: "prompt", label: "Prompt IA", icon: Sparkles },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isCurrent = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isCurrent}
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-all duration-200 ${
                isCurrent
                  ? "bg-background text-foreground shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: VISÃO GERAL */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card p-6 md:p-8">
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/8 rounded-full blur-3xl -translate-y-1/2 translate-x-1/4 pointer-events-none" />
            <div className="relative space-y-3 max-w-xl">
              <div className="inline-flex items-center gap-2 text-[10px] font-semibold tracking-wider text-primary uppercase">
                <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" /> SEU ESPAÇO MAILMKT ESTÁ PRONTO
              </div>
              <h2 className="text-xl font-semibold">Coloque suas jornadas de e-mail em movimento.</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Desenhe fluxos visuais com atrasos, testes A/B e construtor de e-mail sem código, teste pelo Resend ou exporte o prompt pronto.
              </p>
              <div className="pt-1 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setActiveTab("flows")} className="gap-1.5 text-xs gradient-primary text-primary-foreground shadow-[0_8px_24px_-8px_oklch(0.65_0.22_290/0.6)]">
                  Abrir automações <ArrowRight className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="outline" onClick={() => setActiveTab("resend")} className="text-xs">
                  Configurar Resend
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 nb-stagger">
            {[
              { label: "Fluxos ativos", value: <>{activeCount} <span className="text-xs font-normal text-muted-foreground">/ {flows.length}</span></>, icon: Workflow, color: "text-primary", glow: "from-primary/8" },
              { label: "Na fila", value: waitingCount, icon: Clock3, color: "text-amber-400", glow: "from-amber-500/8" },
              { label: "Aceitos", value: sentSuccessCount, icon: Send, color: "text-emerald-400", glow: "from-emerald-500/8" },
              { label: "Falhas", value: failedCount, icon: AlertTriangle, color: "text-red-400", glow: "from-red-500/8" },
            ].map(({ label, value, icon: Icon, color, glow }) => (
              <div key={label} className={`relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br ${glow} to-transparent p-4 nb-hover-lift`}>
                <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                  <span>{label}</span>
                  <span className={`h-7 w-7 rounded-lg bg-background/60 grid place-items-center ${color}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="text-2xl font-semibold mt-2 tabular-nums">{value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">Automações recentes</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Clique para editar no canvas visual</p>
                </div>
                <button type="button" onClick={() => setActiveTab("flows")} className="text-xs text-primary font-medium inline-flex items-center gap-1 hover:underline">
                  Ver todas <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              {flows.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">Nenhum fluxo criado ainda.</p>
              ) : (
                <div className="space-y-1">
                  {flows.slice(0, 5).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => { setEditingFlowId(f.id); setActiveTab("flows"); }}
                      className="w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-muted/40 transition-colors group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="h-8 w-8 shrink-0 rounded-lg bg-primary/10 grid place-items-center text-primary group-hover:bg-primary/15 transition-colors">
                          <Workflow className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{f.name}</div>
                          <div className="text-[10px] text-muted-foreground">{TRIGGER_LABELS[f.trigger_type] ?? f.trigger_event}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline" className={f.active ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500 text-[10px]" : "text-[10px]"}>
                          {f.active ? "Ativo" : "Rascunho"}
                        </Badge>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 space-y-2">
              <h3 className="text-sm font-semibold">Comece em 3 passos</h3>
              <p className="text-xs text-muted-foreground pb-2">Do desenho do fluxo até a caixa de entrada</p>
              <button type="button" onClick={() => setActiveTab("resend")} className="w-full flex items-center justify-between py-3 border-t border-border/60 text-xs font-medium hover:text-primary transition-colors">
                <span><span className="font-mono text-primary mr-2">01</span> Conectar API do Resend</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setActiveTab("flows")} className="w-full flex items-center justify-between py-3 border-t border-border/60 text-xs font-medium hover:text-primary transition-colors">
                <span><span className="font-mono text-primary mr-2">02</span> Construir fluxo e e-mail visual</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setActiveTab("prompt")} className="w-full flex items-center justify-between py-3 border-t border-border/60 text-xs font-medium hover:text-primary transition-colors">
                <span><span className="font-mono text-primary mr-2">03</span> Testar ou copiar Prompt IA</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: AUTOMAÇÕES (Nexo Mail Flow Cards Grid) */}
      {activeTab === "flows" && (
        <div>
          {flows.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center space-y-3">
              <div className="h-12 w-12 mx-auto rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary">
                <Workflow className="h-6 w-6" />
              </div>
              <h3 className="text-base font-semibold">Sua primeira automação começa aqui</h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Arraste blocos de e-mail, espera, Teste A/B e condições no canvas visual estilo Nexo Mail.
              </p>
              <Button size="sm" onClick={() => setNewFlowModalOpen(true)} className="gap-1.5 bg-primary text-primary-foreground">
                <Plus className="h-4 w-4" /> Criar fluxo
              </Button>
            </div>
          ) : (
            <div className="nebula-flow-grid">
              {flows.map((flow) => {
                const hasSplit = (flow.nodes ?? []).some((n) => n.type === "split");
                return (
                  <article className="nebula-flow-card" key={flow.id}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="h-9 w-9 rounded-lg bg-primary/15 border border-primary/30 text-primary grid place-items-center">
                        <Workflow size={18} />
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={
                            flow.active
                              ? "border-primary/40 bg-primary/10 text-primary text-[10px]"
                              : "text-muted-foreground text-[10px]"
                          }
                        >
                          {flow.active ? "Ativo" : "Rascunho"}
                        </Badge>
                        <button
                          type="button"
                          title="Excluir fluxo"
                          onClick={async () => {
                            if (!window.confirm(`Excluir o fluxo "${flow.name}"?`)) return;
                            await deleteFlowFn({ data: { id: flow.id } });
                            refresh();
                            toast.success("Fluxo excluído.");
                          }}
                          className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <h2 className="text-base font-semibold mt-4 truncate" title={flow.name}>
                      {flow.name}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-1 truncate">
                      Inicia com <strong className="text-foreground">{TRIGGER_LABELS[flow.trigger_type] ?? flow.trigger_event}</strong>
                    </p>

                    <div className="nebula-flow-meta">
                      <span>
                        <Workflow size={13} className="text-primary" /> {(flow.nodes ?? []).length} bloco(s) no canvas
                      </span>
                      <span>
                        <Clock3 size={13} className="text-muted-foreground" /> Atualizado em {formatDateShort(flow.updated_at || flow.created_at)}
                      </span>
                      {hasSplit && (
                        <span className="text-primary">
                          <Zap size={13} /> Teste A/B configurado
                        </span>
                      )}
                    </div>

                    <div className="nebula-flow-actions">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingFlowId(flow.id)}
                        className="mr-auto h-8 px-3 text-xs gap-1.5 border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 whitespace-nowrap"
                      >
                        Abrir canvas <ArrowRight size={14} />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setTestingFlow(flow)}
                        className="h-8 px-2.5 text-xs gap-1.5 whitespace-nowrap"
                      >
                        <Play size={13} /> Testar
                      </Button>
                      <Button
                        type="button"
                        variant={flow.active ? "secondary" : "default"}
                        size="sm"
                        onClick={async () => {
                          await toggleFlowFn({ data: { id: flow.id, active: !flow.active } });
                          refresh();
                          toast.success(!flow.active ? "Fluxo ativado!" : "Fluxo pausado.");
                        }}
                        className="h-8 px-2.5 text-xs whitespace-nowrap"
                      >
                        {flow.active ? "Pausar" : "Ativar"}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ENVIOS & FILA */}
      {activeTab === "deliveries" && (
        <MailLogsPanel
          logs={logs}
          enrollments={enrollments}
          flowsById={flowsById}
          onClearLogs={async () => {
            await clearLogsFn();
            await refresh();
            toast.success("Logs limpos.");
          }}
          onProcessDue={async () => {
            const res = await processDueFn();
            await refresh();
            return res;
          }}
        />
      )}

      {/* TAB 4: CONFIGURAR RESEND */}
      {activeTab === "resend" && (
        <MailResendPanel
          config={config}
          onSaveConfig={async (cfg) => {
            await saveConfigFn({ data: cfg });
            await refresh();
          }}
          onTestConnection={(apiKey) => testResendFn({ data: { apiKey } })}
          onSendTestEmail={async (params) => {
            await sendTestFn({ data: params });
            refresh();
          }}
        />
      )}

      {/* TAB 5: PROMPT & GUIA IA */}
      {activeTab === "prompt" && (
        <MailPromptPanel
          flows={flows}
          selectedFlowId={promptFlowId}
          onSelectFlow={(id) => setPromptFlowId(id)}
        />
      )}

      {/* Test Flow Modal */}
      {testingFlow && (
        <MailFlowTestDialog
          flow={testingFlow}
          defaultEmail={user?.email ?? ""}
          onClose={() => setTestingFlow(null)}
          onEditCanvas={() => {
            setEditingFlowId(testingFlow.id);
            setTestingFlow(null);
            setActiveTab("flows");
          }}
          onRunTest={async ({ flowId, email, name, variables, skipWaits }) => {
            const res = await triggerManualFn({
              data: { flowId, email, name, variables, skipWaits },
            });
            refresh();
            return res;
          }}
        />
      )}

      {/* New Flow Template Modal */}
      <Dialog open={newFlowModalOpen} onOpenChange={setNewFlowModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base">Novo Fluxo de E-mail</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5 pt-2">
            <label className="text-xs text-muted-foreground" htmlFor="new-flow-name">
              Nome do fluxo
            </label>
            <input
              id="new-flow-name"
              value={newFlowName}
              onChange={(e) => setNewFlowName(e.target.value)}
              placeholder="Ex: Recuperação de carrinho da minha oferta"
              className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm"
            />
          </div>
          <p className="text-xs text-muted-foreground">Escolha um modelo para abrir no canvas:</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FLOW_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                disabled={creatingFromTpl}
                onClick={() => handleCreateTemplate(tpl)}
                className="flex min-w-0 flex-col items-start gap-1.5 rounded-xl border border-border bg-background/50 p-4 text-left whitespace-normal transition-all hover:border-primary/60 hover:bg-primary/5 disabled:opacity-50"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-sm font-semibold text-foreground">{tpl.name}</span>
                  <Badge variant="outline" className="shrink-0 text-[9px] font-mono">
                    {tpl.nodes.filter((n) => n.type === "email").length} e-mail(s)
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{tpl.description}</p>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
