import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { RefreshCw, Settings, Search, ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";

export type Period = "today" | "yesterday" | "7d" | "30d";

export function FiltersBar(props: {
  search: string;
  onSearch: (v: string) => void;
  status: string;
  onStatus: (v: string) => void;
  period: Period;
  onPeriod: (v: Period) => void;
  adAccountIds: string[];
  onAdAccountIds: (v: string[]) => void;
  accounts: Array<{ id: string; name: string | null; external_id: string }>;
  onRefresh: () => void;
  refreshing: boolean;
  lastSyncAt: string | null;
  onOpenColumns: () => void;
}) {
  const { search, onSearch, status, onStatus, period, onPeriod, adAccountIds, onAdAccountIds, accounts, onRefresh, refreshing, lastSyncAt, onOpenColumns } = props;
  const [accSearch, setAccSearch] = useState("");

  const relative = (iso: string | null) => {
    if (!iso) return "Nunca sincronizado";
    const diff = Date.now() - new Date(iso).getTime();
    const min = Math.floor(diff / 60000);
    if (min < 1) return "Atualizado agora mesmo";
    if (min < 60) return `Atualizado há ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `Atualizado há ${h}h`;
    return `Atualizado em ${new Date(iso).toLocaleDateString("pt-BR")}`;
  };

  const selectedSet = useMemo(() => new Set(adAccountIds), [adAccountIds]);
  const filteredAccounts = useMemo(() => {
    const q = accSearch.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter((a) => (a.name ?? a.external_id).toLowerCase().includes(q));
  }, [accounts, accSearch]);

  const toggleAcc = (id: string) => {
    if (selectedSet.has(id)) onAdAccountIds(adAccountIds.filter((x) => x !== id));
    else onAdAccountIds([...adAccountIds, id]);
  };

  const label = adAccountIds.length === 0
    ? "Todas as contas"
    : adAccountIds.length === 1
      ? (accounts.find((a) => a.id === adAccountIds[0])?.name ?? accounts.find((a) => a.id === adAccountIds[0])?.external_id ?? "1 conta")
      : `${adAccountIds.length} contas selecionadas`;

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <div className="relative w-full sm:w-auto">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Buscar por nome"
          className="w-full pl-8 sm:w-64"
        />
      </div>
      <Select value={status} onValueChange={onStatus}>
        <SelectTrigger className="w-[calc(50%-4px)] sm:w-36"><SelectValue placeholder="Status" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="any">Qualquer status</SelectItem>
          <SelectItem value="ACTIVE">Ativa</SelectItem>
          <SelectItem value="PAUSED">Pausada</SelectItem>
          <SelectItem value="ARCHIVED">Arquivada</SelectItem>
          <SelectItem value="DELETED">Excluída</SelectItem>
        </SelectContent>
      </Select>
      <Select value={period} onValueChange={(v: Period) => onPeriod(v)}>
        <SelectTrigger className="w-[calc(50%-4px)] sm:w-32"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="today">Hoje</SelectItem>
          <SelectItem value="yesterday">Ontem</SelectItem>
          <SelectItem value="7d">7 dias</SelectItem>
          <SelectItem value="30d">30 dias</SelectItem>
        </SelectContent>
      </Select>

      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-9 w-full justify-between font-normal sm:w-56">
            <span className="truncate text-left">{label}</span>
            <ChevronDown className="ml-1 h-4 w-4 shrink-0 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[min(16rem,calc(100vw-2rem))] p-0">
          <div className="border-b p-2">
            <Input
              value={accSearch}
              onChange={(e) => setAccSearch(e.target.value)}
              placeholder="Buscar conta"
              className="h-8"
            />
          </div>
          <div className="flex items-center justify-between px-2 py-1.5 text-xs">
            <button
              className="text-muted-foreground hover:text-foreground"
              onClick={() => onAdAccountIds([])}
            >
              Todas as contas
            </button>
            <button
              className="text-muted-foreground hover:text-foreground"
              onClick={() => onAdAccountIds(filteredAccounts.map((a) => a.id))}
            >
              Selecionar todas
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto py-1">
            {filteredAccounts.length === 0 && (
              <div className="px-3 py-2 text-xs text-muted-foreground">Nenhuma conta</div>
            )}
            {filteredAccounts.map((a) => {
              const checked = selectedSet.has(a.id);
              return (
                <label
                  key={a.id}
                  className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm hover:bg-accent"
                >
                  <Checkbox checked={checked} onCheckedChange={() => toggleAcc(a.id)} />
                  <span className="truncate">{a.name ?? a.external_id}</span>
                </label>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>

      <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
        <span className="hidden text-xs text-muted-foreground sm:inline">{relative(lastSyncAt)}</span>
        <Button size="sm" variant="outline" onClick={onRefresh} disabled={refreshing} className="flex-1 sm:flex-none">
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
        <Button size="sm" variant="outline" onClick={onOpenColumns} aria-label="Personalizar colunas">
          <Settings className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
