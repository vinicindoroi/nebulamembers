import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { getAutomationRuleRuns } from "@/lib/automation.functions";

const RESULT: Record<string, string> = { success: "Sucesso", partial_error: "Parcial", error: "Erro", no_match: "Sem correspondência" };
const ACTION: Record<string, string> = { activate: "Ativar", pause: "Pausar", increase_budget: "Aumentar orçamento", decrease_budget: "Diminuir orçamento", set_budget: "Definir orçamento", increase_bid: "Aumentar lance", decrease_bid: "Diminuir lance", set_bid: "Definir lance" };

export function RuleHistorySheet({ open, onOpenChange, ruleId, ruleName }: { open: boolean; onOpenChange: (open: boolean) => void; ruleId: string | null; ruleName: string }) {
  const fn = useServerFn(getAutomationRuleRuns);
  const { data, isPending } = useQuery({ queryKey: ["automation-runs", ruleId], queryFn: () => fn({ data: { ruleId: ruleId! } }), enabled: !!ruleId && open });
  return <Sheet open={open} onOpenChange={onOpenChange}><SheetContent className="w-full sm:max-w-2xl overflow-y-auto"><SheetHeader><SheetTitle>Histórico — {ruleName}</SheetTitle></SheetHeader><div className="mt-4 space-y-2">
    {isPending && <p className="text-sm text-muted-foreground">Carregando…</p>}{!isPending && !(data?.runs.length) && <p className="text-sm text-muted-foreground">Nenhuma execução ainda.</p>}
    {(data?.runs ?? []).map((run) => <div key={run.id} className="rounded-md border p-3"><div className="flex flex-wrap items-center justify-between gap-2 text-xs"><div className="flex flex-wrap items-center gap-2"><span>{new Date(run.executed_at).toLocaleString("pt-BR")}</span><Badge variant="outline" className={run.simulated ? "border-primary/50 text-primary" : "border-metric-positive/60 text-metric-positive"}>{run.simulated ? "Simulação" : "Real"}</Badge><Badge variant="secondary">{RESULT[run.result] ?? run.result}</Badge></div><span className="text-muted-foreground">{run.objects_evaluated} avaliados · {((run.objects_affected ?? []) as unknown[]).length} afetados</span></div>
      {run.error_detail && <p className="mt-2 text-xs text-destructive">{run.error_detail}</p>}
      <ul className="mt-2 space-y-1 text-xs">{((run.objects_affected ?? []) as Array<{ object_name?: string; action?: string; before?: { status?: string; budget?: number; bid?: number }; after?: { status?: string; budget?: number; bid?: number }; skipped?: string; error?: string }>).map((object, index) => <li key={index} className="text-muted-foreground"><span className="text-foreground">{object.object_name}</span> · {ACTION[object.action ?? ""] ?? object.action}{object.before?.status && object.after?.status && <> · {object.before.status} → {object.after.status}</>}{object.before?.budget != null && object.after?.budget != null && <> · orçamento {object.before.budget} → {object.after.budget}</>}{object.before?.bid != null && object.after?.bid != null && <> · lance {object.before.bid} → {object.after.bid}</>}{object.skipped && <span className="ml-1 text-primary">[{object.skipped}]</span>}{object.error && <span className="ml-1 text-destructive">[{object.error}]</span>}</li>)}</ul>
    </div>)}
  </div></SheetContent></Sheet>;
}
