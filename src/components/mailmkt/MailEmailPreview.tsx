import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Monitor, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { interpolateTemplate, looksLikeHtmlDocument, renderEmailHtml } from "@/lib/mailmkt/core";

interface MailEmailPreviewProps {
  subject: string;
  body: string;
  bodyMode: "visual" | "html";
  preheader?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  previewVars: Record<string, unknown>;
}

function buildDocument(props: MailEmailPreviewProps) {
  const effectiveMode =
    props.bodyMode === "html" || looksLikeHtmlDocument(props.body) ? "html" : "visual";
  const effectiveBody =
    props.body.trim() ||
    (effectiveMode === "html" ? "<p style=\"color:#334155\">O conteúdo do e-mail aparece aqui.</p>" : "O conteúdo do e-mail aparece aqui.");

  const { html } = renderEmailHtml({
    body: effectiveBody,
    bodyMode: effectiveMode,
    preheader: props.preheader,
    ctaLabel: props.ctaLabel,
    ctaUrl: props.ctaUrl,
    vars: props.previewVars,
  });

  if (effectiveMode === "html" && /<html[\s>]/i.test(html)) {
    return html;
  }
  if (effectiveMode === "html") {
    return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;margin:20px;color:#1e293b;background:#ffffff;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style></head><body>${html}</body></html>`;
  }
  return html;
}

export function MailEmailPreview(props: MailEmailPreviewProps) {
  const [open, setOpen] = useState(false);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const subjectResolved = useMemo(
    () => interpolateTemplate(props.subject || "", props.previewVars) || "Seu assunto aparece aqui",
    [props.subject, props.previewVars],
  );

  const documentHtml = useMemo(
    () => buildDocument(props),
    [props.body, props.bodyMode, props.preheader, props.ctaLabel, props.ctaUrl, props.previewVars],
  );

  return (
    <>
      <div className="mail-preview-card rounded-xl border border-border bg-background/50 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <small className="text-[10px] font-semibold uppercase tracking-wider text-primary">
            PRÉVIA DO E-MAIL
          </small>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setOpen(true)}
            title="Ampliar prévia"
            className="h-6 px-2 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
          >
            <Maximize2 className="h-3.5 w-3.5" /> Ampliar
          </Button>
        </div>

        <div className="text-xs font-medium text-foreground truncate" title={subjectResolved}>
          {subjectResolved}
        </div>

        <SwapFrame
          title="Prévia do corpo do e-mail"
          html={documentHtml}
          className="w-full h-[210px] rounded-lg border border-border bg-white"
        />

        <p className="text-[10px] text-muted-foreground">
          O link de descadastro e o disparo rodam no código do seu projeto via Prompt de implementação.
        </p>
      </div>

      {open &&
        createPortal(
          <div
            className="mail-preview-overlay"
            role="presentation"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <section
              className="mail-preview-dialog"
              role="dialog"
              aria-modal="true"
              aria-label="Prévia ampliada do e-mail"
            >
              <header className="mail-preview-dialog-header">
                <div className="min-w-0">
                  <small className="block text-[10px] font-semibold uppercase tracking-wider text-primary">
                    NEBULA / PRÉVIA DO E-MAIL
                  </small>
                  <h2 className="text-base font-semibold text-foreground truncate mt-0.5">{subjectResolved}</h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant={device === "desktop" ? "secondary" : "ghost"}
                    onClick={() => setDevice("desktop")}
                    className="h-8 text-xs gap-1.5"
                  >
                    <Monitor className="h-3.5 w-3.5" /> Desktop
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={device === "mobile" ? "secondary" : "ghost"}
                    onClick={() => setDevice("mobile")}
                    className="h-8 text-xs gap-1.5"
                  >
                    <Smartphone className="h-3.5 w-3.5" /> Celular
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setOpen(false)}
                    aria-label="Fechar prévia"
                    className="h-8 w-8 ml-1"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </header>

              <div className="mail-preview-sheet">
                <SwapFrame
                  title="Prévia ampliada do e-mail"
                  html={documentHtml}
                  className={device === "mobile" ? "is-mobile" : ""}
                />
              </div>

              <footer className="border-t border-border px-5 py-2.5 text-[11px] text-muted-foreground">
                Prévia do HTML no navegador. Alguns clientes de e-mail podem renderizar fontes e sombras de forma diferente.
              </footer>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}

// Loads each new preview in a hidden frame and swaps it in once ready, so typing never flashes white.
function SwapFrame({ html, title, className, style }: { html: string; title: string; className?: string; style?: import("react").CSSProperties }) {
  const [frames, setFrames] = useState<[string, string]>(() => [html, ""]);
  const [active, setActive] = useState(0);
  useEffect(() => {
    setFrames((prev) => {
      if (prev[active] === html) return prev;
      const copy: [string, string] = [prev[0], prev[1]];
      copy[active === 0 ? 1 : 0] = html;
      return copy;
    });
  }, [html, active]);
  return (
    <div style={{ display: "contents" }}>
      {[0, 1].map((i) => (
        <iframe
          key={i}
          title={title}
          sandbox=""
          referrerPolicy="no-referrer"
          aria-hidden={i !== active}
          srcDoc={frames[i]}
          className={className}
          style={i === active ? style : { ...style, position: "absolute", left: -99999, top: 0, visibility: "hidden", pointerEvents: "none" }}
          onLoad={() => {
            if (i !== active && frames[i] === html) setActive(i);
          }}
        />
      ))}
    </div>
  );
}
