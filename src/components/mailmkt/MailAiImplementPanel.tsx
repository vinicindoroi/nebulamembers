import React, { useEffect, useMemo, useState } from "react";
import {
  Bot,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  Terminal,
  Wand2,
  Webhook,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  buildAiImplementationPrompt,
  buildCodeSnippets,
  buildSamplePayload,
  extractTemplateVariables,
  type IntegrationContext,
  type MailFlowEdge,
  type MailFlowNode,
  type MailFlowRecord,
  type MailTriggerType,
} from "@/lib/mailmkt/core";

interface MailAiImplementPanelProps {
  flows: MailFlowRecord[];
  selectedFlowId: string | null;
  onSelectFlow: (id: string) => void;
  webhookSecret: string;
  onRegenerateSecret: () => Promise<void>;
  onToggleFlowActive: (id: string, active: boolean) => Promise<void>;
  onGenerateWithAi: (params: {
    objective: string;
    productName: string;
    tone: "direto" | "amigavel" | "luxo" | "urgencia";
    emailsCount: number;
  }) => Promise<{
    source: "llm" | "template";
    name: string;
    description: string;
    triggerType: MailTriggerType;
    triggerEvent: string;
    nodes: MailFlowNode[];
    edges: MailFlowEdge[];
  }>;
  onCreateFlowFromAi: (generated: {
    name: string;
    description: string;
    trigger_type: MailTriggerType;
    trigger_event: string;
    nodes: MailFlowNode[];
    edges: MailFlowEdge[];
  }) => Promise<void>;
  onRefreshLogs: () => void;
}

const CONTEXT_OPTIONS: { id: IntegrationContext; label: string }[] = [
  { id: "landing", label: "Landing Page / Formulário" },
  { id: "checkout", label: "Checkout / Compra Aprovada" },
  { id: "abandoned_cart", label: "Carrinho Abandonado" },
  { id: "saas_onboarding", label: "Cadastro / App SaaS" },
  { id: "n8n_generic", label: "n8n / Make / Webhook Genérico" },
];

