import { brl, money } from "@/lib/utils-format";

export type MetricKind =
  | "text" | "currency" | "int" | "float" | "percent" | "ratio" | "budget";

export type ColumnDef = {
  key: string;
  label: string;
  shortLabel?: string;
  kind: MetricKind;
  /** If true, positive values render in --metric-positive; zero neutral. */
  positive?: boolean;
  /** If true, negative values render in --metric-negative. */
  negative?: boolean;
  align?: "left" | "right";
};

export const COLUMN_CATALOG: ColumnDef[] = [
  // Núcleo
  { key: "budget", label: "Orçamento", kind: "budget", align: "right" },
  { key: "sales", label: "Vendas (Stripe)", kind: "int", align: "right", positive: true },
  { key: "spend", label: "Gastos", kind: "currency", align: "right" },
  { key: "revenue", label: "Faturamento", kind: "currency", align: "right", positive: true },
  { key: "cpa", label: "CPA", kind: "currency", align: "right" },
  { key: "profit", label: "Lucro", kind: "currency", align: "right", positive: true, negative: true },
  { key: "roas", label: "ROAS", kind: "ratio", align: "right", positive: true },
  { key: "margin", label: "Margem", kind: "percent", align: "right", positive: true, negative: true },
  { key: "roi", label: "ROI", kind: "percent", align: "right", positive: true, negative: true },

  // Funil
  { key: "ic", label: "Finalização de compra iniciada", shortLabel: "IC", kind: "int", align: "right" },
  { key: "cpi", label: "Custo por finalização de compra iniciada", shortLabel: "CPI", kind: "currency", align: "right" },
  { key: "atc", label: "Adicionar ao carrinho", kind: "int", align: "right" },
  { key: "cpatc", label: "Custo por ATC", kind: "currency", align: "right" },
  { key: "leads", label: "Leads", kind: "int", align: "right" },
  { key: "cpl", label: "Custo por Lead", shortLabel: "CPL", kind: "currency", align: "right" },
  { key: "regs", label: "Cadastros", kind: "int", align: "right" },
  { key: "cpreg", label: "Custo por Cadastro", shortLabel: "CPCad", kind: "currency", align: "right" },
  { key: "add_payment_info", label: "Add. Info Pagamento", kind: "int", align: "right" },

  // Cliques / tráfego
  { key: "clicks", label: "Cliques", kind: "int", align: "right" },
  { key: "cpc", label: "Custo por clique", shortLabel: "CPC", kind: "currency", align: "right" },
  { key: "ctr", label: "CTR", kind: "percent", align: "right" },
  { key: "inline_link_clicks", label: "Cliques no link", kind: "int", align: "right" },
  { key: "outbound_clicks", label: "Cliques externos", kind: "int", align: "right" },
  { key: "unique_clicks", label: "Cliques únicos", kind: "int", align: "right" },
  { key: "impressions", label: "Impressões", kind: "int", align: "right" },
  { key: "cpm", label: "CPM", kind: "currency", align: "right" },
  { key: "reach", label: "Alcance", kind: "int", align: "right" },
  { key: "frequency", label: "Frequência", kind: "float", align: "right" },

  // Landing page / conversão
  { key: "lpv", label: "Visualizações de página", shortLabel: "Vis. Pág.", kind: "int", align: "right" },
  { key: "cpv", label: "Custo por visualização de página", shortLabel: "CPV", kind: "currency", align: "right" },
  { key: "icr", label: "Taxa de ICs (IC / vis. de pág.)", shortLabel: "ICR", kind: "percent", align: "right" },
  { key: "con", label: "Taxa de conexão (vis. de pág. / cliques)", shortLabel: "CON", kind: "percent", align: "right" },
  { key: "conversion", label: "Vendas / vis. de pág.", shortLabel: "Conversão", kind: "percent", align: "right" },
  { key: "conv_checkout", label: "Vendas / IC", shortLabel: "Conv. Checkout", kind: "percent", align: "right" },
  { key: "conv_clicks", label: "Vendas / cliques", shortLabel: "Conv. Cliques", kind: "percent", align: "right" },

  // Vídeo
  { key: "video_plays", label: "Vídeos iniciados", kind: "int", align: "right" },
  { key: "video_p25", label: "Vídeos 25%", kind: "int", align: "right" },
  { key: "video_p50", label: "Vídeos 50%", kind: "int", align: "right" },
  { key: "video_p75", label: "Vídeos 75%", kind: "int", align: "right" },
  { key: "video_p95", label: "Vídeos 95%", kind: "int", align: "right" },
  { key: "video_p100", label: "Vídeos 100%", kind: "int", align: "right" },
  { key: "video_thruplay", label: "ThruPlays", kind: "int", align: "right" },
  { key: "video_avg_time", label: "Tempo médio de vídeo (s)", kind: "float", align: "right" },
  { key: "hook_rate", label: "Vídeos 3s / impressões", shortLabel: "Hook", kind: "percent", align: "right" },
  { key: "play_rate_hook", label: "Iniciados / impressões", shortLabel: "Play Rate Hook", kind: "percent", align: "right" },
  { key: "hold_rate", label: "Vídeos 75% / impressões", shortLabel: "Hold Rate", kind: "percent", align: "right" },
  { key: "retention", label: "3s / iniciados", shortLabel: "Retenção", kind: "percent", align: "right" },
  { key: "retention_body", label: "75% / iniciados", shortLabel: "Retenção Body", kind: "percent", align: "right" },
  { key: "retention_75", label: "Retenção Vídeo 75%", shortLabel: "Retenção 75%", kind: "percent", align: "right" },
  { key: "cta_rate", label: "Cliques no link / 75%", shortLabel: "CTA", kind: "percent", align: "right" },
  { key: "conv_body", label: "Vendas / 75%", shortLabel: "Conv. Body", kind: "percent", align: "right" },

  // Pedidos por status
  { key: "sales_pending", label: "Vendas Pendentes", kind: "int", align: "right" },
  { key: "cpp", label: "Custo por venda pendente", shortLabel: "CPP", kind: "currency", align: "right" },
  { key: "sales_total", label: "Vendas Totais", kind: "int", align: "right" },
  { key: "cpt", label: "Custo por venda total", shortLabel: "CPT", kind: "currency", align: "right" },
  { key: "sales_refunded", label: "Vendas Reembolsadas", shortLabel: "Vendas Reemb.", kind: "int", align: "right" },
  { key: "sales_rejected", label: "Vendas Recusadas", kind: "int", align: "right" },
  { key: "sales_incomplete", label: "Vendas Incompletas", shortLabel: "Incompl.", kind: "int", align: "right" },
  { key: "cpar", label: "Custo por venda recusada", shortLabel: "CPAR", kind: "currency", align: "right" },
  { key: "revenue_gross", label: "Faturamento Bruto", shortLabel: "Fat. Bruto", kind: "currency", align: "right" },
  { key: "revenue_pending", label: "Faturamento Pendente", shortLabel: "Fat. Pendente", kind: "currency", align: "right" },
  { key: "revenue_refunded", label: "Faturamento Reembolsado", shortLabel: "Fat. Reemb.", kind: "currency", align: "right" },

  // Meta pixel
  { key: "purchases_meta", label: "Compras (Meta Pixel)", kind: "int", align: "right" },
  { key: "arpu", label: "Receita por usuário", shortLabel: "ARPU", kind: "currency", align: "right" },

  // Custos extras (Meta)
  { key: "cost_link_click", label: "Custo por clique no link", shortLabel: "CPC (link)", kind: "currency", align: "right" },
  { key: "cost_outbound", label: "Custo por clique externo", kind: "currency", align: "right" },
  { key: "link_ctr", label: "CTR (cliques no link)", shortLabel: "CTR link", kind: "percent", align: "right" },
  { key: "unique_ctr", label: "CTR único", kind: "percent", align: "right" },
  { key: "cost_unique_click", label: "Custo por clique único", kind: "currency", align: "right" },
  { key: "cpm_reach", label: "Custo por 1.000 alcançados", kind: "currency", align: "right" },
  { key: "cost_thruplay", label: "Custo por ThruPlay", kind: "currency", align: "right" },
  { key: "cost_video_play", label: "Custo por vídeo iniciado", kind: "currency", align: "right" },
  { key: "cost_purchase_meta", label: "Custo por compra (Meta Pixel)", kind: "currency", align: "right" },
  { key: "cost_payment_info", label: "Custo por info. de pagamento", kind: "currency", align: "right" },
  { key: "atc_rate", label: "Taxa de carrinho (ATC / vis. pág.)", kind: "percent", align: "right" },

  // Metadados
  { key: "account_name", label: "Conta de Anúncios", shortLabel: "CA", kind: "text", align: "left" },
];

