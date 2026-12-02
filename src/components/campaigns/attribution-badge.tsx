import { CheckCircle2, AlertTriangle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";

export function AttributionBadge({ totalPaid, attributed }: { totalPaid: number; attributed: number }) {
  if (totalPaid === 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-2.5 py-1 text-xs text-muted-foreground">
        Sem vendas pagas no período
      </span>
    );
  }
  const pctUnattr = (totalPaid - attributed) / totalPaid;
  const tone =
    pctUnattr === 0 ? "success" : pctUnattr < 0.05 ? "warning" : "destructive";
  const color = tone === "success"
    ? "border-[hsl(var(--success)/0.4)] bg-[hsl(var(--success)/0.1)] text-[hsl(var(--success))]"
    : tone === "warning"
    ? "border-[hsl(var(--warning)/0.4)] bg-[hsl(var(--warning)/0.1)] text-[hsl(var(--warning))]"
    : "border-destructive/40 bg-destructive/10 text-destructive";
  const label = pctUnattr === 0
    ? "Todas as vendas atribuídas"
    : `${(pctUnattr * 100).toFixed(1)}% de vendas sem atribuição (${totalPaid - attributed}/${totalPaid})`;
  const Icon = pctUnattr === 0 ? CheckCircle2 : AlertTriangle;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${color}`}>
            <Icon className="h-3.5 w-3.5" />
            {label}
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          Atribuição: cliente clica em um link do workspace → chega ao checkout → pedido pago com o mesmo click_id. Pedidos pagos sem esse encadeamento aparecem como "não atribuídos".
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
