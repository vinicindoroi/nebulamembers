import { useMemo, useState, type ReactNode } from "react";
import { BookOpen, Copy, Link2, Mail, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { buildFlowImplementationPrompt, type MailFlowRecord, type MailPromptTarget } from "@/lib/mailmkt/core";

const UTM_SNIPPET = `const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_term', 'utm_content'];
const params = new URLSearchParams(window.location.search);
const saved = JSON.parse(sessionStorage.getItem('nebula_utm') || '{}');
for (const key of keys) {
  if (params.has(key)) saved[key] = params.get(key);
}
sessionStorage.setItem('nebula_utm', JSON.stringify(saved));`;

export function MailPromptPanel({
  flows,
  selectedFlowId,
  onSelectFlow,
}: {
  flows: MailFlowRecord[];
  selectedFlowId: string | null;
  onSelectFlow: (id: string) => void;
}) {
  const flow = flows.find((f) => f.id === selectedFlowId) ?? flows[0] ?? null;
  const [notes, setNotes] = useState("");
  const [target, setTarget] = useState<MailPromptTarget>("worker-checkout");
  const prompt = useMemo(() => (flow ? buildFlowImplementationPrompt(flow, notes, target) : ""), [flow, notes, target]);

  const [showPrompt, setShowPrompt] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(prompt);
    toast.success("Prompt copiado! Agora cole na IA do seu projeto.");
  };
  const Step = ({ n, title, hint, children }: { n: number; title: string; hint: string; children: ReactNode }) => (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
      <span className="h-7 w-7 rounded-full bg-primary/15 border border-primary/40 text-primary grid place-items-center text-xs font-bold">{n}</span>
      <div className="min-w-0 space-y-2">
        <div>
          <strong className="block text-sm">{title}</strong>
          <span className="block text-xs text-muted-foreground">{hint}</span>
        </div>
        {children}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {!flow ? (
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Crie um fluxo na aba <strong>Automações</strong> primeiro para gerar o prompt de implementação.
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card p-5 space-y-5 max-w-3xl">
          <div>
            <h2 className="text-base font-semibold">Colocar o fluxo pra funcionar</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              3 passos. A IA do seu projeto faz o resto, usando a sua conta Resend.
            </p>
          </div>

          <Step n={1} title="Qual fluxo?" hint="Escolha a sequência de e-mails que você montou.">
            <Select value={flow.id} onValueChange={onSelectFlow}>
              <SelectTrigger className="max-w-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                {flows.map((f) => (
                  <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Step>

          <Step n={2} title="Onde vai rodar?" hint="Na dúvida, use o Worker do checkout que você já tem.">
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Onde vai rodar">
              {([
                ["worker-checkout", "Worker do checkout", "Junta com o que já existe"],
                ["worker-new", "Worker novo", "Um Worker só pros e-mails"],
                ["generic", "Outro lugar", "Lovable, Node, etc."],
              ] as const).map(([v, t, d]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={target === v}
                  onClick={() => setTarget(v)}
                  className={`rounded-lg border p-3 text-left transition-colors ${target === v ? "border-primary bg-primary/10" : "border-border bg-background/50 hover:border-primary/50"}`}
                >
                  <strong className="block text-xs">{t}</strong>
                  <span className="block text-[11px] text-muted-foreground">{d}</span>
                </button>
              ))}
            </div>
          </Step>

          <Step n={3} title="Copie e cole na IA do seu projeto" hint="Lovable, Cursor, Claude ou Codex. Ela cria os e-mails, as esperas e as condições.">
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={copy} className="gap-1.5 bg-primary text-primary-foreground">
                <Copy className="h-4 w-4" /> Copiar prompt
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowPrompt((v) => !v)}>
                {showPrompt ? "Esconder prompt" : "Ver prompt"}
              </Button>
            </div>
            <Textarea
              placeholder="Quer dizer algo a mais pra IA? (opcional) Ex: dispare quando o pagamento for aprovado"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="text-xs"
            />
            {showPrompt && (
              <pre className="max-h-[46vh] overflow-auto rounded-xl border border-border bg-background/70 p-4 text-xs whitespace-pre-wrap leading-relaxed">
                {prompt}
              </pre>
            )}
          </Step>
        </div>
      )}

      <button type="button" onClick={() => setShowGuide((v) => !v)} className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4">
        {showGuide ? "Esconder dicas avançadas" : "Dicas avançadas (UTMs e variáveis)"}
      </button>
      {showGuide && (
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-start gap-3">
          <span className="h-9 w-9 rounded-lg bg-primary/15 border border-primary/30 text-primary grid place-items-center shrink-0">
            <BookOpen size={18} />
          </span>
          <div>
            <span className="block text-[10px] font-semibold tracking-wider text-primary uppercase">
              GUIA DE INSTRUMENTAÇÃO
            </span>
            <h3 className="text-base font-semibold">Da campanha ao link do e-mail</h3>
            <p className="text-xs text-muted-foreground">
              Capture a origem do lead, envie junto com o evento no seu backend e personalize os e-mails com segurança.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-lg border border-border/70 bg-background/50 p-3.5 space-y-1">
            <span className="text-sm font-bold text-primary font-mono">01</span>
            <strong className="block text-xs">Capture</strong>
            <p className="text-[11px] text-muted-foreground">Leia as UTMs na página de entrada e salve nos metadados do pedido.</p>
          </div>
          <div className="rounded-lg border border-border/70 bg-background/50 p-3.5 space-y-1">
            <span className="text-sm font-bold text-primary font-mono">02</span>
            <strong className="block text-xs">Agende</strong>
            <p className="text-[11px] text-muted-foreground">Salve o contato na fila do seu servidor para respeitar delays e A/B.</p>
          </div>
          <div className="rounded-lg border border-border/70 bg-background/50 p-3.5 space-y-1">
            <span className="text-sm font-bold text-primary font-mono">03</span>
            <strong className="block text-xs">Personalize</strong>
            <p className="text-[11px] text-muted-foreground">Substitua os tokens {"{{nome}}"}, {"{{produto}}"} e links dinamicamente.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <article className="rounded-lg border border-border/70 bg-background/40 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                <Link2 size={14} className="text-primary" /> Capturar UTMs na página de entrada
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-[11px] gap-1"
                onClick={() => {
                  void navigator.clipboard.writeText(UTM_SNIPPET);
                  toast.success("Código UTM copiado!");
                }}
              >
                <Copy size={12} /> Copiar
              </Button>
            </div>
            <pre className="p-3 rounded-lg border border-border bg-background/80 text-[10px] font-mono overflow-x-auto">
              {UTM_SNIPPET}
            </pre>
          </article>

          <article className="rounded-lg border border-border/70 bg-background/40 p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <ShieldCheck size={14} className="text-primary" /> Tokens suportados nos fluxos
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-2 rounded border border-border/60 bg-background/60">
                <code className="text-primary font-mono">{"{{nome|cliente}}"}</code>
                <span className="block text-[10px] text-muted-foreground mt-0.5">Nome com fallback</span>
              </div>
              <div className="p-2 rounded border border-border/60 bg-background/60">
                <code className="text-primary font-mono">{"{{email}}"}</code>
                <span className="block text-[10px] text-muted-foreground mt-0.5">E-mail do lead</span>
              </div>
              <div className="p-2 rounded border border-border/60 bg-background/60">
                <code className="text-primary font-mono">{"{{checkout_url}}"}</code>
                <span className="block text-[10px] text-muted-foreground mt-0.5">Link de retorno</span>
              </div>
              <div className="p-2 rounded border border-border/60 bg-background/60">
                <code className="text-primary font-mono">{"{{cupom|VOLTA10}}"}</code>
                <span className="block text-[10px] text-muted-foreground mt-0.5">Cupom promocional</span>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 pt-1">
              <Mail size={13} className="text-primary shrink-0" /> Crie quantas variáveis quiser direto no Construtor Visual!
            </p>
          </article>
        </div>
      </section>
      )}
    </div>
  );
}
