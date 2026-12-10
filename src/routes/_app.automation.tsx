import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Copy, History, Loader2, Pencil, Play, Plus, Trash2, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { RuleModal, emptyDraft, type AutomationRuleDraft } from "@/components/automation/rule-modal";
import { RuleHistorySheet } from "@/components/automation/rule-history";
import type { AutomationCondition, AutomationRule } from "@/lib/automation/core";
import { BetaBadge, EmptyState, PageHeader } from "@/components/members/PageHeader";
import {
  listAutomationRules, upsertAutomationRule, deleteAutomationRule, toggleAutomationRule, duplicateAutomationRule,
  getAutomationSettings, setAutomationSettings, runAutomationRuleNow, setAutomationSimulation, listAutomationAccounts,
} from "@/lib/automation.functions";

export const Route = createFileRoute("/_app/automation")({
  head: () => ({ meta: [
    { title: "Regras Automáticas — Nebula Members" },
    { name: "description", content: "Automatize campanhas, conjuntos e anúncios do Meta com condições, simulação e limites de segurança." },
    { property: "og:title", content: "Regras Automáticas — Nebula Members" },
    { property: "og:description", content: "Automatize campanhas, conjuntos e anúncios do Meta com condições, simulação e limites de segurança." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: AutomationPage,
});

const APPLY_TO: Record<string, string> = { active_campaigns: "Campanhas ativas", paused_campaigns: "Campanhas pausadas", all_campaigns: "Todas as campanhas", active_adsets: "Conjuntos ativos", paused_adsets: "Conjuntos pausados", active_ads: "Anúncios ativos", paused_ads: "Anúncios pausados" };
const METRIC: Record<string, string> = { spend: "Gasto", cpa: "CPA", roi: "ROI", roas: "ROAS", profit: "Lucro", margin: "Margem", cpc: "CPC", budget: "Orçamento", sales: "Vendas", revenue: "Faturamento", impressions: "Impressões", clicks: "Cliques", ic: "IC", ctr: "CTR", cpm: "CPM", cpi: "CPI" };
const OPERATOR: Record<string, string> = { gt: ">", gte: "≥", lt: "<", lte: "≤", eq: "=", between: "entre" };
const ACTION: Record<string, string> = { activate: "Ativar", pause: "Pausar", increase_budget: "Aumentar orçamento", decrease_budget: "Diminuir orçamento", set_budget: "Definir orçamento", increase_bid: "Aumentar lance", decrease_bid: "Diminuir lance", set_bid: "Definir lance" };
const FREQUENCY: Record<string, string> = { "15min": "A cada 15 min", "30min": "A cada 30 min", "1h": "A cada hora", "6h": "A cada 6h", daily: "Diária" };
type RuleWithConditions = AutomationRule & { conditions: AutomationCondition[] };

function summarize(conditions: AutomationCondition[]) {
  return conditions.map((condition) => `${METRIC[condition.metric] ?? condition.metric} ${OPERATOR[condition.operator]} ${condition.value}${condition.operator === "between" ? ` e ${condition.value_max ?? "?"}` : ""}${["margin", "ctr"].includes(condition.metric) ? "%" : ["roi", "roas"].includes(condition.metric) ? "x" : ""}`).join(" e ");
}

function AutomationPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listAutomationRules), upsertFn = useServerFn(upsertAutomationRule), deleteFn = useServerFn(deleteAutomationRule);
  const toggleFn = useServerFn(toggleAutomationRule), duplicateFn = useServerFn(duplicateAutomationRule), runFn = useServerFn(runAutomationRuleNow);
  const getSettingsFn = useServerFn(getAutomationSettings), setSettingsFn = useServerFn(setAutomationSettings), setSimulationFn = useServerFn(setAutomationSimulation);
  const accountsFn = useServerFn(listAutomationAccounts);
  const rulesQuery = useQuery({ queryKey: ["automation-rules"], queryFn: () => listFn() });
  const settingsQuery = useQuery({ queryKey: ["automation-settings"], queryFn: () => getSettingsFn() });
  const accountsQuery = useQuery({ queryKey: ["automation-accounts"], queryFn: () => accountsFn(), staleTime: 5 * 60_000 });
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AutomationRuleDraft>(emptyDraft());
  const [historyRule, setHistoryRule] = useState<{ id: string; name: string } | null>(null);
  const rules = (rulesQuery.data?.rules ?? []) as RuleWithConditions[];
  const settings = settingsQuery.data?.settings ?? { emergency_pause: false, global_daily_budget_change_limit: null, global_daily_bid_change_limit: null };
  const refresh = () => qc.invalidateQueries({ queryKey: ["automation-rules"] });

  const save = useMutation({ mutationFn: (draft: AutomationRuleDraft) => upsertFn({ data: draft }), onSuccess: () => { void refresh(); toast.success("Regra salva"); } });
  const openCreate = () => { setEditing(emptyDraft()); setEditorOpen(true); };
  const openEdit = (rule: RuleWithConditions) => {
    setEditing({
      id: rule.id, name: rule.name, ad_account_ids: rule.ad_account_ids ?? [], apply_to: rule.apply_to, name_filter: rule.name_filter,
      action: rule.action, action_value: rule.action_value == null ? null : Number(rule.action_value), action_value_type: rule.action_value_type,
      action_max_budget: rule.action_max_budget, action_min_budget: rule.action_min_budget, action_max_bid: rule.action_max_bid, action_min_bid: rule.action_min_bid,
      condition_level: rule.condition_level, period: rule.period, frequency: rule.frequency, cooldown_minutes: rule.cooldown_minutes,
      daily_execution_limit: rule.daily_execution_limit, active_from: rule.active_from, active_to: rule.active_to, active: rule.active,
      simulation_mode: rule.simulation_mode, conditions: rule.conditions.map((condition) => ({ ...condition, value: Number(condition.value), value_max: condition.value_max == null ? null : Number(condition.value_max) })),
    });
    setEditorOpen(true);
  };
  const perform = async (operation: () => Promise<unknown>, success: string) => {
    try { await operation(); await refresh(); toast.success(success); } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível concluir"); }
  };
  const saveLimit = async (field: "global_daily_budget_change_limit" | "global_daily_bid_change_limit", raw: string) => {
    try { await setSettingsFn({ data: { [field]: raw === "" ? null : Number(raw) } }); await qc.invalidateQueries({ queryKey: ["automation-settings"] }); toast.success("Limite salvo"); } catch { toast.error("Não foi possível salvar o limite"); }
  };

  return <div>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><PageHeader icon={Workflow} eyebrow="Ferramentas" title="Regras Automáticas" badge={<BetaBadge />} subtitle="Automatize ações na Meta com métricas da Meta e vendas reais da Stripe." className="!mb-0" /><div className="flex flex-wrap items-center gap-2"><Button variant={settings.emergency_pause ? "destructive" : "outline"} disabled={settingsQuery.isPending} onClick={async () => { try { await setSettingsFn({ data: { emergency_pause: !settings.emergency_pause } }); await qc.invalidateQueries({ queryKey: ["automation-settings"] }); } catch { toast.error("Não foi possível alterar a pausa geral"); } }}><AlertTriangle className="mr-1 h-4 w-4" />{settings.emergency_pause ? "Regras pausadas — reativar" : "Pausar todas agora"}</Button><Button onClick={openCreate}><Plus className="mr-1 h-4 w-4" />Criar regra personalizada</Button></div></div>
    {settings.emergency_pause && <div className="mb-3 rounded-md border border-destructive/60 bg-destructive/10 p-3 text-sm text-destructive">Todas as regras estão pausadas por segurança. Nenhuma ação será executada até você reativar.</div>}
    <Card className="mb-3"><CardContent className="grid gap-4 p-4 sm:grid-cols-2"><label className="flex flex-wrap items-center justify-between gap-3"><span><span className="block text-sm font-medium">Limite global diário — Orçamento</span><span className="text-xs text-muted-foreground">Máximo de alterações reais por dia em todas as regras.</span></span><Input className="w-32" type="number" min="1" placeholder="Sem limite" defaultValue={settings.global_daily_budget_change_limit ?? ""} onBlur={(e) => void saveLimit("global_daily_budget_change_limit", e.target.value)} /></label><label className="flex flex-wrap items-center justify-between gap-3"><span><span className="block text-sm font-medium">Limite global diário — Lance</span><span className="text-xs text-muted-foreground">Máximo de alterações de cost cap / bid cap por dia.</span></span><Input className="w-32" type="number" min="1" placeholder="Sem limite" defaultValue={settings.global_daily_bid_change_limit ?? ""} onBlur={(e) => void saveLimit("global_daily_bid_change_limit", e.target.value)} /></label></CardContent></Card>
    {rulesQuery.isPending ? <Card><CardContent className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Carregando regras…</CardContent></Card> : <div className="space-y-2">
      {!rules.length && <EmptyState icon={Workflow} title="Nenhuma regra criada" text="Crie uma regra para pausar, escalar ou ajustar campanhas automaticamente com base nas métricas." action={<Button onClick={openCreate}><Plus className="mr-1 h-4 w-4" />Criar regra personalizada</Button>} />}
      {rules.map((rule) => <Card key={rule.id}><CardContent className="p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{rule.name}</span><Badge variant="outline" className={rule.simulation_mode ? "border-primary/50 text-primary" : "border-metric-positive/60 text-metric-positive"}>{rule.simulation_mode ? "Simulação" : "Real"}</Badge><Badge variant="secondary">{APPLY_TO[rule.apply_to]}</Badge><Badge variant="secondary">{FREQUENCY[rule.frequency]}</Badge></div><div className="mt-1 text-xs text-muted-foreground">Se {summarize(rule.conditions)} → {ACTION[rule.action]}{rule.action_value ? ` ${rule.action_value}${rule.action_value_type === "percent" ? "%" : " (valor fixo)"}` : ""}</div><div className="mt-1 text-[11px] text-muted-foreground">{rule.last_run_at ? `Última: ${new Date(rule.last_run_at).toLocaleString("pt-BR")}` : "Nunca executou"}{rule.next_run_at && rule.active ? ` · Próxima: ${new Date(rule.next_run_at).toLocaleString("pt-BR")}` : ""}</div></div>
        <div className="flex items-center gap-1"><label className="mr-2 flex items-center gap-1 text-xs"><Switch checked={rule.active} onCheckedChange={(active) => void perform(() => toggleFn({ data: { id: rule.id, active } }), active ? "Regra ativada" : "Regra pausada")} />Ativa</label>
          <Button variant="ghost" size="icon" title="Executar agora (simulação)" onClick={async () => { try { const result = await runFn({ data: { ruleId: rule.id } }); toast.success(`Simulado: ${result.affected.length} ${result.affected.length === 1 ? "item afetado" : "itens afetados"}`); await qc.invalidateQueries({ queryKey: ["automation-runs", rule.id] }); } catch (error) { toast.error(error instanceof Error ? error.message : "Falha ao simular"); } }}><Play className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" title="Histórico" onClick={() => setHistoryRule({ id: rule.id, name: rule.name })}><History className="h-4 w-4" /></Button><Button variant="ghost" size="icon" title="Editar" onClick={() => openEdit(rule)}><Pencil className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" title="Duplicar" onClick={() => void perform(() => duplicateFn({ data: { id: rule.id } }), "Regra duplicada em simulação e pausada")}><Copy className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" title="Excluir" onClick={() => { if (window.confirm("Excluir esta regra e todo o histórico dela?")) void perform(() => deleteFn({ data: { id: rule.id } }), "Regra excluída"); }}><Trash2 className="h-4 w-4" /></Button></div></div>
        {!rule.simulation_mode && <button className="mt-2 text-[11px] text-primary underline underline-offset-2" onClick={() => void perform(() => setSimulationFn({ data: { id: rule.id, simulation: true } }), "Regra voltou para simulação")}>voltar para simulação</button>}
      </CardContent></Card>)}
    </div>}
    {editorOpen && <RuleModal open={editorOpen} onOpenChange={setEditorOpen} initial={editing} accounts={accountsQuery.data ?? []} onSave={async (draft) => { await save.mutateAsync(draft); }} />}
    <RuleHistorySheet open={!!historyRule} onOpenChange={(open) => { if (!open) setHistoryRule(null); }} ruleId={historyRule?.id ?? null} ruleName={historyRule?.name ?? ""} />
  </div>;
}
