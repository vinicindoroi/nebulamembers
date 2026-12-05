import { useMemo, useState } from "react";
import { Code2, FileText, Monitor, Smartphone, Check, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { escapeHtml, renderEmailHtml, interpolateTemplate, type EmailNodeData } from "@/lib/mailmkt/core";

const previewVars = { nome: "Maria Silva", produto: "Produto Premium", valor: "197,00", checkout_url: "https://seusite.com/checkout", cupom: "VOLTA10" };

export function EmailBodyStudio({ data, onApply, onClose }: {
  data: EmailNodeData;
  onApply: (patch: { body: string; bodyMode: "visual" | "html" }) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"visual" | "html">(data.bodyMode === "html" ? "html" : "visual");
  const [mobile, setMobile] = useState(false);
  const [drafts, setDrafts] = useState(() => {
    // Preserve placeholders (including fallbacks) when generating editable HTML.
    const vars: Record<string, string> = {};
    for (const field of [data.body, data.preheader ?? "", data.ctaLabel ?? "", data.ctaUrl ?? ""]) {
      for (const match of field.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)(?:\s*\|[^}]*)?\s*\}\}/g)) {
        const key = match[1];
        if (key) vars[key] = match[0];
      }
    }
    const rendered = renderEmailHtml({ ...data, vars, ...(data.bodyMode !== "html" && data.ctaUrl ? { ctaUrl: "https://nebula-email-cta.invalid" } : {}) });
    const html = rendered.html.replace("https://nebula-email-cta.invalid", escapeHtml(data.ctaUrl ?? ""));
    return { visual: data.bodyMode === "html" ? rendered.text : data.body, html: data.bodyMode === "html" ? data.body : html };
  });
  const body = drafts[mode];
  const preview = useMemo(() => renderEmailHtml({ ...data, body, bodyMode: mode, vars: previewVars }), [data, body, mode]);

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="mail-email-studio !z-[100] !max-w-[1320px] !gap-0 !p-0" aria-describedby={undefined}>
        <DialogHeader className="border-b border-border p-5 pr-12">
          <DialogTitle className="flex items-center gap-3 text-base"><Mail className="h-5 w-5 text-primary" /><span><span className="block text-[10px] text-primary mb-1">NEBULA / E-MAIL</span>{data.label || "Corpo do e-mail"}</span></DialogTitle>
        </DialogHeader>
        <div className="mail-email-columns">
          <section className="flex min-w-0 flex-col border-r border-border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3">
              <div className="flex gap-1" role="group" aria-label="Formato do e-mail">
                <Button variant={mode === "visual" ? "secondary" : "ghost"} size="sm" aria-pressed={mode === "visual"} onClick={() => setMode("visual")}><FileText className="h-4 w-4" />Texto</Button>
                <Button variant={mode === "html" ? "secondary" : "ghost"} size="sm" aria-pressed={mode === "html"} onClick={() => setMode("html")}><Code2 className="h-4 w-4" />HTML</Button>
              </div>
              <span className="text-[10px] text-muted-foreground tabular-nums">{body.split("\n").length} linhas</span>
            </div>
            <Textarea aria-label={mode === "html" ? "Editor HTML do e-mail" : "Editor de texto do e-mail"} spellCheck={mode !== "html"} value={body} onChange={(event) => setDrafts((current) => ({ ...current, [mode]: event.target.value }))} className={`mail-email-source !rounded-none !border-0 !shadow-none !resize-none p-5 text-sm leading-6 ${mode === "html" ? "font-mono" : ""}`} />
          </section>
          <section className="flex min-w-0 flex-col bg-muted/20">
            <div className="flex items-center justify-between border-b border-border p-3">
              <span className="text-xs font-semibold">Prévia</span>
              <div className="flex gap-1">
                <Button variant={!mobile ? "secondary" : "ghost"} size="icon" title="Prévia no computador" aria-label="Prévia no computador" aria-pressed={!mobile} onClick={() => setMobile(false)}><Monitor className="h-4 w-4" /></Button>
                <Button variant={mobile ? "secondary" : "ghost"} size="icon" title="Prévia no celular" aria-label="Prévia no celular" aria-pressed={mobile} onClick={() => setMobile(true)}><Smartphone className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="border-b border-border px-4 py-3 text-xs break-words"><span className="text-muted-foreground">Assunto: </span>{interpolateTemplate(data.subject, previewVars)}</div>
            <div className="mail-email-preview p-4"><iframe title="Prévia ao vivo do e-mail" sandbox="" referrerPolicy="no-referrer" srcDoc={preview.html} className={`mail-email-frame ${mobile ? "is-mobile" : ""}`} /></div>
          </section>
        </div>
        <div className="flex justify-end gap-2 border-t border-border p-4">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={() => { onApply({ body, bodyMode: mode }); onClose(); }}><Check className="h-4 w-4" />Aplicar ao e-mail</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}