export const DEFAULT_COLUMNS: string[] = [
  "budget", "sales", "purchases_meta", "spend", "revenue", "cpa", "profit", "roas", "roi", "ctr", "cpc", "impressions", "clicks",
];

export const NA = Symbol("na");
export type Cell = number | string | typeof NA | null;

export function formatCell(value: Cell, kind: MetricKind, currency: string = "BRL"): string {
  if (value === NA) return "N/A";
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value;
  const n = value as number;
  if (kind === "currency" || kind === "budget") return money(n, currency);
  if (kind === "ratio") return `${n.toFixed(2)}x`;
  if (kind === "percent") return `${(n * 100).toFixed(1)}%`;
  if (kind === "int") return Math.round(n).toLocaleString("pt-BR");
  if (kind === "float") return n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  return String(n);
}

/** Divide with N/A on divisor 0. */
export function safeDiv(num: number, den: number): Cell {
  if (!den) return NA;
  return num / den;
}

/** Groups for the column picker (by key order ranges). */
export const COLUMN_GROUPS: { label: string; keys: string[] }[] = [
  { label: "Resultado", keys: ["budget","sales","spend","revenue","cpa","profit","roas","margin","roi","arpu"] },
  { label: "Funil", keys: ["ic","cpi","atc","cpatc","atc_rate","leads","cpl","regs","cpreg","add_payment_info","cost_payment_info"] },
  { label: "Cliques e alcance", keys: ["clicks","cpc","ctr","inline_link_clicks","cost_link_click","link_ctr","outbound_clicks","cost_outbound","unique_clicks","unique_ctr","cost_unique_click","impressions","cpm","reach","cpm_reach","frequency"] },
  { label: "Página e conversão", keys: ["lpv","cpv","icr","con","conversion","conv_checkout","conv_clicks"] },
  { label: "Vídeo", keys: ["video_plays","cost_video_play","video_p25","video_p50","video_p75","video_p95","video_p100","video_thruplay","cost_thruplay","video_avg_time","hook_rate","play_rate_hook","hold_rate","retention","retention_body","retention_75","cta_rate","conv_body"] },
  { label: "Pedidos", keys: ["sales_pending","cpp","sales_total","cpt","sales_refunded","sales_rejected","cpar","sales_incomplete","revenue_gross","revenue_pending","revenue_refunded"] },
  { label: "Meta Pixel", keys: ["purchases_meta","cost_purchase_meta"] },
  { label: "Outros", keys: ["account_name"] },
];

export const BUILTIN_PRESETS: { name: string; columns: string[] }[] = [
  { name: "Padrão", columns: DEFAULT_COLUMNS },
  { name: "Vendas / ROI", columns: ["budget","spend","sales","revenue","cpa","profit","roas","roi","margin","ic","cpi"] },
  { name: "Criativos de vídeo", columns: ["spend","impressions","hook_rate","hold_rate","retention","video_thruplay","cost_thruplay","ctr","cpc","sales","cpa"] },
  { name: "Tráfego e página", columns: ["spend","impressions","cpm","reach","frequency","clicks","ctr","cpc","inline_link_clicks","link_ctr","lpv","cpv","con","icr"] },
];
