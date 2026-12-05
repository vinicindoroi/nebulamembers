import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Globe, KeyRound, Loader2, Mail, RefreshCw, Send, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

interface ResendConfigState {
  hasApiKey: boolean;
  maskedApiKey: string;
  defaultFromName: string;
  defaultFromEmail: string;
  defaultReplyTo: string;
  webhookSecret: string;
}

interface MailResendPanelProps {
  config: ResendConfigState;
  onSaveConfig: (data: {
    resendApiKey?: string;
    defaultFromName: string;
    defaultFromEmail: string;
    defaultReplyTo: string;
  }) => Promise<void>;
  onTestConnection: (apiKey?: string) => Promise<{
    ok: boolean;
    sendingOnly?: boolean;
    domains: Array<{ id: string; name: string; status: string; region?: string }>;
    error?: string;
  }>;
  onSendTestEmail: (params: {
    to: string;
    subject: string;
    body: string;
    bodyMode: "visual";
    fromName?: string;
    fromEmail?: string;
    replyTo?: string;
    apiKeyOverride?: string;
  }) => Promise<void>;
}

export function MailResendPanel({
  config,
  onSaveConfig,
  onTestConnection,
  onSendTestEmail,
}: MailResendPanelProps) {
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [fromName, setFromName] = useState(config.defaultFromName);
  const [fromEmail, setFromEmail] = useState(config.defaultFromEmail);
  const [replyTo, setReplyTo] = useState(config.defaultReplyTo);

  const [saving, setSaving] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{
    ok: boolean;
    sendingOnly?: boolean;
    domains: Array<{ id: string; name: string; status: string; region?: string }>;
    error?: string;
  } | null>(null);

  const [testTo, setTestTo] = useState("");
  const [sendingTest, setSendingTest] = useState(false);

  useEffect(() => {
    setFromName(config.defaultFromName);
    setFromEmail(config.defaultFromEmail);
    setReplyTo(config.defaultReplyTo);
  }, [config.defaultFromName, config.defaultFromEmail, config.defaultReplyTo]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveConfig({
        resendApiKey: apiKeyInput.trim() || undefined,
        defaultFromName: fromName,
        defaultFromEmail: fromEmail,
        defaultReplyTo: replyTo,
      });
      setApiKeyInput("");
      toast.success("Configurações do Resend salvas com segurança!");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    try {
      const res = await onTestConnection(apiKeyInput.trim() || undefined);
      setConnResult(res);
      if (res.ok) {
        toast.success(
          res.sendingOnly
            ? "Chave validada (permissão Sending Access)."
            : `Conexão validada! ${res.domains.length} domínio(s) encontrado(s).`,
        );
      } else {
        toast.error(res.error || "Falha ao validar chave Resend.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao testar conexão.");
    } finally {
      setTestingConn(false);
    }
  };

  const handleQuickSend = async () => {
    if (!testTo.trim()) return toast.error("Informe o e-mail de destino para teste.");
    setSendingTest(true);
    try {
      await onSendTestEmail({
        to: testTo.trim(),
        subject: "Teste de conexão — Nebula MailMKT",
        body: "Oi {{nome}}!\n\nSua conexão com o Resend no Nebula MailMKT está funcionando perfeitamente.",
        bodyMode: "visual",
        fromName,
        fromEmail,
        replyTo,
        apiKeyOverride: apiKeyInput.trim() || undefined,
      });
      toast.success("E-mail de teste aceito pelo Resend!");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao disparar teste.");
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            <div>
              <h2 className="text-sm font-semibold">Conexão de e-mail (Resend)</h2>
              <p className="text-[11px] text-muted-foreground">A chave fica criptografada no servidor.</p>
            </div>
          </div>
          {config.hasApiKey ? (
            <Badge className="bg-primary/15 text-primary border-primary/30 text-[10px]">
              Chave salva ({config.maskedApiKey})
            </Badge>
          ) : (
            <Badge variant="outline" className="text-[10px] text-warning border-warning/40">
              Não configurado
            </Badge>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label className="text-xs text-muted-foreground">
              Chave da API Resend {config.hasApiKey ? "(deixe vazio para manter a atual)" : ""}
            </Label>
            <button
              type="button"
              onClick={() => setShowKey(!showKey)}
              className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              {showKey ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              {showKey ? "Ocultar" : "Mostrar"}
            </button>
          </div>
          <Input
            type={showKey ? "text" : "password"}
            placeholder={config.hasApiKey ? config.maskedApiKey : "re_123abc..."}
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            className="h-9 text-xs font-mono bg-background/50"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Nome do remetente</Label>
            <Input
              placeholder="Ex: Sua Marca"
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              className="h-9 text-xs bg-background/50"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">E-mail remetente</Label>
            <Input
              placeholder="contato@seudominio.com"
              value={fromEmail}
              onChange={(e) => setFromEmail(e.target.value)}
              className="h-9 text-xs font-mono bg-background/50"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Reply-To (opcional)</Label>
          <Input
            placeholder="suporte@seudominio.com"
            value={replyTo}
            onChange={(e) => setReplyTo(e.target.value)}
            className="h-9 text-xs font-mono bg-background/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <Button onClick={handleSave} disabled={saving} className="gap-1.5 text-xs h-9 bg-primary text-primary-foreground">
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
            Salvar configuração
          </Button>
          <Button variant="outline" onClick={handleTestConnection} disabled={testingConn} className="gap-1.5 text-xs h-9">
            {testingConn ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Testar conexão
          </Button>
        </div>
      </div>

      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-border/60">
            <Globe className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Domínios verificados</h3>
          </div>

          {!connResult ? (
            <p className="text-xs text-muted-foreground leading-relaxed">
              O remetente deve usar um domínio verificado na sua conta Resend. Chaves apenas de envio podem recusar a listagem de domínios; nesse caso, use o envio de teste abaixo.
            </p>
          ) : !connResult.ok ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{connResult.error}</span>
            </div>
          ) : connResult.sendingOnly ? (
            <div className="rounded-lg border border-primary/30 bg-primary/10 p-3 text-xs text-primary space-y-1">
              <div className="font-medium flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" /> Chave ativa (Sending Access)
              </div>
              <p className="text-[11px] text-muted-foreground">
                Sua API Key tem permissão apenas de envio e já está pronta para disparar testes.
              </p>
            </div>
          ) : connResult.domains.length === 0 ? (
            <p className="text-xs text-warning">Nenhum domínio encontrado na conta Resend.</p>
          ) : (
            <div className="space-y-2">
              {connResult.domains.map((dom) => (
                <div
                  key={dom.id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg border border-border/60 bg-background/50 text-xs"
                >
                  <div>
                    <div className="font-mono font-medium text-foreground">{dom.name}</div>
                    {dom.region && <div className="text-[10px] text-muted-foreground">Região: {dom.region}</div>}
                  </div>
                  <Badge variant="outline" className="border-primary/40 text-primary text-[10px]">
                    {dom.status === "verified" ? "Verificado" : dom.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-border/60">
            <Mail className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Enviar e-mail de teste</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Este botão faz um disparo real pela API do Resend usando seu remetente configurado.
          </p>
          <div className="flex items-center gap-2">
            <Input
              type="email"
              placeholder="seu@email.com"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              className="h-9 text-xs bg-background/50"
            />
            <Button onClick={handleQuickSend} disabled={sendingTest || !testTo.trim()} size="sm" className="h-9 gap-1.5 text-xs shrink-0">
              {sendingTest ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Enviar teste
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
