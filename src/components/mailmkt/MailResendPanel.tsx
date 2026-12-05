import React, { useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, Globe, KeyRound, Loader2, Mail, RefreshCw, Send, ShieldCheck, AlertTriangle } from "lucide-react";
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
      toast.success("Configurações do Resend salvas!");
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
        subject: "Teste de integração Resend — Nebula MailMKT",
        body: "Oi {{nome}}!\n\nSe este e-mail chegou na sua caixa de entrada, sua API do Resend está conectada e pronta para disparar seus fluxos.",
        bodyMode: "visual",
        fromName,
        fromEmail,
        replyTo,
        apiKeyOverride: apiKeyInput.trim() || undefined,
      });
      toast.success("E-mail de teste disparado via Resend!");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao disparar e-mail de teste.");
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Credentials & Default Sender */}
      <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border/60">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">Credenciais da API Resend</h2>
          </div>
          {config.hasApiKey ? (
            <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">
              Chave conectada ({config.maskedApiKey})
            </Badge>
          ) : (
            <Badge variant="outline" className="text-[10px] text-amber-400 border-amber-500/40">
              Não configurada
            </Badge>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label className="text-xs text-muted-foreground">
              API Key do Resend {config.hasApiKey ? "(deixe vazio para manter a atual)" : ""}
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
          <p className="text-[11px] text-muted-foreground">
            Pegue sua chave em <span className="font-mono text-foreground">resend.com/api-keys</span>. A chave fica protegida no servidor (nunca é exposta no navegador depois de salva).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Nome do Remetente (From Name)</Label>
            <Input
              placeholder="Ex: Lucas | Minha Marca"
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              className="h-9 text-xs bg-background/50"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">E-mail Remetente (From Email)</Label>
            <Input
              placeholder="Ex: contato@seudominio.com"
              value={fromEmail}
              onChange={(e) => setFromEmail(e.target.value)}
              className="h-9 text-xs font-mono bg-background/50"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Reply-To (opcional — para onde vão as respostas)</Label>
          <Input
            placeholder="Ex: suporte@seudominio.com"
            value={replyTo}
            onChange={(e) => setReplyTo(e.target.value)}
            className="h-9 text-xs font-mono bg-background/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <Button onClick={handleSave} disabled={saving} className="gap-1.5 text-xs h-9 bg-primary text-primary-foreground">
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
            Salvar Conexão Resend
          </Button>
          <Button variant="outline" onClick={handleTestConnection} disabled={testingConn} className="gap-1.5 text-xs h-9">
            {testingConn ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Validar Chave & Domínios
          </Button>
        </div>
      </div>

      {/* Right: Domains Status & Quick Test Email */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-border/60">
            <Globe className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Domínios no Resend</h3>
          </div>

          {!connResult ? (
            <p className="text-xs text-muted-foreground leading-relaxed">
              Clique em <strong>Validar Chave & Domínios</strong> para conferir quais domínios já estão verificados (SPF/DKIM) na sua conta Resend.
            </p>
          ) : !connResult.ok ? (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{connResult.error}</span>
            </div>
          ) : connResult.sendingOnly ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 space-y-1">
              <div className="font-medium flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" /> Chave ativa (Sending Access)
              </div>
              <p className="text-[11px] opacity-85">
                Sua API key tem permissão apenas de envio — por segurança o Resend não lista domínios nessa chave, mas ela já dispara e-mails normalmente.
              </p>
            </div>
          ) : connResult.domains.length === 0 ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
              <div className="font-medium">Nenhum domínio cadastrado ainda</div>
              <p className="text-[11px] opacity-85">
                Adicione seu domínio em resend.com/domains. Enquanto testa, o Resend só permite enviar de <code className="font-mono">onboarding@resend.dev</code> para o mesmo e-mail da sua conta.
              </p>
            </div>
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
                  <Badge
                    variant="outline"
                    className={
                      dom.status === "verified"
                        ? "border-emerald-500/40 text-emerald-400 text-[10px]"
                        : "border-amber-500/40 text-amber-400 text-[10px]"
                    }
                  >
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
            <h3 className="text-sm font-semibold">Disparo Rápido de Teste</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Envia um e-mail real usando seu remetente configurado para validar entrega imediata.
          </p>
          <div className="flex items-center gap-2">
            <Input
              placeholder="seuemail@dominio.com"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              className="h-9 text-xs bg-background/50"
            />
            <Button onClick={handleQuickSend} disabled={sendingTest} size="sm" className="h-9 gap-1.5 text-xs shrink-0">
              {sendingTest ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Enviar Teste
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
