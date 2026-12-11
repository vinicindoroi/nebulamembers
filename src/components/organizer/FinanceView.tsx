import { useEffect, useState } from "react";
import {
  Plus,
  Trash2,
  DollarSign,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Coins,
  Percent,
  Calculator,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { toast } from "sonner";
import { loadProjectList, type Transaction } from "@/lib/organizer";

/** Controle financeiro e ROI do projeto ativo (dados só neste navegador). */
export function FinanceView({ activeProjectId }: { activeProjectId: string }) {
  // --- FINANCIAL CONTROL STATES ---
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  useEffect(() => {
    setTransactions(loadProjectList<Transaction>("nebula_finances", activeProjectId, []));
  }, [activeProjectId]);

  const [finDesc, setFinDesc] = useState("");
  const [finAmount, setFinAmount] = useState("");
  const [finType, setFinType] = useState<"income" | "expense">("income");
  const [finCategory, setFinCategory] = useState("Tráfego Pago");
  const [finDate, setFinDate] = useState("");

  // Campaign ROI calculator states
  const [roiAdSpend, setRoiAdSpend] = useState("");
  const [roiRevenue, setRoiRevenue] = useState("");
  const [roiSales, setRoiSales] = useState("");
  const [roiTab, setRoiTab] = useState<"real" | "simulator">("real");

  // Advanced dynamic traffic ROI states (Feature 7)
  const [roiBudget, setRoiBudget] = useState("1000");
  const [roiCpc, setRoiCpc] = useState("1.50");
  const [roiConv, setRoiConv] = useState("2.0");
  const [roiTicket, setRoiTicket] = useState("197");

  // Table search & filter states
  const [finSearchQuery, setFinSearchQuery] = useState("");
  const [finTypeFilter, setFinTypeFilter] = useState<"all" | "income" | "expense">("all");
  const [finCategoryFilter, setFinCategoryFilter] = useState<string>("all");

  // Sync finances helper
  const syncTransactions = (newTransactions: Transaction[]) => {
    setTransactions(newTransactions);
    localStorage.setItem(`nebula_finances_${activeProjectId}`, JSON.stringify(newTransactions));
    window.dispatchEvent(new Event("storage"));
  };

  // --- FINANCIAL CONTROL HANDLERS ---
  const handleAddTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!finDesc.trim()) {
      toast.error("A descrição é obrigatória!");
      return;
    }
    const amountVal = parseFloat(finAmount.replace(/[^\d.,]/g, "").replace(",", "."));
    if (isNaN(amountVal) || amountVal <= 0) {
      toast.error("Digite um valor válido maior que zero!");
      return;
    }

    const newTx: Transaction = {
      id: "t-" + Date.now(),
      description: finDesc.trim(),
      amount: amountVal,
      type: finType,
      category: finCategory,
      date: finDate || new Date().toISOString().split("T")[0],
    };

    const updated = [newTx, ...transactions];
    syncTransactions(updated);

    // Reset Form
    setFinDesc("");
    setFinAmount("");
    setFinDate("");
    toast.success("Transação adicionada com sucesso!");
  };

  const handleDeleteTransaction = (id: string) => {
    const updated = transactions.filter((t) => t.id !== id);
    syncTransactions(updated);
    toast.success("Transação removida!");
  };

  // Financial calculations
  const totalIncome = transactions
    .filter((t) => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);

  const totalExpense = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);

  const netProfit = totalIncome - totalExpense;
  const averageROI =
    totalExpense > 0 ? Math.round(((totalIncome - totalExpense) / totalExpense) * 100) : 0;

  // Real Campaign ROI calculations (based on REAL data)
  const realAdSpend = transactions
    .filter((t) => t.type === "expense" && t.category === "Tráfego Pago")
    .reduce((sum, t) => sum + t.amount, 0);

  const realRevenue = transactions
    .filter(
      (t) =>
        t.type === "income" && ["Infoproduto", "Mentoria", "Dropshipping"].includes(t.category),
    )
    .reduce((sum, t) => sum + t.amount, 0);

  const realROI =
    realAdSpend > 0 ? Math.round(((realRevenue - realAdSpend) / realAdSpend) * 100) : 0;
  const realROIMultiplier = realAdSpend > 0 ? (realRevenue / realAdSpend).toFixed(2) : "0.00";

  // Filtered transactions list
  const filteredTransactions = transactions.filter((tx) => {
    const matchesSearch = tx.description.toLowerCase().includes(finSearchQuery.toLowerCase());
    const matchesType = finTypeFilter === "all" ? true : tx.type === finTypeFilter;
    const matchesCategory = finCategoryFilter === "all" ? true : tx.category === finCategoryFilter;
    return matchesSearch && matchesType && matchesCategory;
  });

  const exportTransactionsToCSV = () => {
    if (transactions.length === 0) {
      toast.error("Nenhuma transação disponível para exportar!");
      return;
    }
    const headers = ["Data", "Descrição", "Categoria", "Tipo", "Valor (R$)"];
    const rows = transactions.map((tx) => [
      tx.date.split("-").reverse().join("/"),
      tx.description,
      tx.category,
      tx.type === "income" ? "Receita" : "Despesa",
      tx.amount.toFixed(2),
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8,\uFEFF" +
      [
        headers.join(","),
        ...rows.map((e) => e.map((val) => `"${val.toString().replace(/"/g, '""')}"`).join(",")),
      ].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `nebula_financeiro_${new Date().toISOString().split("T")[0]}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Histórico financeiro exportado com sucesso!");
  };

  const handleResetTransactions = () => {
    syncTransactions([]);
    toast.success("Todos os lançamentos financeiros foram removidos!");
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-200">
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Faturamento */}
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-4 flex items-center justify-between gap-4">
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/[0.03] rounded-full blur-[20px] pointer-events-none" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest block">
              Faturamento (Receita)
            </span>
            <span className="text-2xl font-black text-emerald-400 tracking-tight block">
              R${" "}
              {totalIncome.toLocaleString("pt-BR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
            <span className="text-xs text-muted-foreground/60 block">
              Soma de todas as entradas
            </span>
          </div>
          <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 shrink-0 flex items-center justify-center text-emerald-400">
            <ArrowUpRight className="h-5 w-5" />
          </div>
        </div>

        {/* Card 2: Despesas */}
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-4 flex items-center justify-between gap-4">
          <div className="absolute top-0 right-0 w-24 h-24 bg-red-500/[0.03] rounded-full blur-[20px] pointer-events-none" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest block">
              Custos Operacionais
            </span>
            <span className="text-2xl font-black text-red-400 tracking-tight block">
              R${" "}
              {totalExpense.toLocaleString("pt-BR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
            <span className="text-xs text-muted-foreground/60 block">
              Hospedagem, anúncios e ferramentas
            </span>
          </div>
          <div className="h-10 w-10 rounded-xl bg-red-500/10 border border-red-500/20 shrink-0 flex items-center justify-center text-red-400">
            <ArrowDownRight className="h-5 w-5" />
          </div>
        </div>

        {/* Card 3: Lucro Líquido */}
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-4 flex items-center justify-between gap-4">
          <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/[0.03] rounded-full blur-[20px] pointer-events-none" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest block">
              Lucro Líquido Real
            </span>
            <span
              className={`text-2xl font-black tracking-tight block ${netProfit >= 0 ? "text-cyan-400" : "text-rose-455 animate-pulse"}`}
            >
              R${" "}
              {netProfit.toLocaleString("pt-BR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
            <span className="text-xs text-muted-foreground/60 block">Sobra operacional limpa</span>
          </div>
          <div
            className={`h-10 w-10 rounded-xl shrink-0 flex items-center justify-center border ${netProfit >= 0 ? "bg-cyan-500/10 border-cyan-500/20 text-cyan-400" : "bg-red-500/10 border-red-500/20 text-red-400"}`}
          >
            <Coins className="h-5 w-5" />
          </div>
        </div>

        {/* Card 4: ROI Médio */}
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-4 flex items-center justify-between gap-4">
          <div className="absolute top-0 right-0 w-24 h-24 bg-primary/[0.03] rounded-full blur-[20px] pointer-events-none" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest block">
              Média de Retorno (ROI)
            </span>
            <span className="text-2xl font-black text-primary tracking-tight block">
              {averageROI}%
            </span>
            <span className="text-xs text-muted-foreground/60 block">
              Eficiência de conversão:{" "}
              {totalExpense > 0 ? (totalIncome / totalExpense).toFixed(1) : 0}x
            </span>
          </div>
          <div className="h-10 w-10 rounded-xl bg-primary/10 border border-primary/20 shrink-0 flex items-center justify-center text-primary">
            <TrendingUp className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Input & List Form + Ad Campaign ROI Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Box 1: Registrar Transação */}
        <div className="glass rounded-2xl border border-border p-5 space-y-4">
          <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wider">
            <Plus className="h-3.5 w-3.5 text-primary" /> Registrar Movimentação
          </h3>

          <form onSubmit={handleAddTransaction} className="space-y-3.5">
            <div>
              <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest block mb-1">
                Descrição
              </span>
              <input
                type="text"
                placeholder="Ex: Venda VSL Shopify, Facebook Ads..."
                value={finDesc}
                onChange={(e) => setFinDesc(e.target.value)}
                className="w-full glass rounded-lg px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground/35 outline-none focus:border-primary/40 transition bg-background"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest block mb-1">
                  Valor (R$)
                </span>
                <input
                  type="text"
                  placeholder="0,00"
                  value={finAmount}
                  onChange={(e) => setFinAmount(e.target.value)}
                  className="w-full glass rounded-lg px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground/35 outline-none focus:border-primary/40 transition bg-background"
                  required
                />
              </div>
              <div>
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest block mb-1">
                  Tipo
                </span>
                <select
                  value={finType}
                  onChange={(e) => setFinType(e.target.value as "income" | "expense")}
                  className="w-full glass rounded-lg px-3 py-2.5 text-xs text-foreground outline-none bg-background cursor-pointer"
                >
                  <option value="income">Receita (+)</option>
                  <option value="expense">Despesa (-)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest block mb-1">
                  Categoria
                </span>
                <select
                  value={finCategory}
                  onChange={(e) => setFinCategory(e.target.value)}
                  className="w-full glass rounded-lg px-3 py-2.5 text-xs text-foreground outline-none bg-background cursor-pointer"
                >
                  <option value="Tráfego Pago">Tráfego Pago</option>
                  <option value="Mentoria">Mentoria</option>
                  <option value="Infoproduto">Infoproduto</option>
                  <option value="Dropshipping">Dropshipping</option>
                  <option value="Ferramentas">Ferramentas</option>
                  <option value="Outros">Outros</option>
                </select>
              </div>
              <div>
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest block mb-1">
                  Data
                </span>
                <input
                  type="date"
                  value={finDate}
                  onChange={(e) => setFinDate(e.target.value)}
                  className="w-full glass rounded-lg px-3 py-2 text-xs text-foreground outline-none bg-background cursor-pointer"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl gradient-primary text-white text-xs font-bold shadow hover:scale-[1.01] active:scale-[0.99] transition cursor-pointer flex items-center gap-1.5 w-full justify-center"
              >
                <Plus className="h-3.5 w-3.5" /> Confirmar Lançamento
              </button>
            </div>
          </form>
        </div>

        {/* Box 2: Calculadora de ROI de Campanhas */}
        <div className="glass rounded-2xl border border-border p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wider">
                <Calculator className="h-3.5 w-3.5 text-primary animate-pulse" /> ROI de Tráfego
              </h3>

              {/* Tab Selector */}
              <div className="flex bg-card border border-border rounded-lg p-0.5 scale-90 origin-right">
                <button
                  type="button"
                  onClick={() => setRoiTab("real")}
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition select-none cursor-pointer ${roiTab === "real" ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Dados Reais
                </button>
                <button
                  type="button"
                  onClick={() => setRoiTab("simulator")}
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold transition select-none cursor-pointer ${roiTab === "simulator" ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground"}`}
                >
                  Simulador
                </button>
              </div>
            </div>

            {roiTab === "real" ? (
              <div className="space-y-3 pt-1 animate-in fade-in duration-200">
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-[11px] text-muted-foreground/60 uppercase tracking-widest font-bold">
                      Investimento Real (Ads)
                    </span>
                    <span className="font-extrabold text-red-400">
                      R$ {realAdSpend.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-[11px] text-muted-foreground/60 uppercase tracking-widest font-bold">
                      Retorno em Vendas
                    </span>
                    <span className="font-extrabold text-emerald-400">
                      R$ {realRevenue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {realAdSpend > 0 ? (
                  <div className="bg-card border border-border p-3 rounded-xl mt-2 space-y-2.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                        ROI das Campanhas:
                      </span>
                      <span
                        className={`text-xs font-black px-2 py-0.5 rounded-full ${realROI >= 0 ? "bg-emerald-500/10 text-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.1)]" : "bg-red-500/10 text-red-400 animate-pulse"}`}
                      >
                        {realROI}% ({realROIMultiplier}x)
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                        Saldo de Tráfego:
                      </span>
                      <span
                        className={`font-extrabold ${realRevenue - realAdSpend >= 0 ? "text-cyan-400" : "text-red-400"}`}
                      >
                        R${" "}
                        {(realRevenue - realAdSpend).toLocaleString("pt-BR", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-card border border-dashed border-border p-3.5 rounded-xl text-center text-xs text-muted-foreground/45">
                    Nenhum investimento registrado em "Tráfego Pago" para calcular o ROI automático.
                    Adicione despesas com essa categoria!
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4 animate-in fade-in duration-200 text-xs">
                {/* Budget input with slider */}
                <div className="space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                      Orçamento de Tráfego:
                    </span>
                    <span className="font-extrabold text-foreground">
                      R$ {parseFloat(roiBudget || "0").toLocaleString("pt-BR")}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="100"
                    max="20000"
                    step="100"
                    value={roiBudget}
                    onChange={(e) => setRoiBudget(e.target.value)}
                    className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-primary"
                  />
                </div>

                {/* CPC input with slider */}
                <div className="space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                      CPC Médio (Ads):
                    </span>
                    <span className="font-extrabold text-foreground">
                      R$ {parseFloat(roiCpc || "0").toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.10"
                    max="5.00"
                    step="0.05"
                    value={roiCpc}
                    onChange={(e) => setRoiCpc(e.target.value)}
                    className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-primary"
                  />
                </div>

                {/* Conv% input with slider */}
                <div className="space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                      Taxa de Conversão:
                    </span>
                    <span className="font-extrabold text-foreground">
                      {parseFloat(roiConv || "0").toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="10.0"
                    step="0.1"
                    value={roiConv}
                    onChange={(e) => setRoiConv(e.target.value)}
                    className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-primary"
                  />
                </div>

                {/* Product Ticket input with slider */}
                <div className="space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                      Ticket do Produto:
                    </span>
                    <span className="font-extrabold text-foreground">
                      R$ {parseFloat(roiTicket || "0").toLocaleString("pt-BR")}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="1997"
                    step="10"
                    value={roiTicket}
                    onChange={(e) => setRoiTicket(e.target.value)}
                    className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-primary"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Calculados Avançados do Simulador (Feature 7) */}
          {roiTab === "simulator" &&
            (() => {
              const spend = parseFloat(roiBudget) || 0;
              const cpc = parseFloat(roiCpc) || 1.5;
              const convRate = (parseFloat(roiConv) || 2.0) / 100;
              const ticket = parseFloat(roiTicket) || 197;

              const estimatedClicks = cpc > 0 ? Math.round(spend / cpc) : 0;
              const estimatedSales = Math.round(estimatedClicks * convRate);
              const expectedRevenue = estimatedSales * ticket;
              const expectedProfit = expectedRevenue - spend;
              const roiPercent = spend > 0 ? Math.round((expectedProfit / spend) * 100) : 0;
              const roiMultiplier = spend > 0 ? (expectedRevenue / spend).toFixed(2) : "0.00";
              const cpa = estimatedSales > 0 ? (spend / estimatedSales).toFixed(2) : "0.00";

              // Semaphore configurations
              let statusColor = "from-red-500/20 to-red-500/5 border-red-500/30 text-red-400";
              let statusTitle = "Operação com Risco Alto ⚠️";
              let statusDesc =
                "Campanha no vermelho. Otimize a copy da página e reduza o CPC para sair do prejuízo.";
              let statusGlow = "shadow-[0_0_15px_rgba(239,68,68,0.1)]";

              if (roiPercent >= 150) {
                statusColor =
                  "from-emerald-500/20 to-emerald-500/5 border-emerald-500/30 text-emerald-400";
                statusTitle = "Campanha Super Lucrativa! 🚀";
                statusDesc =
                  "Excelente ROI! O funil está validado e pronto para escala vertical acelerada.";
                statusGlow = "shadow-[0_0_15px_rgba(16,185,129,0.15)]";
              } else if (roiPercent >= 0) {
                statusColor = "from-amber-500/20 to-amber-500/5 border-amber-500/30 text-amber-400";
                statusTitle = "Lucro Moderado / Break-Even ⚖️";
                statusDesc =
                  "Operação sustentável, mas sob margens estreitas. Melhore a CTR para melhorar os custos.";
                statusGlow = "shadow-[0_0_15px_rgba(245,158,11,0.1)]";
              }

              return (
                <div className="space-y-3.5 mt-4 pt-3.5 border-t border-border animate-in fade-in duration-200">
                  {/* Breakdown grid */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-card border border-border p-2.5 rounded-xl">
                      <span className="text-muted-foreground/60 block">Cliques Previstos</span>
                      <span className="font-extrabold text-foreground text-xs">
                        {estimatedClicks.toLocaleString()}
                      </span>
                    </div>
                    <div className="bg-card border border-border p-2.5 rounded-xl">
                      <span className="text-muted-foreground/60 block">Vendas Previstas</span>
                      <span className="font-extrabold text-foreground text-xs">
                        {estimatedSales.toLocaleString()}
                      </span>
                    </div>
                    <div className="bg-card border border-border p-2.5 rounded-xl">
                      <span className="text-muted-foreground/60 block">CPA Estimado</span>
                      <span className="font-extrabold text-cyan-400 text-xs">
                        R$ {parseFloat(cpa).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="bg-card border border-border p-2.5 rounded-xl">
                      <span className="text-muted-foreground/60 block">Faturamento Previsto</span>
                      <span className="font-extrabold text-emerald-400 text-xs">
                        R$ {expectedRevenue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  {/* ROI Summary bar */}
                  <div className="bg-card border border-border p-3 rounded-xl flex justify-between items-center text-xs">
                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                      ROI da Operação:
                    </span>
                    <span
                      className={`font-black px-2 py-0.5 rounded-full ${roiPercent >= 0 ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}
                    >
                      {roiPercent}% ({roiMultiplier}x)
                    </span>
                  </div>

                  {/* Profit/Loss details */}
                  <div className="flex justify-between items-center text-xs px-1">
                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                      Lucro Líquido Estimado:
                    </span>
                    <span
                      className={`font-extrabold text-sm ${expectedProfit >= 0 ? "text-cyan-400" : "text-red-400"}`}
                    >
                      R$ {expectedProfit.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  {/* Semáforo de Risco Operacional Widget */}
                  <div
                    className={`rounded-xl border p-3 bg-gradient-to-br ${statusColor} ${statusGlow} flex flex-col gap-1`}
                  >
                    <div className="font-black text-xs uppercase tracking-wider flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-current animate-pulse" />{" "}
                      {statusTitle}
                    </div>
                    <p className="text-[11px] text-muted-foreground/80 leading-relaxed font-semibold">
                      {statusDesc}
                    </p>
                  </div>
                </div>
              );
            })()}
        </div>

        {/* Box 3: Balanço CSS Proporcional */}
        <div className="glass rounded-2xl border border-border p-5 space-y-4 flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wider">
              <TrendingUp className="h-3.5 w-3.5 text-primary" /> Balanço de Caixa
            </h3>
            <p className="text-[11px] text-muted-foreground/60 mt-0.5">
              Visão visual proporcional das entradas (faturamento) em comparação com as despesas
              gerais.
            </p>
          </div>

          <div className="space-y-4 py-3 flex-1 flex flex-col justify-center">
            {/* Entrada Bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-emerald-400">Faturamento Operacional</span>
                <span>{totalIncome > 0 ? "100%" : "0%"}</span>
              </div>
              <div className="h-3.5 w-full bg-card rounded-lg overflow-hidden border border-border relative">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-lg shadow-[0_0_12px_rgba(16,185,129,0.3)] transition-all duration-500"
                  style={{ width: totalIncome > 0 ? "100%" : "0%" }}
                />
              </div>
            </div>

            {/* Saída Bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-red-400">Despesas Totais</span>
                <span>{totalIncome > 0 ? Math.round((totalExpense / totalIncome) * 100) : 0}%</span>
              </div>
              <div className="h-3.5 w-full bg-card rounded-lg overflow-hidden border border-border relative">
                <div
                  className="h-full bg-gradient-to-r from-red-500 to-rose-500 rounded-lg shadow-[0_0_12px_rgba(239,68,68,0.3)] transition-all duration-500"
                  style={{
                    width: `${totalIncome > 0 ? Math.min(100, Math.round((totalExpense / totalIncome) * 100)) : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="bg-card border border-border p-3 rounded-xl text-center text-xs text-muted-foreground/60">
            {netProfit >= 0 ? (
              <span className="text-cyan-400 font-extrabold">
                Operação Saudável! Lucro líquido positivo de R$ {netProfit.toLocaleString("pt-BR")}.
              </span>
            ) : (
              <span className="text-red-400 font-extrabold animate-pulse">
                Atenção! Custos maiores que faturamento bruto.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Histórico Completo de Transações */}
      <div className="glass rounded-2xl border border-border p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wider">
            <Coins className="h-3.5 w-3.5 text-primary" /> Histórico de Lançamentos (
            {filteredTransactions.length} de {transactions.length})
          </h3>

          <div className="flex items-center gap-2">
            <button
              onClick={exportTransactionsToCSV}
              className="px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted/50 text-foreground text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              title="Exportar dados para Excel/CSV"
            >
              <ArrowUpRight className="h-3.5 w-3.5 text-emerald-400" /> Exportar CSV
            </button>
            <button
              onClick={handleResetTransactions}
              className="px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted/50 text-muted-foreground hover:text-foreground text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              title="Remover todas as transações"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" /> Limpar Histórico
            </button>
          </div>
        </div>

        {/* Search & Filters Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-card border border-border p-3 rounded-xl">
          <div>
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest block mb-1">
              Buscar Lançamento
            </span>
            <input
              type="text"
              placeholder="Filtrar por descrição..."
              value={finSearchQuery}
              onChange={(e) => setFinSearchQuery(e.target.value)}
              className="w-full glass rounded-lg px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/35 outline-none focus:border-primary/40 transition bg-background"
            />
          </div>
          <div>
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest block mb-1">
              Tipo de Lançamento
            </span>
            <select
              value={finTypeFilter}
              onChange={(e) => setFinTypeFilter(e.target.value as "all" | "income" | "expense")}
              className="w-full glass rounded-lg px-2.5 py-1.5 text-xs text-foreground outline-none bg-background cursor-pointer"
            >
              <option value="all">Todos os Lançamentos</option>
              <option value="income">Apenas Receitas (+)</option>
              <option value="expense">Apenas Despesas (-)</option>
            </select>
          </div>
          <div>
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest block mb-1">
              Filtrar Categoria
            </span>
            <select
              value={finCategoryFilter}
              onChange={(e) => setFinCategoryFilter(e.target.value)}
              className="w-full glass rounded-lg px-2.5 py-1.5 text-xs text-foreground outline-none bg-background cursor-pointer"
            >
              <option value="all">Todas as Categorias</option>
              <option value="Tráfego Pago">Tráfego Pago</option>
              <option value="Mentoria">Mentoria</option>
              <option value="Infoproduto">Infoproduto</option>
              <option value="Dropshipping">Dropshipping</option>
              <option value="Ferramentas">Ferramentas</option>
              <option value="Outros">Outros</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border text-[11px] text-muted-foreground uppercase tracking-widest font-black">
                <th className="py-2.5 px-3">Data</th>
                <th className="py-2.5 px-3">Descrição</th>
                <th className="py-2.5 px-3">Categoria</th>
                <th className="py-2.5 px-3">Tipo</th>
                <th className="py-2.5 px-3 text-right">Valor</th>
                <th className="py-2.5 px-3 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.02]">
              {filteredTransactions.map((tx) => {
                const isIncome = tx.type === "income";
                const catColors =
                  {
                    "Tráfego Pago": "bg-red-500/10 border-red-500/20 text-red-400",
                    Mentoria: "bg-primary/10 border-primary/20 text-primary",
                    Infoproduto: "bg-cyan-500/10 border-cyan-500/20 text-cyan-400",
                    Dropshipping: "bg-pink-500/10 border-pink-500/20 text-pink-400",
                    Ferramentas: "bg-amber-500/10 border-amber-500/20 text-amber-400",
                    Outros: "bg-card border-border text-muted-foreground",
                  }[tx.category] || "bg-card border-border text-muted-foreground";

                return (
                  <tr key={tx.id} className="text-xs hover:bg-card transition duration-150">
                    <td className="py-3 px-3 text-muted-foreground font-medium">
                      {tx.date.split("-").reverse().join("/")}
                    </td>
                    <td className="py-3 px-3 font-semibold text-foreground truncate max-w-[200px]">
                      {tx.description}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-[11px] font-black px-2 py-0.5 rounded border uppercase tracking-wider ${catColors}`}
                      >
                        {tx.category}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-[11px] font-bold ${isIncome ? "text-emerald-400" : "text-red-400"}`}
                      >
                        {isIncome ? "Entrada" : "Saída"}
                      </span>
                    </td>
                    <td
                      className={`py-3 px-3 font-black text-right ${isIncome ? "text-emerald-400" : "text-red-400"}`}
                    >
                      {isIncome ? "+ " : "- "}R${" "}
                      {tx.amount.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        onClick={() => handleDeleteTransaction(tx.id)}
                        className="p-1 hover:bg-destructive/10 rounded-lg text-muted-foreground hover:text-rose-450 transition cursor-pointer"
                        title="Remover movimentação"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filteredTransactions.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-xs text-muted-foreground/40 font-medium"
                  >
                    Nenhum lançamento financeiro corresponde aos filtros aplicados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
