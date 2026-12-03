import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { ChevronDown, X, Check } from "lucide-react";
import { toast } from "sonner";
import type { AutomationAction, AutomationApplyTo, AutomationCondition, AutomationFrequency, AutomationMetric, AutomationPeriod } from "@/lib/automation/core";

export type AutomationRuleDraft = {
  id?: string;
  name: string;
  ad_account_ids: string[];
  apply_to: AutomationApplyTo;
  name_filter: string | null;
  action: AutomationAction;
  action_value: number | null;
  action_value_type: "percent" | "fixed" | null;
  action_max_budget: number | null;
  action_min_budget: number | null;
  action_max_bid: number | null;
  action_min_bid: number | null;
  condition_level: "object" | "dashboard";
  period: AutomationPeriod;
  frequency: AutomationFrequency;
  cooldown_minutes: number;
  daily_execution_limit: number | null;
  active_from: string | null;
  active_to: string | null;
  active: boolean;
  simulation_mode: boolean;
  conditions: AutomationCondition[];
};

const METRICS: Array<{ v: AutomationMetric; label: string }> = [
  { v: "spend", label: "Gasto" }, { v: "revenue", label: "Faturamento" }, { v: "profit", label: "Lucro" },
  { v: "sales", label: "Vendas" }, { v: "cpa", label: "CPA" }, { v: "roi", label: "ROI" }, { v: "roas", label: "ROAS" },
  { v: "margin", label: "Margem de Lucro" }, { v: "budget", label: "Orçamento" }, { v: "impressions", label: "Impressões" },
  { v: "clicks", label: "Cliques" }, { v: "ctr", label: "CTR" }, { v: "cpc", label: "CPC" }, { v: "cpm", label: "CPM" },
  { v: "ic", label: "IC (Initiate Checkout)" }, { v: "cpi", label: "CPI (Custo por IC)" },
];
const OPS = [{ v: "gt", label: "Maior que" }, { v: "gte", label: "Maior ou igual a" }, { v: "lt", label: "Menor que" }, { v: "lte", label: "Menor ou igual a" }, { v: "eq", label: "Igual a" }, { v: "between", label: "Entre" }] as const;

export function emptyDraft(): AutomationRuleDraft {
  return {
    name: "", ad_account_ids: [], apply_to: "active_campaigns", name_filter: null, action: "pause", action_value: null,
    action_value_type: null, action_max_budget: null, action_min_budget: null, action_max_bid: null, action_min_bid: null,
    condition_level: "object", period: "7d", frequency: "1h", cooldown_minutes: 60, daily_execution_limit: null,
    active_from: null, active_to: null, active: true, simulation_mode: true, conditions: [],
  };
}

