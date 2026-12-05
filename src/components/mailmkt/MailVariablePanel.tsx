import { useMemo, useState } from "react";
import { Check, Copy, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { extractTemplateVariables, type MailFlowNode } from "@/lib/mailmkt/core";

export interface FlowCustomVariable {
  name: string;
  example: string;
  description?: string;
}

export interface VariableChoice {
  name: string;
  token: string;
  example: string;
  source: string;
  custom?: boolean;
}

const DEFAULT_CHOICES: VariableChoice[] = [
  { name: "nome", token: "{{nome|cliente}}", example: "Maria Silva", source: "Contato" },
  { name: "email", token: "{{email}}", example: "cliente@exemplo.com", source: "Contato" },
  { name: "produto", token: "{{produto}}", example: "Produto Premium", source: "Pedido / Oferta" },
  { name: "valor", token: "{{valor}}", example: "197,00", source: "Pedido / Oferta" },
  { name: "checkout_url", token: "{{checkout_url}}", example: "https://seusite.com/checkout", source: "Link de retorno" },
  { name: "cupom", token: "{{cupom|VOLTA10}}", example: "VOLTA10", source: "Promoção" },
];

export function buildVariableChoices(
  customVariables: FlowCustomVariable[],
  nodes: MailFlowNode[],
  previewVars?: Record<string, unknown>,
): VariableChoice[] {
  const map = new Map<string, VariableChoice>();
  for (const c of DEFAULT_CHOICES) map.set(c.name, c);

  for (const v of customVariables) {
    map.set(v.name, {
      name: v.name,
      token: v.example ? `{{${v.name}|${v.example}}}` : `{{${v.name}}}`,
      example: v.example || v.description || "personalizada",
      source: "Criada no fluxo",
      custom: true,
    });
  }

  for (const detected of extractTemplateVariables(nodes)) {
    if (!map.has(detected)) {
      const val = previewVars?.[detected];
      map.set(detected, {
        name: detected,
        token: `{{${detected}}}`,
        example: val ? String(val) : "",
        source: "Usada no fluxo",
      });
    }
  }

  if (previewVars) {
    for (const [k, v] of Object.entries(previewVars)) {
      if (!map.has(k) && (typeof v === "string" || typeof v === "number")) {
        map.set(k, {
          name: k,
          token: `{{${k}}}`,
          example: String(v).slice(0, 80),
          source: "JSON da prévia",
        });
      }
    }
  }

  return Array.from(map.values());
}

interface MailVariablePanelProps {
  customVariables: FlowCustomVariable[];
  nodes: MailFlowNode[];
  previewVars?: Record<string, unknown>;
  onAddVariable: (item: FlowCustomVariable) => void;
  onRemoveVariable: (name: string) => void;
  onInsertToken?: (token: string) => void;
}

export function MailVariablePanel({
  customVariables,
  nodes,
  previewVars,
  onAddVariable,
  onRemoveVariable,
  onInsertToken,
}: MailVariablePanelProps) {
  const [name, setName] = useState("");
  const [example, setExample] = useState("");
  const [description, setDescription] = useState("");
  const [localError, setLocalError] = useState("");
  const [copiedJson, setCopiedJson] = useState(false);

  const choices = useMemo(
    () => buildVariableChoices(customVariables, nodes, previewVars),
    [customVariables, nodes, previewVars],
  );

  const sampleJson = useMemo(() => {
    const obj: Record<string, string> = {};
    for (const c of choices) {
      obj[c.name] = c.example || `valor_${c.name}`;
    }
    return JSON.stringify(obj, null, 2);
  }, [choices]);

  const handleAdd = () => {
    const clean = name.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(clean)) {
      setLocalError("Use letras, números e _; comece por uma letra ou _.");
      return;
    }
    if (customVariables.some((v) => v.name === clean)) {
      setLocalError("Esta variável já foi criada neste fluxo.");
      return;
    }
    if (customVariables.length >= 30) {
      setLocalError("Limite de 30 variáveis personalizadas por fluxo.");
      return;
    }
    onAddVariable({ name: clean, example: example.trim(), description: description.trim() });
    setName("");
    setExample("");
    setDescription("");
    setLocalError("");
  };

  return (
    <section className="border-t border-b border-border/60 py-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <strong className="text-xs font-semibold text-foreground">Variáveis do e-mail</strong>
        <span className="text-[10px] text-muted-foreground font-mono">{choices.length} disponíveis</span>
      </div>

      <p className="text-[11px] text-muted-foreground leading-relaxed">
        Clique em <strong>Inserir</strong> para colocar <code className="text-primary font-mono">{"{{...}}"}</code> no assunto ou corpo onde o cursor estiver.
      </p>

      <div className="max-h-[190px] overflow-y-auto space-y-1.5 pr-0.5">
        {choices.map((c) => (
          <div
            key={c.name}
            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-border/60 bg-background/40"
          >
            <div className="min-w-0">
              <code className="block text-[11px] font-mono text-primary truncate">{c.token}</code>
              <small className="block text-[10px] text-muted-foreground truncate">
                {c.source}
                {c.example ? ` · Ex.: ${c.example}` : ""}
              </small>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {onInsertToken && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onInsertToken(c.token)}
                  className="h-6 px-2 text-[10px] border-primary/30 text-primary hover:bg-primary/15"
                >
                  Inserir
                </Button>
              )}
              {c.custom && (
                <button
                  type="button"
                  onClick={() => onRemoveVariable(c.name)}
                  aria-label={`Remover ${c.name}`}
                  className="p-1 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <details className="rounded-lg border border-border/50 bg-background/30 p-2.5">
        <summary className="cursor-pointer text-[11px] font-semibold text-foreground/90 select-none flex items-center gap-1.5">
          <Plus className="h-3.5 w-3.5 text-primary" /> Criar variável personalizada
        </summary>
        <div className="space-y-2 pt-2.5">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome (ex: cupom_vip)"
            maxLength={60}
            className="h-7 text-xs font-mono bg-background/60"
          />
          <Input
            value={example}
            onChange={(e) => setExample(e.target.value)}
            placeholder="Exemplo na prévia (ex: VIP20)"
            maxLength={200}
            className="h-7 text-xs bg-background/60"
          />
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descrição opcional"
            maxLength={200}
            className="h-7 text-xs bg-background/60"
          />
          {localError && <p className="text-[10px] text-destructive">{localError}</p>}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleAdd}
            className="w-full h-7 text-[11px] gap-1 border-primary/30 text-primary"
          >
            <Plus className="h-3 w-3" /> Adicionar variável
          </Button>
        </div>
      </details>

      <details className="rounded-lg border border-border/50 bg-background/30 p-2.5">
        <summary className="cursor-pointer text-[11px] font-semibold text-muted-foreground select-none">
          Formato JSON esperado pelo fluxo
        </summary>
        <div className="space-y-2 pt-2">
          <pre className="p-2.5 rounded-md border border-border bg-background/80 text-[10px] font-mono text-foreground/90 overflow-x-auto max-h-[160px]">
            {sampleJson}
          </pre>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              void navigator.clipboard.writeText(sampleJson);
              setCopiedJson(true);
              setTimeout(() => setCopiedJson(false), 1800);
            }}
            className="h-7 text-[11px] gap-1"
          >
            {copiedJson ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
            {copiedJson ? "JSON copiado" : "Copiar JSON"}
          </Button>
        </div>
      </details>
    </section>
  );
}
