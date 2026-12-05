import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Mail,
  Plus,
  Trash2,
  Webhook,
  Workflow,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FLOW_TEMPLATES,
  type FlowTemplate,
  type MailFlowRecord,
} from "@/lib/mailmkt/core";
import {
  clearMailMktLogs,
  deleteMailMktFlow,
  getMailMktState,
  processMyDueEnrollments,
  regenerateWebhookSecret,
  saveMailMktConfig,
  sendTestEmailFn,
  testResendConnectionFn,
  toggleMailMktFlow,
  triggerMailMktFlowManual,
  upsertMailMktFlow,
} from "@/lib/mailmkt.functions";
import { MailFlowCanvas } from "./MailFlowCanvas";
import { MailPromptPanel } from "./MailPromptPanel";

type SubTab = "flows" | "connect" | "resend" | "logs";

export function MailMktView() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const getStateFn = useServerFn(getMailMktState);
  const saveConfigFn = useServerFn(saveMailMktConfig);
  const regenSecretFn = useServerFn(regenerateWebhookSecret);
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
  const [selectedFlowId, setSelectedFlowId] = useState<string | null>(null);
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
    if (!selectedFlowId && flows.length > 0) {
      setSelectedFlowId(flows[0].id);
    } else if (selectedFlowId && flows.length > 0 && !flows.some((f) => f.id === selectedFlowId)) {
      setSelectedFlowId(flows[0].id);
    }
  }, [flows, selectedFlowId]);

  const selectedFlow = useMemo(
    () => flows.find((f) => f.id === selectedFlowId) ?? flows[0] ?? null,
    [flows, selectedFlowId],
  );

  const flowsById = useMemo(
    () => Object.fromEntries(flows.map((f) => [f.id, f.name])),
    [flows],
  );

  const refresh = () => qc.invalidateQueries({ queryKey: ["mailmkt-state", user?.id] });

  const handleCreateTemplate = async (tpl: FlowTemplate) => {
    setCreatingFromTpl(true);
    try {
      const created = await upsertFlowFn({
        data: {
          name: newFlowName.trim() || tpl.name,
          description: tpl.description,
          trigger_type: tpl.triggerType,
          trigger_event: tpl.triggerEvent,
          active: false,
          nodes: tpl.nodes as any,
          edges: tpl.edges as any,
        },
      });
      await refresh();
      setSelectedFlowId(created.id);
      setNewFlowModalOpen(false);
      setActiveTab("flows");
      toast.success(`Fluxo "${newFlowName.trim() || tpl.name}" criado!`);
      setNewFlowName("");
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
          <code className="font-mono text-foreground">mailmkt_logs</code> ainda não existem neste banco. A migration{" "}
          <code className="font-mono text-primary">drizzle/migrations/0048_mailmkt.sql</code> já está pronta no repositório.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refresh()}
          className="text-xs"
        >
          Verificar novamente
        </Button>
      </div>
    );
  }

  return (
    <div className="mailmkt-studio space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary"><Mail className="h-5 w-5" /></div><div><span className="block text-[10px] font-semibold text-primary">NEBULA</span><h1 className="text-2xl font-semibold">MailMKT</h1></div></div>
            <Badge className="bg-primary/15 text-primary border-primary/30 text-[10px] font-mono">
              BETA
            </Badge>
            
          </div>

        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => setNewFlowModalOpen(true)}
            className="h-9 text-xs gap-1.5 bg-primary text-primary-foreground"
          >
            <Plus className="h-3.5 w-3.5" /> Novo Fluxo
          </Button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2.5">
        {(
          [
            { id: "flows", label: "Fluxos de E-mail", icon: Workflow },
            { id: "connect", label: "Prompt de implementação", icon: Mail },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isCurrent = activeTab === tab.id;
          return (
            <Button variant="ghost"
              key={tab.id}
              type="button"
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

      {/* Tab Content */}
      {activeTab === "flows" && (
        <div className="mailmkt-workspace">
          {/* Sidebar list of flows */}
          <div className="mailmkt-flow-list p-3 space-y-2.5">
            <div className="flex items-center justify-between px-1 pb-1.5 border-b border-border/50">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Meus Fluxos ({flows.length})
              </span>
              <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => setNewFlowModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>

            {flows.length === 0 ? (
              <div className="py-8 px-2 text-center space-y-3">
                <Mail className="h-7 w-7 mx-auto text-muted-foreground/40" />
                <p className="text-xs text-muted-foreground">
                  Você ainda não criou nenhum fluxo. Comece com um template pronto.
                </p>
                <Button size="sm" className="w-full text-xs gap-1" onClick={() => setNewFlowModalOpen(true)}>
                  <Plus className="h-3.5 w-3.5" /> Criar Primeiro Fluxo
                </Button>
              </div>
            ) : (
              <div className="space-y-1.5">
                {flows.map((f) => {
                  const isSelected = f.id === selectedFlow?.id;
                  return (
                    <div
                      key={f.id}
                      onClick={() => setSelectedFlowId(f.id)}
                      className={`group rounded-lg border p-2.5 cursor-pointer transition-all space-y-1.5 ${
                        isSelected
                          ? "border-primary/60 bg-primary/10"
                          : "border-border/50 bg-background/40 hover:border-border"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground truncate">{f.name}</span>
                        <Switch
                          checked={f.active}
                          onClick={(e) => e.stopPropagation()}
                          onCheckedChange={async (checked) => {
                            await toggleFlowFn({ data: { id: f.id, active: checked } });
                            refresh();
                            toast.success(checked ? "Fluxo ativado!" : "Fluxo pausado.");
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                        <span className="font-mono truncate">{f.trigger_event}</span>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button variant="ghost"
                            type="button"
                            title="Copiar ID"
                            onClick={async (e) => {
                              e.stopPropagation();
                              await navigator.clipboard.writeText(f.id);
                              toast.success("ID copiado!");
                            }}
                            className="p-1 hover:text-foreground"
                          >
                            <Copy className="h-3 w-3" />
                          </Button>
                          <Button variant="ghost"
                            type="button"
                            title="Excluir fluxo"
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (!window.confirm(`Excluir o fluxo "${f.name}"?`)) return;
                              await deleteFlowFn({ data: { id: f.id } });
                              refresh();
                              toast.success("Fluxo excluído.");
                            }}
                            className="p-1 hover:text-destructive"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Flow Canvas Editor */}
          <div className="min-w-0">
            {selectedFlow ? (
              <MailFlowCanvas
                flow={selectedFlow}
                isSaving={savingFlow}
                onSave={async (patch) => {
                  setSavingFlow(true);
                  try {
                    await upsertFlowFn({ data: patch as any });
                    await refresh();
                    toast.success("Fluxo salvo!");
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
                onRunFlowTest={async ({ flowId, email, name }) => {
                  await triggerManualFn({
                    data: {
                      flowId,
                      email,
                      name,
                      variables: {
                        produto: "Produto Demo",
                        valor: "197.00",
                        checkout_url: "https://seusite.com/checkout",
                        cupom: "VOLTA10",
                      },
                    },
                  });
                  refresh();
                }}
              />
            ) : (
              <div className="rounded-lg border border-border bg-card min-h-[640px] flex flex-col items-center justify-center text-center p-6 space-y-3">
                <div className="h-12 w-12 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                  <Mail className="h-6 w-6" />
                </div>
                <h3 className="text-base font-semibold">Monte seu primeiro fluxo de e-mail</h3>
                <p className="text-xs text-muted-foreground max-w-md">
                  Escolha um template de recuperação de carrinho ou onboarding pós-compra e edite os e-mails do jeito que quiser.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" onClick={() => setNewFlowModalOpen(true)} className="gap-1.5 text-xs">
                    <Plus className="h-3.5 w-3.5" /> Escolher Template
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === "connect" && (
        <MailPromptPanel flows={flows} selectedFlowId={selectedFlow?.id ?? null} onSelectFlow={(id) => setSelectedFlowId(id)} />
      )}

      {/* New Flow Template Modal */}
      <Dialog open={newFlowModalOpen} onOpenChange={setNewFlowModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base">Novo Fluxo de E-mail</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5 pt-2">
            <label className="text-xs text-muted-foreground" htmlFor="new-flow-name">Nome do fluxo</label>
            <input id="new-flow-name" value={newFlowName} onChange={(e) => setNewFlowName(e.target.value)} placeholder="Ex: Boas-vindas da minha oferta" className="h-9 w-full rounded-md border border-border bg-background px-3 text-sm" />
          </div>
          <p className="text-xs text-muted-foreground">Escolha um modelo para começar:</p>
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