export function RuleModal({ open, onOpenChange, initial, accounts, onSave }: {
  open: boolean; onOpenChange: (open: boolean) => void; initial: AutomationRuleDraft;
  accounts: Array<{ id: string; name: string | null }>; onSave: (draft: AutomationRuleDraft) => Promise<void>;
}) {
  const [draft, setDraft] = useState<AutomationRuleDraft>(initial);
  const [saving, setSaving] = useState(false);
  const patch = (value: Partial<AutomationRuleDraft>) => setDraft((current) => ({ ...current, ...value }));
  const isBudget = ["increase_budget", "decrease_budget", "set_budget"].includes(draft.action);
  const isBid = ["increase_bid", "decrease_bid", "set_bid"].includes(draft.action);
  const isAmount = isBudget || isBid;
  const numberOrNull = (value: string) => value === "" ? null : Number(value);

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
      <DialogHeader><DialogTitle>{draft.id ? "Editar regra" : "Criar regra personalizada"}</DialogTitle><DialogDescription>Todas as condições precisam ser verdadeiras para a ação acontecer.</DialogDescription></DialogHeader>
      <div className="space-y-4">
        <div className="space-y-1.5"><Label>1. Nome da regra</Label><Input value={draft.name} onChange={(e) => patch({ name: e.target.value })} placeholder="Ex: Pausar campanhas com ROAS baixo" /></div>
        <div className="space-y-1.5"><Label>2. Contas de anúncio</Label><AccountsMultiSelect accounts={accounts} selected={draft.ad_account_ids} onChange={(ids) => patch({ ad_account_ids: ids })} /></div>
        <div className="space-y-1.5"><Label>3. Aplicar regra a</Label><Select value={draft.apply_to} onValueChange={(value) => patch({ apply_to: value as AutomationApplyTo })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
          <SelectItem value="active_campaigns">Campanhas ativas</SelectItem><SelectItem value="paused_campaigns">Campanhas pausadas</SelectItem><SelectItem value="all_campaigns">Todas as campanhas</SelectItem>
          <SelectItem value="active_adsets">Conjuntos ativos</SelectItem><SelectItem value="paused_adsets">Conjuntos pausados</SelectItem><SelectItem value="active_ads">Anúncios ativos</SelectItem><SelectItem value="paused_ads">Anúncios pausados</SelectItem>
        </SelectContent></Select></div>
        <div className="space-y-1.5"><Label>4. Filtrar por nome (opcional)</Label><Input value={draft.name_filter ?? ""} onChange={(e) => patch({ name_filter: e.target.value || null })} placeholder="Deixe vazio para qualquer nome" /></div>
        <div className="space-y-1.5"><Label>5. Ação</Label><Select value={draft.action} onValueChange={(value) => patch({ action: value as AutomationAction, action_value_type: value === "activate" || value === "pause" ? null : draft.action_value_type ?? "percent" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
          <SelectItem value="activate">Ativar</SelectItem><SelectItem value="pause">Pausar</SelectItem><SelectItem value="increase_budget">Aumentar orçamento em</SelectItem><SelectItem value="decrease_budget">Diminuir orçamento em</SelectItem><SelectItem value="set_budget">Definir orçamento</SelectItem>
          <SelectItem value="increase_bid">Aumentar lance em (cost cap / bid cap)</SelectItem><SelectItem value="decrease_bid">Diminuir lance em</SelectItem><SelectItem value="set_bid">Definir lance</SelectItem>
        </SelectContent></Select>
        {isBid && !["active_adsets", "paused_adsets"].includes(draft.apply_to) && <p className="text-xs text-destructive">Ações de lance só se aplicam a conjuntos de anúncios.</p>}
        {isAmount && <div className="grid gap-2 sm:grid-cols-2">
          <Input type="number" min="0" step="0.01" placeholder="Valor" value={draft.action_value ?? ""} onChange={(e) => patch({ action_value: numberOrNull(e.target.value) })} />
          <Select value={draft.action_value_type ?? "percent"} onValueChange={(value) => patch({ action_value_type: value as "percent" | "fixed" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="percent">%</SelectItem><SelectItem value="fixed">Valor fixo</SelectItem></SelectContent></Select>
          <p className="text-xs text-muted-foreground sm:col-span-2">Valores fixos usam a moeda de cada conta. Limites de segurança são opcionais.</p>
          <Input type="number" min="0" step="0.01" placeholder={isBudget ? "Orçamento máximo" : "Lance máximo"} value={(isBudget ? draft.action_max_budget : draft.action_max_bid) ?? ""} onChange={(e) => patch(isBudget ? { action_max_budget: numberOrNull(e.target.value) } : { action_max_bid: numberOrNull(e.target.value) })} />
          <Input type="number" min="0" step="0.01" placeholder={isBudget ? "Orçamento mínimo" : "Lance mínimo"} value={(isBudget ? draft.action_min_budget : draft.action_min_bid) ?? ""} onChange={(e) => patch(isBudget ? { action_min_budget: numberOrNull(e.target.value) } : { action_min_bid: numberOrNull(e.target.value) })} />
        </div>}</div>
        <div className="space-y-1.5"><Label>6. Nível das condições</Label><Select value={draft.condition_level} onValueChange={(value) => patch({ condition_level: value as "object" | "dashboard" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="object">Nível do objeto (avalia cada um)</SelectItem><SelectItem value="dashboard">Nível do Dashboard (agregado)</SelectItem></SelectContent></Select></div>
        <div className="space-y-1.5"><Label>7. Condições</Label><ConditionsEditor conditions={draft.conditions} onChange={(conditions) => patch({ conditions })} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>8. Período de cálculo</Label><Select value={draft.period} onValueChange={(value) => patch({ period: value as AutomationPeriod })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="today">Hoje</SelectItem><SelectItem value="yesterday">Ontem</SelectItem><SelectItem value="7d">7 dias</SelectItem><SelectItem value="30d">30 dias</SelectItem></SelectContent></Select></div>
          <div className="space-y-1.5"><Label>9. Frequência</Label><Select value={draft.frequency} onValueChange={(value) => patch({ frequency: value as AutomationFrequency })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="15min">A cada 15 minutos</SelectItem><SelectItem value="30min">A cada 30 minutos</SelectItem><SelectItem value="1h">A cada hora</SelectItem><SelectItem value="6h">A cada 6 horas</SelectItem><SelectItem value="daily">Diariamente</SelectItem></SelectContent></Select></div>
          <div className="space-y-1.5"><Label>10. Intervalo de execução</Label><div className="flex items-center gap-1.5"><Input type="time" value={draft.active_from ?? ""} disabled={draft.active_from == null && draft.active_to == null} onChange={(e) => patch({ active_from: e.target.value || null })} /><span className="text-xs text-muted-foreground">até</span><Input type="time" value={draft.active_to ?? ""} disabled={draft.active_from == null && draft.active_to == null} onChange={(e) => patch({ active_to: e.target.value || null })} /></div><label className="flex items-center gap-2 text-xs text-muted-foreground"><Checkbox checked={draft.active_from == null && draft.active_to == null} onCheckedChange={(checked) => patch(checked ? { active_from: null, active_to: null } : { active_from: "00:00", active_to: "23:59" })} />Qualquer horário</label><p className="text-[10px] text-muted-foreground">Horário de Brasília; pode cruzar a meia-noite.</p></div>
          <div className="space-y-1.5"><Label>11. Limite de execuções por dia</Label><Input type="number" min="1" placeholder="Sem limite" value={draft.daily_execution_limit ?? ""} onChange={(e) => patch({ daily_execution_limit: numberOrNull(e.target.value) })} /><Label className="pt-2">Espera no mesmo item (minutos)</Label><Input type="number" min="0" value={draft.cooldown_minutes} onChange={(e) => patch({ cooldown_minutes: Number(e.target.value) })} /></div>
        </div>
        <div className="flex items-center justify-between rounded-md border border-primary/30 bg-primary/5 p-3"><div><div className="text-sm font-medium">Modo de simulação</div><div className="text-xs text-muted-foreground">Registra o que faria, sem alterar nada na Meta.</div></div><Switch checked={draft.simulation_mode} onCheckedChange={(checked) => { if (!checked && !window.confirm("Esta regra vai agir de verdade sobre campanhas, gasto e lances. Confirma?")) return; patch({ simulation_mode: checked }); }} /></div>
      </div>
      <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button><Button disabled={saving || !draft.name.trim()} onClick={async () => {
        if (!draft.conditions.length) { toast.error("Adicione pelo menos uma condição"); return; }
        if (isAmount && (draft.action_value == null || draft.action_value <= 0)) { toast.error("Informe um valor maior que zero para a ação"); return; }
        if (isBid && !["active_adsets", "paused_adsets"].includes(draft.apply_to)) { toast.error("Escolha conjuntos para alterar lance"); return; }
        setSaving(true); try { await onSave(draft); onOpenChange(false); } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao salvar"); } finally { setSaving(false); }
      }}>{saving ? "Salvando…" : "Salvar regra"}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function AccountsMultiSelect({ accounts, selected, onChange }: { accounts: Array<{ id: string; name: string | null }>; selected: string[]; onChange: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false), [query, setQuery] = useState("");
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const filtered = useMemo(() => accounts.filter((account) => (account.name ?? account.id).toLowerCase().includes(query.trim().toLowerCase())), [accounts, query]);
  const toggle = (id: string) => { const next = new Set(selected); if (next.has(id)) next.delete(id); else next.add(id); onChange([...next]); };
  return <div className="space-y-1.5"><Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button type="button" variant="outline" className="w-full justify-between font-normal"><span>{selected.length ? `${selected.length} ${selected.length === 1 ? "conta selecionada" : "contas selecionadas"}` : "Todas as contas"}</span><ChevronDown className="h-4 w-4 opacity-60" /></Button></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start"><Command shouldFilter={false}><CommandInput placeholder="Buscar conta…" value={query} onValueChange={setQuery} /><div className="border-b px-2 py-1.5"><button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => onChange([])}>Todas (limpar seleção)</button></div><CommandList className="max-h-64"><CommandEmpty>Nenhuma conta.</CommandEmpty><CommandGroup>{filtered.map((account) => <CommandItem key={account.id} value={account.id} onSelect={() => toggle(account.id)} className="flex items-center gap-2"><Checkbox checked={selectedSet.has(account.id)} className="pointer-events-none" /><span className="flex-1 truncate">{account.name ?? account.id}</span>{selectedSet.has(account.id) && <Check className="h-3.5 w-3.5" />}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover><p className="text-[11px] text-muted-foreground">Nenhuma conta selecionada = a regra se aplica a todas.</p></div>;
}

const MONEY = new Set(["spend", "cpa", "cpc", "cpm", "cpi", "budget", "profit", "revenue"]);
const PERCENT = new Set(["margin", "ctr"]);
function ConditionsEditor({ conditions, onChange }: { conditions: AutomationCondition[]; onChange: (conditions: AutomationCondition[]) => void }) {
  const blank: AutomationCondition = { metric: "spend", operator: "gt", value: 0, value_max: null };
  const [draft, setDraft] = useState<AutomationCondition>(blank);
  const [editing, setEditing] = useState<number | null>(null);
  const cancel = () => { setEditing(null); setDraft(blank); };
  const confirm = () => { if (draft.operator === "between" && draft.value_max == null) return; const next = [...conditions]; if (editing == null) next.push(draft); else next[editing] = draft; onChange(next); cancel(); };
  return <div className="space-y-2">{conditions.length > 0 && <div className="flex flex-wrap gap-1.5">{conditions.map((condition, index) => <Badge key={index} variant={editing === index ? "default" : "secondary"} className="cursor-pointer gap-1 pr-1" onClick={() => { setEditing(index); setDraft({ ...condition }); }}><span>{METRICS.find((m) => m.v === condition.metric)?.label} {condition.operator === "gte" ? "≥" : condition.operator === "lte" ? "≤" : condition.operator === "gt" ? ">" : condition.operator === "lt" ? "<" : condition.operator === "eq" ? "=" : "entre"} {condition.value}{condition.operator === "between" ? ` e ${condition.value_max ?? "?"}` : ""}{PERCENT.has(condition.metric) ? "%" : ["roas", "roi"].includes(condition.metric) ? "x" : ""}</span><button type="button" aria-label="Remover condição" onClick={(e) => { e.stopPropagation(); onChange(conditions.filter((_, i) => i !== index)); if (editing === index) cancel(); }}><X className="h-3 w-3" /></button></Badge>)}</div>}<div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-2"><div className="min-w-[140px] flex-1"><Select value={draft.metric} onValueChange={(value) => setDraft((current) => ({ ...current, metric: value as AutomationMetric }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{METRICS.map((metric) => <SelectItem key={metric.v} value={metric.v}>{metric.label}</SelectItem>)}</SelectContent></Select></div><div className="min-w-[130px] flex-1"><Select value={draft.operator} onValueChange={(value) => setDraft((current) => ({ ...current, operator: value as AutomationCondition["operator"], value_max: value === "between" ? current.value_max : null }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{OPS.map((operator) => <SelectItem key={operator.v} value={operator.v}>{operator.label}</SelectItem>)}</SelectContent></Select></div><Input className="min-w-[110px] flex-1" type="number" step="0.01" value={draft.value} onChange={(e) => setDraft((current) => ({ ...current, value: Number(e.target.value) }))} />{draft.operator === "between" && <Input className="min-w-[110px] flex-1" type="number" step="0.01" placeholder="e" value={draft.value_max ?? ""} onChange={(e) => setDraft((current) => ({ ...current, value_max: e.target.value === "" ? null : Number(e.target.value) }))} />}<Button type="button" variant="outline" size="sm" onClick={confirm}><Check className="mr-1 h-3.5 w-3.5" />{editing == null ? "Confirmar" : "Salvar"}</Button>{editing != null && <Button type="button" variant="ghost" size="sm" onClick={cancel}>Cancelar</Button>}</div><p className="text-[11px] text-muted-foreground">Valores monetários seguem a moeda das vendas; margem e CTR usam %, ROI e ROAS usam x.</p></div>;
}
