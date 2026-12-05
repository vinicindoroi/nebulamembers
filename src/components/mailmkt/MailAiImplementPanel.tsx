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
  type MailFlowRecord,
} from "@/lib/mailmkt/core";

interface MailAiImplementPanelProps {
  flows: MailFlowRecord[];
  selectedFlowId: string | null;
  onSelectFlow: (id: string) => void;
  webhookSecret: string;
  onRegenerateSecret: () => Promise<void>;
  onToggleFlowActive: (id: string, active: boolean) => Promise<void>;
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
  onRefreshLogs,
}: MailAiImplementPanelProps) {
  const activeFlow = useMemo(
    () => flows.find((f) => f.id === selectedFlowId) ?? flows[0] ?? null,
    [flows, selectedFlowId],
  );

  // Implementation Kit state
  const [context, setContext] = useState<IntegrationContext>("checkout");
  const [extraNotes, setExtraNotes] = useState("");
  const [snippetTab, setSnippetTab] = useState<"fetch" | "worker" | "curl">("fetch");
  const [showSecret, setShowSecret] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);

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
          <h2 className="text-lg font-semibold">Conecte ao seu site</h2>
        </div>
        {!activeFlow ? <p className="text-sm text-muted-foreground sm:pl-11">Escolha um fluxo abaixo ou crie um em Fluxos de E-mail.</p> : (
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
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">2</span>
          <h2 className="text-lg font-semibold">Ative quando estiver pronto</h2>
        </div>
        <div className="space-y-4 sm:pl-11">
          <p className="text-sm text-muted-foreground">Escreva os e-mails em Fluxos de E-mail, conecte seu site e configure o remetente na aba Conexão Resend antes de ativar.</p>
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
