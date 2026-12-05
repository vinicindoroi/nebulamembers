import { useMemo, useState, type FormEvent } from "react";
import { AlertCircle, Check, Clock3, Loader2, Play, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  reachableNodeIds,
  type MailFlowRecord,
} from "@/lib/mailmkt/core";

interface MailFlowTestDialogProps {
  flow: MailFlowRecord;
  defaultEmail: string;
  onClose: () => void;
  onEditCanvas: () => void;
  onRunTest: (params: {
    flowId: string;
    email: string;
    name: string;
    variables: Record<string, unknown>;
    skipWaits: boolean;
  }) => Promise<{ enrollmentId?: string; status?: string; emailsSent?: number; error?: string }>;
}

export function MailFlowTestDialog({
  flow,
  defaultEmail,
  onClose,
  onEditCanvas,
  onRunTest,
}: MailFlowTestDialogProps) {
  const [to, setTo] = useState(defaultEmail);
  const [name, setName] = useState("Contato Teste");
  const [skipWaits, setSkipWaits] = useState(true);
  const [sample, setSample] = useState(() =>
    JSON.stringify(
      {
        produto: "Produto Premium",
        valor: "197.00",
        checkout_url: "https://seusite.com/checkout",
        cupom: "VOLTA10",
      },
      null,
      2,
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ status?: string; emailsSent?: number; error?: string } | null>(null);

  const nodes = flow.nodes ?? [];
  const edges = flow.edges ?? [];

  const { ignoredLabels, openSplits, hasEmail } = useMemo(() => {
    const reachable = reachableNodeIds(nodes, edges);
    const ignored = nodes.filter((n) => !reachable.has(n.id));
    const open = nodes.filter(
      (n) =>
        n.type === "split" &&
        reachable.has(n.id) &&
        (!edges.some((e) => e.source === n.id && e.sourceHandle === "a") ||
          !edges.some((e) => e.source === n.id && e.sourceHandle === "b")),
    );
    return {
      ignoredLabels: ignored.map((n) => `#${nodes.indexOf(n) + 1} ${String(n.data.label || n.type)}`),
      openSplits: open,
      hasEmail: nodes.some((n) => reachable.has(n.id) && n.type === "email"),
    };
  }, [nodes, edges]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    let parsed: Record<string, unknown>;
    try {
      const raw = JSON.parse(sample);
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error();
      parsed = raw as Record<string, unknown>;
    } catch {
      setError("Os dados do evento precisam ser um objeto JSON válido.");
      return;
    }

    setBusy(true);
    try {
      const res = await onRunTest({
        flowId: flow.id,
        email: to.trim(),
        name: name.trim(),
        variables: parsed,
        skipWaits,
      });
      setResult(res);
      if (res.error) {
        setError(res.error);
      } else {
        toast.success(`Teste executado! ${res.emailsSent ?? 0} e-mail(s) disparado(s).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao executar teste.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="mail-preview-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="nebula-test-dialog" role="dialog" aria-modal="true" aria-labelledby="nebula-flow-test-title">
        <header className="nebula-test-header">
          <div>
            <span>NEBULA / TESTE REAL DO FLUXO</span>
            <h2 id="nebula-flow-test-title">{flow.name}</h2>
            <p>Execute esta automação para um contato e valide cada bloco com seu Resend.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </header>

        {!result ? (
          <form onSubmit={handleSubmit} className="nebula-test-body space-y-4">
            <div className="rounded-lg border border-primary/30 bg-primary/10 p-3 flex items-start gap-2.5 text-xs text-foreground">
              <AlertCircle size={16} className="text-primary shrink-0 mt-0.5" />
              <p>
                {hasEmail
                  ? "Os e-mails serão enviados usando a API Key do Resend conectada na sua conta. "
                  : "Adicione ao menos um bloco de e-mail para disparar mensagens. "}
                O teste roda mesmo com o fluxo em rascunho.
              </p>
            </div>

            {(ignoredLabels.length > 0 || openSplits.length > 0) && (
              <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 flex items-start gap-2.5 text-xs text-warning">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <p>
                  <strong>Nem todos os blocos estão conectados.</strong> O teste seguirá apenas o caminho ligado ao gatilho.
                  {ignoredLabels.length > 0 && ` Blocos desconectados: ${ignoredLabels.join(", ")}.`}
                  {openSplits.length > 0 && " Há saída A/B sem conexão."}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="nebula-insp-field">
                <span>E-mail de destino</span>
                <input
                  type="email"
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  placeholder="seu@email.com"
                />
              </label>
              <label className="nebula-insp-field">
                <span>Nome do contato</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nome para variáveis"
                />
              </label>
            </div>

            <label className="nebula-insp-field">
              <span>Dados do evento (JSON para variáveis e condições)</span>
              <textarea rows={6} spellCheck={false} value={sample} onChange={(e) => setSample(e.target.value)} className="font-mono text-xs" />
            </label>

            <label className="flex items-center gap-2.5 text-xs text-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={skipWaits}
                onChange={(e) => setSkipWaits(e.target.checked)}
                className="accent-[var(--primary)]"
              />
              <span>Ignorar esperas (delays) neste teste para executar os e-mails agora</span>
            </label>

            {error && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-border">
              {error && (
                <Button type="button" variant="outline" size="sm" onClick={onEditCanvas}>
                  Abrir canvas para corrigir
                </Button>
              )}
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" size="sm" disabled={busy || nodes.length === 0} className="gap-1.5 bg-primary text-primary-foreground">
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                {busy ? "Executando..." : "Executar teste real"}
              </Button>
            </div>
          </form>
        ) : (
          <div className="nebula-test-body space-y-4">
            <div className="rounded-lg border border-primary/30 bg-primary/10 p-3.5 flex items-start gap-2.5 text-xs">
              {result.status === "waiting" ? (
                <Clock3 size={17} className="text-warning shrink-0 mt-0.5" />
              ) : (
                <Check size={17} className="text-primary shrink-0 mt-0.5" />
              )}
              <div>
                <strong>
                  {result.status === "waiting"
                    ? "Fluxo pausado em uma etapa de espera."
                    : result.status === "failed"
                    ? "Execução terminou com erro."
                    : "Execução concluída!"}
                </strong>
                <p className="text-muted-foreground mt-0.5">
                  Destino: <strong>{to}</strong> · {result.emailsSent ?? 0} e-mail(s) aceito(s) pelo Resend. Confira os detalhes na aba <strong>Envios</strong>.
                </p>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-border">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Fechar
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setResult(null);
                  setError("");
                }}
              >
                Novo teste
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
