import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Settings2,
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
  Webhook,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
  { id: "landing", label: "Formulário do site" },
  { id: "checkout", label: "Compra aprovada" },
  { id: "abandoned_cart", label: "Carrinho Abandonado" },
  { id: "saas_onboarding", label: "Novo cadastro" },
  { id: "n8n_generic", label: "Outra integração (n8n, Make…)" },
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
  const [showPreferences, setShowPreferences] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);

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

  const selectedSnippet = snippetTab === "fetch" ? snippets.fetchSnippet : snippetTab === "worker" ? snippets.workerSnippet : snippets.curlSnippet;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-0">
      <section className="border-b border-border py-6 sm:py-8">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">1</span>
          <h2 className="text-lg font-semibold">Crie seus e-mails</h2>
        </div>
        <div className="space-y-4 sm:pl-11">
          <div className="space-y-2">
            <Label htmlFor="mail-objective">O que você quer enviar?</Label>
            <Textarea id="mail-objective" value={objective} onChange={(e) => setObjective(e.target.value)} rows={3}
              placeholder="Ex: Lembrar quem deixou uma compra no carrinho e oferecer um desconto no último e-mail."
              className="bg-background text-sm" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="mail-product">Sua marca ou produto <span className="font-normal text-muted-foreground">(opcional)</span></Label>
              <Input id="mail-product" value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Nome da sua marca ou produto" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="mail-count">Quantos e-mails?</Label>
              <Select value={String(emailsCount)} onValueChange={(value) => setEmailsCount(Number(value))}>
                <SelectTrigger id="mail-count"><SelectValue /></SelectTrigger>
                <SelectContent className="border-border bg-popover">{[1, 2, 3, 4, 5].map((n) => <SelectItem key={n} value={String(n)} className="focus:bg-accent">{n} {n === 1 ? "e-mail" : "e-mails"}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="px-0 text-muted-foreground" aria-expanded={showPreferences} onClick={() => setShowPreferences(!showPreferences)}>
            {showPreferences ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />} Personalizar o tom
          </Button>
          {showPreferences && <div className="max-w-sm space-y-2">
            <Label htmlFor="mail-tone">Como os e-mails devem soar?</Label>
            <Select value={tone} onValueChange={(value) => { if (value === "direto" || value === "amigavel" || value === "luxo" || value === "urgencia") setTone(value); }}>
              <SelectTrigger id="mail-tone"><SelectValue /></SelectTrigger>
              <SelectContent className="border-border bg-popover">
                <SelectItem value="direto" className="focus:bg-accent">Direto ao ponto</SelectItem>
                <SelectItem value="amigavel" className="focus:bg-accent">Amigável</SelectItem>
                <SelectItem value="luxo" className="focus:bg-accent">Sofisticado</SelectItem>
                <SelectItem value="urgencia" className="focus:bg-accent">Com urgência</SelectItem>
              </SelectContent>
            </Select>
          </div>}
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={handleGenerateAiFlow} disabled={generatingAi} className="gap-2">
              {generatingAi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {generatingAi ? "Criando e-mails…" : "Criar com IA"}
            </Button>
            <span className="text-xs text-muted-foreground">Você revisa os e-mails antes de ativar.</span>
          </div>
        </div>
      </section>

      <section className="border-b border-border py-6 sm:py-8">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">2</span>
          <h2 className="text-lg font-semibold">Conecte ao seu site</h2>
        </div>
        {!activeFlow ? <p className="text-sm text-muted-foreground sm:pl-11">Crie um fluxo no passo anterior ou escolha um em Fluxos de E-mail.</p> : (
          <div className="space-y-4 sm:pl-11">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="mail-connect-flow">Qual fluxo?</Label>
                <Select value={activeFlow.id} onValueChange={onSelectFlow}>
                  <SelectTrigger id="mail-connect-flow"><SelectValue /></SelectTrigger>
                  <SelectContent className="border-border bg-popover">{flows.map((flow) => <SelectItem key={flow.id} value={flow.id} className="focus:bg-accent">{flow.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="mail-connect-context">Quando os e-mails começam?</Label>
                <Select value={context} onValueChange={(value) => { const option = CONTEXT_OPTIONS.find((item) => item.id === value); if (option) setContext(option.id); }}>
                  <SelectTrigger id="mail-connect-context"><SelectValue /></SelectTrigger>
                  <SelectContent className="border-border bg-popover">{CONTEXT_OPTIONS.map((option) => <SelectItem key={option.id} value={option.id} className="focus:bg-accent">{option.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">Copie as instruções e cole na IA que cuida do seu site, como Lovable ou Cursor. Ela fará a conexão com este fluxo.</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => copyText("prompt", aiPrompt, "Instruções")} className="gap-2">
                {copiedKey === "prompt" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedKey === "prompt" ? "Instruções copiadas" : "Copiar instruções para a IA"}
              </Button>
              <Button variant="ghost" size="sm" aria-expanded={showPrompt} onClick={() => setShowPrompt(!showPrompt)}>
                {showPrompt ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />} Ver instruções
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">As instruções incluem sua chave privada. Cole apenas em um projeto confiável, nunca em uma página pública.</p>
            {showPrompt && <div className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="mail-extra">Detalhes do seu site <span className="font-normal text-muted-foreground">(opcional)</span></Label>
                <Input id="mail-extra" value={extraNotes} onChange={(e) => setExtraNotes(e.target.value)} placeholder="Ex: A compra é feita no checkout do meu site." />
              </div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-background p-4 font-mono text-xs leading-relaxed">{aiPrompt}</pre>
            </div>}
          </div>
        )}
      </section>

      <section className="py-6 sm:py-8">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">3</span>
          <h2 className="text-lg font-semibold">Ative quando estiver pronto</h2>
        </div>
        <div className="space-y-4 sm:pl-11">
          <p className="text-sm text-muted-foreground">Revise os e-mails, conecte seu site e configure o remetente na aba Conexão Resend antes de ativar.</p>
          {activeFlow && <div className="flex flex-wrap items-center gap-3">
            <Badge variant="outline" className={activeFlow.active ? "border-primary/40 text-primary" : "border-warning/40 text-warning"}>{activeFlow.active ? "Fluxo ativo" : "Fluxo pausado"}</Badge>
            <span className="min-w-0 break-words text-sm">{activeFlow.name}</span>
            <Button variant={activeFlow.active ? "outline" : "default"} size="sm" onClick={() => onToggleFlowActive(activeFlow.id, !activeFlow.active)}>
              <Play className="h-3.5 w-3.5" /> {activeFlow.active ? "Pausar fluxo" : "Ativar fluxo"}
            </Button>
          </div>}
        </div>
      </section>

      {activeFlow && <div className="border-t border-border py-4 sm:pl-11">
        <Button variant="ghost" className="h-auto max-w-full justify-start whitespace-normal px-0 text-muted-foreground" aria-expanded={showTechnical} onClick={() => setShowTechnical(!showTechnical)}>
          <Settings2 className="h-4 w-4 shrink-0" /> Opções avançadas: conexão manual e teste
          {showTechnical ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
        </Button>
        {showTechnical && <div className="mt-5 grid min-w-0 gap-6 lg:grid-cols-2">
          <div className="min-w-0 space-y-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><Webhook className="h-4 w-4 text-primary" /> Conexão manual</h3>
            <div className="space-y-2">
              <Label htmlFor="mail-webhook-url">Endereço de envio (POST)</Label>
              <div className="flex gap-2">
                <Input id="mail-webhook-url" readOnly value={webhookUrl} className="min-w-0 font-mono text-xs" />
                <Button size="icon" variant="outline" title="Copiar endereço" aria-label="Copiar endereço" onClick={() => copyText("url", webhookUrl, "Endereço")}><Copy className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="mail-webhook-secret">Chave privada (x-mailmkt-secret)</Label>
              <div className="flex gap-2">
                <Input id="mail-webhook-secret" readOnly type={showSecret ? "text" : "password"} value={webhookSecret} className="min-w-0 font-mono text-xs" />
                <Button size="icon" variant="outline" title={showSecret ? "Ocultar chave" : "Mostrar chave"} aria-label={showSecret ? "Ocultar chave" : "Mostrar chave"} onClick={() => setShowSecret(!showSecret)}>{showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
                <Button size="icon" variant="outline" title="Copiar chave" aria-label="Copiar chave" onClick={() => copyText("secret", webhookSecret, "Chave")}><Copy className="h-4 w-4" /></Button>
              </div>
              <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={onRegenerateSecret}><RefreshCw className="h-3.5 w-3.5" /> Gerar nova chave</Button>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {([{ id: "fetch", label: "JavaScript" }, { id: "worker", label: "Servidor / API" }, { id: "curl", label: "cURL" }] as const).map((tab) => <Button key={tab.id} variant={snippetTab === tab.id ? "secondary" : "ghost"} size="sm" aria-pressed={snippetTab === tab.id} onClick={() => setSnippetTab(tab.id)}>{tab.label}</Button>)}
              <Button variant="ghost" size="icon" title="Copiar código" aria-label="Copiar código" onClick={() => copyText("snippet", selectedSnippet, "Código")}><Code2 className="h-4 w-4" /></Button>
            </div>
            <pre className="max-h-48 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs">{selectedSnippet}</pre>
          </div>
          <div className="min-w-0 space-y-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><Terminal className="h-4 w-4 text-primary" /> Testar conexão</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">Este teste envia os dados abaixo para o fluxo. Se ele estiver ativo, pode enviar e-mails reais; use um endereço seu.</p>
            <Label htmlFor="mail-test-payload">Dados do teste (JSON)</Label>
            <Textarea id="mail-test-payload" value={testPayloadText} onChange={(e) => setTestPayloadText(e.target.value)} rows={7} className="font-mono text-xs" />
            <Button onClick={handleLiveWebhookTest} disabled={testingWebhook} variant="outline" className="gap-2">{testingWebhook ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Enviar teste</Button>
            {webhookResponse && <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-background p-3 font-mono text-xs">{webhookResponse}</pre>}
          </div>
        </div>}
      </div>}
    </div>
  );
}