export function MailAiImplementPanel({
  flows,
  selectedFlowId,
  onSelectFlow,
  webhookSecret,
  onRegenerateSecret,
  onToggleFlowActive,
  onGenerateWithAi,
  onCreateFlowFromAi,
  onRefreshLogs,
}: MailAiImplementPanelProps) {
  const activeFlow = useMemo(
    () => flows.find((f) => f.id === selectedFlowId) ?? flows[0] ?? null,
    [flows, selectedFlowId],
  );

  // AI Flow Generator state
  const [objective, setObjective] = useState("");
  const [productName, setProductName] = useState("");
  const [tone, setTone] = useState<"direto" | "amigavel" | "luxo" | "urgencia">("direto");
  const [emailsCount, setEmailsCount] = useState(3);
  const [generatingAi, setGeneratingAi] = useState(false);

  // Implementation Kit state
  const [context, setContext] = useState<IntegrationContext>("checkout");
  const [extraNotes, setExtraNotes] = useState("");
  const [snippetTab, setSnippetTab] = useState<"fetch" | "worker" | "curl">("fetch");
  const [showSecret, setShowSecret] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Live webhook tester
  const [testPayloadText, setTestPayloadText] = useState("");
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookResponse, setWebhookResponse] = useState<string | null>(null);

  const origin = typeof window !== "undefined" ? window.location.origin : "https://seu-app.com";
  const webhookUrl = activeFlow ? `${origin}/api/public/mailmkt/${activeFlow.id}` : "";

  const variables = useMemo(
    () => (activeFlow ? extractTemplateVariables(activeFlow.nodes ?? []) : ["nome", "email"]),
    [activeFlow],
  );

  const snippets = useMemo(
    () =>
      buildCodeSnippets({
        webhookUrl: webhookUrl || `${origin}/api/public/mailmkt/<FLOW_ID>`,
        webhookSecret: webhookSecret || "<WEBHOOK_SECRET>",
        variables,
      }),
    [webhookUrl, webhookSecret, variables, origin],
  );

  const aiPrompt = useMemo(
    () =>
      activeFlow
        ? buildAiImplementationPrompt({
            flowName: activeFlow.name,
            triggerEvent: activeFlow.trigger_event,
            webhookUrl,
            webhookSecret: webhookSecret || "<WEBHOOK_SECRET>",
            variables,
            context,
            extraNotes,
          })
        : "",
    [activeFlow, webhookUrl, webhookSecret, variables, context, extraNotes],
  );

  useEffect(() => {
    setTestPayloadText(JSON.stringify(buildSamplePayload(variables), null, 2));
    setWebhookResponse(null);
  }, [activeFlow?.id, variables]);

  const copyText = async (key: string, text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(`${label} copiado!`);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleGenerateAiFlow = async () => {
    if (objective.trim().length < 4) {
      return toast.error("Descreva o objetivo do fluxo (ex: recuperar carrinho abandonado).");
    }
    setGeneratingAi(true);
    try {
      const generated = await onGenerateWithAi({
        objective: objective.trim(),
        productName: productName.trim(),
        tone,
        emailsCount,
      });
      await onCreateFlowFromAi({
        name: generated.name,
        description: generated.description,
        trigger_type: generated.triggerType,
        trigger_event: generated.triggerEvent,
        nodes: generated.nodes,
        edges: generated.edges,
      });
      toast.success(
        generated.source === "llm"
          ? "Fluxo criado com IA! Aberto no editor visual."
          : "Fluxo estruturado criado! Aberto no editor visual.",
      );
      setObjective("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao gerar fluxo com IA.");
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleLiveWebhookTest = async () => {
    if (!activeFlow) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(testPayloadText);
    } catch {
      return toast.error("O JSON de teste está inválido.");
    }

    setTestingWebhook(true);
    setWebhookResponse(null);
    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-mailmkt-secret": webhookSecret,
        },
        body: JSON.stringify(parsed),
      });
      const data = await res.json().catch(() => ({ status: res.status }));
      setWebhookResponse(JSON.stringify({ httpStatus: res.status, ...data }, null, 2));
      if (res.ok && data.ok) {
        toast.success("Webhook processado com sucesso!");
        onRefreshLogs();
      } else if (data?.reason === "flow_paused") {
        toast.warning("O fluxo está pausado! Ative o fluxo para processar disparos reais.");
      } else {
        toast.error(data?.error || `Erro HTTP ${res.status}`);
      }
    } catch (e) {
      setWebhookResponse(e instanceof Error ? e.message : "Erro de rede");
      toast.error("Falha ao chamar webhook.");
    } finally {
      setTestingWebhook(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Section 1: AI Flow Builder */}
      <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/5 via-card to-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
              <Wand2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Criar Fluxo de E-mail com IA</h2>
              <p className="text-xs text-muted-foreground">
                Descreva o que você quer vender ou recuperar e a IA monta a sequência inteira no construtor visual.
              </p>
            </div>
          </div>
          <Badge variant="outline" className="text-[10px] border-primary/40 text-primary">
            Copy + Delays + Variáveis
          </Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-6 space-y-1.5">
            <Label className="text-xs text-muted-foreground">Qual o objetivo deste fluxo?</Label>
            <Textarea
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              rows={2}
              placeholder="Ex: Sequência de recuperação de carrinho em 3 e-mails com tom elegante e cupom VOLTA15 no último..."
              className="text-xs bg-background/60"
            />
          </div>
          <div className="lg:col-span-2 space-y-1.5">
            <Label className="text-xs text-muted-foreground">Produto / Marca</Label>
            <Input
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="Ex: Sua marca ou produto"
              className="h-9 text-xs bg-background/60"
            />
          </div>
          <div className="lg:col-span-2 space-y-1.5">
            <Label className="text-xs text-muted-foreground">Tom de Voz</Label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as any)}
              className="w-full h-9 rounded-md border border-border bg-background/60 px-2 text-xs"
            >
              <option value="direto">Direto / Conversão</option>
              <option value="amigavel">Amigável / Próximo</option>
              <option value="luxo">Sofisticado / Marca</option>
              <option value="urgencia">Urgência / Escassez</option>
            </select>
          </div>
          <div className="lg:col-span-2 space-y-1.5">
            <Label className="text-xs text-muted-foreground">Qtd. de E-mails</Label>
            <select
              value={emailsCount}
              onChange={(e) => setEmailsCount(Number(e.target.value))}
              className="w-full h-9 rounded-md border border-border bg-background/60 px-2 text-xs"
            >
              <option value={1}>1 e-mail</option>
              <option value={2}>2 e-mails</option>
              <option value={3}>3 e-mails</option>
              <option value={4}>4 e-mails</option>
              <option value={5}>5 e-mails</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            onClick={handleGenerateAiFlow}
            disabled={generatingAi}
            className="gap-1.5 text-xs h-9 bg-primary text-primary-foreground"
          >
            {generatingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Gerar Fluxo Completo com IA
          </Button>
        </div>
      </div>

      {/* Section 2: Connect Flow Anywhere with AI */}
      {!activeFlow ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
          Crie ou selecione um fluxo na aba <strong>Fluxos de E-mail</strong> para gerar o prompt de implementação e webhook.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Prompt Builder for External AI */}
          <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/60">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold">Implementar com IA em Qualquer Lugar</h3>
              </div>

              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={
                    activeFlow.active
                      ? "border-emerald-500/40 text-emerald-400 text-[10px]"
                      : "border-amber-500/40 text-amber-400 text-[10px]"
                  }
                >
                  {activeFlow.active ? "Fluxo Ativo" : "Fluxo Pausado"}
                </Badge>
                {!activeFlow.active && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 text-[10px] px-2"
                    onClick={() => onToggleFlowActive(activeFlow.id, true)}
                  >
                    Ativar agora
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Fluxo para conectar</Label>
                <select
                  value={activeFlow.id}
                  onChange={(e) => onSelectFlow(e.target.value)}
                  className="w-full h-9 rounded-md border border-border bg-background/50 px-2.5 text-xs"
                >
                  {flows.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.trigger_event})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Onde você quer conectar?</Label>
                <select
                  value={context}
                  onChange={(e) => setContext(e.target.value as IntegrationContext)}
                  className="w-full h-9 rounded-md border border-border bg-background/50 px-2.5 text-xs"
                >
                  {CONTEXT_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                Detalhes extras da sua stack / projeto <span className="opacity-60">(opcional)</span>
              </Label>
              <Input
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
                placeholder="Ex: Site em Lovable/React com checkout Yampi, disparar quando clicar em Comprar..."
                className="h-9 text-xs bg-background/50"
              />
            </div>

            {/* Ready AI Prompt */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold text-foreground">
                  Prompt pronto para colar no Lovable, Cursor, Codex, Bolt ou Claude
                </Label>
                <Button
                  size="sm"
                  onClick={() => copyText("prompt", aiPrompt, "Prompt de implementação")}
                  className="h-7 text-xs gap-1.5 bg-primary text-primary-foreground"
                >
                  {copiedKey === "prompt" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  Copiar Prompt para IA
                </Button>
              </div>

              <pre className="p-3.5 rounded-lg border border-border bg-background/70 text-[11px] font-mono text-foreground/90 whitespace-pre-wrap max-h-[300px] overflow-y-auto leading-relaxed">
                {aiPrompt}
              </pre>
            </div>
          </div>

          {/* Right: Endpoint, Secret, Code Snippets & Live Webhook Tester */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-border/60">
                <Webhook className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold">Credenciais do Webhook</h3>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Endpoint POST</Label>
                <div className="flex items-center gap-1.5">
                  <Input readOnly value={webhookUrl} className="h-8 text-[11px] font-mono bg-background/50" />
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 shrink-0"
                    onClick={() => copyText("url", webhookUrl, "URL do Webhook")}
                  >
                    {copiedKey === "url" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] text-muted-foreground">Header: x-mailmkt-secret</Label>
                  <button
                    type="button"
                    onClick={onRegenerateSecret}
                    className="text-[10px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                  >
                    <RefreshCw className="h-2.5 w-2.5" /> Rotacionar chave
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <Input
                    readOnly
                    type={showSecret ? "text" : "password"}
                    value={webhookSecret}
                    className="h-8 text-[11px] font-mono bg-background/50"
                  />
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 shrink-0"
                    onClick={() => setShowSecret(!showSecret)}
                  >
                    {showSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 shrink-0"
                    onClick={() => copyText("secret", webhookSecret, "Webhook Secret")}
                  >
                    {copiedKey === "secret" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 p-0.5 rounded-lg border border-border bg-background/40">
                    {(
                      [
                        { id: "fetch", label: "Fetch JS" },
                        { id: "worker", label: "Worker / API" },
                        { id: "curl", label: "cURL" },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSnippetTab(t.id)}
                        className={`text-[10px] px-2 py-1 rounded ${
                          snippetTab === t.id ? "bg-primary/15 text-primary font-medium" : "text-muted-foreground"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[11px] gap-1"
                    onClick={() =>
                      copyText(
                        "snippet",
                        snippetTab === "fetch"
                          ? snippets.fetchSnippet
                          : snippetTab === "worker"
                          ? snippets.workerSnippet
                          : snippets.curlSnippet,
                        "Código",
                      )
                    }
                  >
                    <Code2 className="h-3 w-3" /> Copiar
                  </Button>
                </div>

                <pre className="p-3 rounded-lg border border-border bg-background/70 text-[10px] font-mono text-foreground/90 overflow-x-auto max-h-[160px]">
                  {snippetTab === "fetch"
                    ? snippets.fetchSnippet
                    : snippetTab === "worker"
                    ? snippets.workerSnippet
                    : snippets.curlSnippet}
                </pre>
              </div>
            </div>

            {/* Live Webhook Simulator */}
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-border/60">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-semibold">Simular Webhook Ao Vivo</h3>
                </div>
                <Button
                  size="sm"
                  onClick={handleLiveWebhookTest}
                  disabled={testingWebhook}
                  className="h-7 text-xs gap-1"
                >
                  {testingWebhook ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                  Disparar JSON
                </Button>
              </div>

              <Textarea
                value={testPayloadText}
                onChange={(e) => setTestPayloadText(e.target.value)}
                rows={5}
                className="text-[11px] font-mono bg-background/50"
              />

              {webhookResponse && (
                <pre className="p-2.5 rounded-lg border border-border bg-background/70 text-[10px] font-mono text-emerald-300 overflow-x-auto">
                  {webhookResponse}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
