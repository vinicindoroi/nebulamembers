import { MousePointerClick, Sparkles } from "lucide-react";
import { FUNNEL_TEMPLATES, type FunnelTemplate } from "@/lib/funnel-templates";
import { iconMap } from "./FunnelNodeTypes";

/** Aparece no canvas vazio: começar por um modelo pronto ou arrastar blocos da biblioteca. */
export function FunnelStarter({ onPick }: { onPick: (t: FunnelTemplate) => void }) {
  return (
    <div className="funnel-starter" role="region" aria-label="Começar funil">
      <div className="funnel-starter-card">
        <span className="funnel-starter-icon" aria-hidden><Sparkles className="h-5 w-5" /></span>
        <h2 className="text-lg font-semibold tracking-tight">Comece seu funil</h2>
        <p className="mt-1 text-sm text-muted-foreground">Escolha um modelo para começar já com os blocos ligados. Depois é só editar, trocar ou apagar.</p>
        <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {FUNNEL_TEMPLATES.map((t) => (
            <button key={t.id} type="button" onClick={() => onPick(t)} className="funnel-starter-tpl">
              <span className="flex items-center -space-x-1.5" aria-hidden>
                {t.steps.slice(0, 5).map(([type], i) => {
                  const Icon = iconMap[type];
                  return (
                    <span key={i} className="funnel-starter-chip" style={{ zIndex: 10 - i }}>
                      {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
                    </span>
                  );
                })}
              </span>
              <span className="mt-2.5 block text-sm font-semibold">{t.name}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{t.description}</span>
            </button>
          ))}
        </div>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <MousePointerClick className="h-3.5 w-3.5" /> Ou arraste blocos da biblioteca para o canvas
        </p>
      </div>
    </div>
  );
}
