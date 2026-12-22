// Shared dashboard building blocks so every section looks and behaves the same:
// one section header, one period switch, one campaign label and one copy button.
import { useState, type ReactNode } from "react";
import { Check, Copy, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { splitCampaign } from "@/lib/campaign-label";

export function SectionHead({ icon: Icon, eyebrow, title, subtitle, badge, actions }: { icon: LucideIcon; eyebrow?: string; title: ReactNode; subtitle?: ReactNode; badge?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="nb-head">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="nb-head-icon" aria-hidden><Icon className="h-4 w-4" /></span>
        <div className="min-w-0">
          {eyebrow && <p className="nb-eyebrow">{eyebrow}</p>}
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight">{title}{badge}</h2>
          {subtitle && <p suppressHydrationWarning className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Segmented control with a sliding pill. `value` outside `options` (e.g. a custom range) hides the pill. */
export function PeriodPill<T extends string | number>({ options, value, onChange, label = "Período", disabled = false }: { options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; label?: string; disabled?: boolean }) {
  const idx = options.findIndex((o) => o.value === value);
  return (
    <div className={`cmd-period ${disabled ? "pointer-events-none opacity-50" : ""}`} role="group" aria-label={label} style={{ ["--i" as string]: Math.max(0, idx), ["--n" as string]: options.length }}>
      <span className="cmd-period-pill" aria-hidden style={{ opacity: idx < 0 ? 0 : 1 }} />
      {options.map((o) => (
        <button key={String(o.value)} type="button" onClick={() => onChange(o.value)} aria-pressed={o.value === value} className="cmd-period-btn">
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function useCopy(message = "Nome da campanha copiado") {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      toast.success(message);
      window.setTimeout(() => setCopied((c) => (c === text ? null : c)), 1600);
    } catch {
      toast.error("Não foi possível copiar");
    }
  };
  return { copied, copy };
}

export function CopyButton({ text, copied, onCopy, className = "", label = "Copiar nome da campanha" }: { text: string; copied: boolean; onCopy: (t: string) => void; className?: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onCopy(text); }}
      aria-label={label}
      title="Copiar nome completo"
      className={`h-6 w-6 shrink-0 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 transition ${className}`}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

export function CampaignName({ raw, className = "", lines = 1 }: { raw: string; className?: string; lines?: 1 | 2 }) {
  const { label, id } = splitCampaign(raw);
  return (
    <span data-sensitive className={`min-w-0 ${className}`} title={raw}>
      <span className={lines === 2 ? "line-clamp-2 break-words" : "truncate block"}>{label}</span>
      {id && <span className="block font-mono text-xs text-muted-foreground/70 truncate">ID {id}</span>}
    </span>
  );
}
