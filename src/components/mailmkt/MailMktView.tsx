import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowRight,
  Clock3,
  LayoutDashboard,
  Loader2,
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
      <div className="flex items-center justify-center py-20 text-sm text-muted-foreground gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-primary" /> Carregando MailMKT...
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
    <div className="mailmkt-studio space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
            <Mail className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold tracking-wider text-primary uppercase">NEBULA</span>
              <Badge className="bg-primary/15 text-primary border-primary/30 text-[9px] font-mono px-1.5 py-0">
                BETA
              </Badge>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">MailMKT</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setActiveTab("resend")}
            className="h-9 text-xs gap-1.5"
          >
            <Settings2 className="h-3.5 w-3.5 text-primary" />
            {config.hasApiKey ? "Resend conectado" : "Conectar Resend"}
          </Button>
          <Button
            size="sm"
            onClick={() => setNewFlowModalOpen(true)}
            className="h-9 text-xs gap-1.5 bg-primary text-primary-foreground"
          >
            <Plus className="h-3.5 w-3.5" /> Novo fluxo
          </Button>
        </div>
      </div>

      {/* Sub-navigation Tabs (Nexo Mail structure) */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2.5">
        {(
          [
            { id: "overview", label: "Visão geral", icon: LayoutDashboard },
            { id: "flows", label: `Automações (${flows.length})`, icon: Workflow },
            { id: "deliveries", label: "Envios", icon: Send },
            { id: "resend", label: "Configurar Resend", icon: Settings2 },
            { id: "prompt", label: "Prompt & Guia IA", icon: Sparkles },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isCurrent = activeTab === tab.id;
          return (
            <Button
              key={tab.id}
              type="button"
              variant="ghost"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                isCurrent
                  ? "bg-primary/15 text-primary border border-primary/30"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40 border border-transparent"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </Button>
          );
        })}
      </div>

      {/* TAB 1: VISÃO GERAL */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          <div className="rounded-xl border border-primary/25 bg-gradient-to-br from-primary/10 via-card to-card p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-2 text-[10px] font-semibold tracking-wider text-primary uppercase">
                <span className="h-2 w-2 rounded-full bg-primary" /> SEU ESPAÇO MAILMKT ESTÁ PRONTO
              </div>
              <h2 className="text-xl font-semibold">Coloque suas jornadas de e-mail em movimento.</h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Desenhe fluxos visuais com atrasos, testes A/B e construtor de e-mail sem código, teste pelo seu Resend ou exporte o prompt pronto para conectar em qualquer projeto.
              </p>
              <div className="pt-1 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setActiveTab("flows")} className="gap-1.5 text-xs bg-primary text-primary-foreground">
                  Abrir automações <ArrowRight className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="outline" onClick={() => setActiveTab("resend")} className="text-xs">
                  Configurar Resend
                </Button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-xs text-muted-foreground flex items-center justify-between">
                <span>Fluxos ativos</span>
                <Workflow className="h-4 w-4 text-primary" />
              </div>
              <div className="text-2xl font-semibold mt-2 tabular-nums">
                {activeCount} <span className="text-xs font-normal text-muted-foreground">/ {flows.length}</span>
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-xs text-muted-foreground flex items-center justify-between">
                <span>Na fila (delays)</span>
                <Clock3 className="h-4 w-4 text-warning" />
              </div>
              <div className="text-2xl font-semibold mt-2 tabular-nums text-warning">{waitingCount}</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-xs text-muted-foreground flex items-center justify-between">
                <span>Aceitos pelo Resend</span>
                <Send className="h-4 w-4 text-primary" />
              </div>
              <div className="text-2xl font-semibold mt-2 tabular-nums text-primary">{sentSuccessCount}</div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-xs text-muted-foreground flex items-center justify-between">
                <span>Falhas</span>
                <AlertTriangle className="h-4 w-4 text-destructive" />
              </div>
              <div className="text-2xl font-semibold mt-2 tabular-nums text-destructive">{failedCount}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-7 rounded-xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold">Automações recentes</h3>
                  <p className="text-xs text-muted-foreground">Clique para editar diretamente no canvas visual</p>
                </div>
                <button type="button" onClick={() => setActiveTab("flows")} className="text-xs text-primary font-medium inline-flex items-center gap-1 hover:underline">
                  Ver todas <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              {flows.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">Nenhum fluxo criado ainda.</p>
              ) : (
                <div className="divide-y divide-border/60">
                  {flows.slice(0, 5).map((f) => (
                    <div key={f.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{f.name}</div>
                        <div className="text-[11px] text-muted-foreground font-mono">{f.trigger_event}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline" className={f.active ? "border-primary/40 text-primary text-[10px]" : "text-[10px]"}>
                          {f.active ? "Ativo" : "Rascunho"}
                        </Badge>
                        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setEditingFlowId(f.id); setActiveTab("flows"); }}>
                          Abrir canvas
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-5 rounded-xl border border-border bg-card p-5 space-y-2">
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
