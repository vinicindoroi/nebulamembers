import { COLUMN_CATALOG, formatCell, safeDiv, NA, type Cell, type ColumnDef } from "@/lib/campaigns/columns";
import type { CampaignRow, CampaignLevel } from "@/lib/meta-campaigns.functions";
import { toggleNodeStatus, updateNode, archiveNode, duplicateCampaign } from "@/lib/meta-campaigns.functions";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Pencil, Check, X, Loader2, Plus, ArrowUp, ArrowDown, ChevronsUpDown, Eye, EyeOff, MoreHorizontal, Copy, ClipboardCopy, Trash2 } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";


type Totals = {
  sales: number; spend: number; revenue: number; ic: number; impressions: number; clicks: number; budget: number;
  reach: number; inline_link_clicks: number; outbound_clicks: number; unique_clicks: number;
  landing_page_views: number; add_to_cart: number; purchases_meta: number;
  leads: number; complete_registration: number; add_payment_info: number;
  video_plays: number; video_p25: number; video_p50: number; video_p75: number;
  video_p95: number; video_p100: number; video_thruplay: number;
  sales_pending: number; sales_refunded: number; sales_rejected: number; sales_incomplete: number; sales_total: number;
  revenue_pending: number; revenue_refunded: number; revenue_gross: number;
};

export function CampaignsTable({
  rows, totals, visibleColumns, selected, onToggleSelected, onToggleAll,
  workspaceId, level, currency = "BRL", loading = false,
}: {
  rows: CampaignRow[];
  totals: Totals;
  visibleColumns: string[];
  selected: Set<string>;
  onToggleSelected: (id: string) => void;
  onToggleAll: (all: boolean) => void;
  workspaceId: string;
  level: CampaignLevel;
  currency?: string;
  loading?: boolean;
}) {
  const qc = useQueryClient();
  const toggleFn = useServerFn(toggleNodeStatus);
  const toggleMut = useMutation({
    mutationFn: (v: { rowId: string; active: boolean }) =>
      toggleFn({ data: { workspaceId, level: level as any, rowId: v.rowId, active: v.active } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["campaign-rows"] });
      toast.success("Status atualizado no Meta");
    },
    onError: (e: any) => toast.error(e.message ?? "Falha ao atualizar status"),
  });
  const canToggle = level === "campaign" || level === "adset" || level === "ad";

  const updateFn = useServerFn(updateNode);
  const updateMut = useMutation({
    mutationFn: (v: { rowId: string; name?: string; dailyBudget?: number }) =>
      updateFn({ data: { workspaceId, level: level as any, rowId: v.rowId, name: v.name, dailyBudget: v.dailyBudget } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["campaign-rows"] });
      toast.success("Atualizado no Meta");
      setEditing(null);
    },
    onError: (e: any) => toast.error(e.message ?? "Falha ao atualizar"),
  });
  const archiveFn = useServerFn(archiveNode);
  const archiveMut = useMutation({
    mutationFn: (rowId: string) => archiveFn({ data: { workspaceId, level: level as any, rowId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["campaign-rows"] });
      toast.success("Excluído (arquivado) no Meta");
      setConfirmDelete(null);
    },
    onError: (e: any) => toast.error(e.message ?? "Falha ao excluir"),
  });
  const dupFn = useServerFn(duplicateCampaign);
  const dupMut = useMutation({
    mutationFn: (rowId: string) => dupFn({ data: { workspaceId, rowId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["campaign-rows"] });
      toast.success("Campanha duplicada (nasce pausada)");
    },
    onError: (e: any) => toast.error(e.message ?? "Falha ao duplicar"),
  });
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null);
  const canActions = level === "campaign" || level === "adset" || level === "ad";
  const copyId = async (id: string) => {
    try { await navigator.clipboard.writeText(id); toast.success("ID copiado"); }
    catch { toast.error("Não foi possível copiar o ID"); }
  };

  const [editing, setEditing] = useState<{ rowId: string; field: "name" | "budget" } | null>(null);
  const [editValue, setEditValue] = useState("");
  const startEdit = (rowId: string, field: "name" | "budget", initial: string) => {
    setEditing({ rowId, field });
    setEditValue(initial);
  };
  const commitEdit = (row: CampaignRow) => {
    if (!editing) return;
    if (editing.field === "name") {
      const v = editValue.trim();
      if (!v || v === row.name) { setEditing(null); return; }
      updateMut.mutate({ rowId: row.id, name: v });
    } else {
      const n = Number(editValue.replace(",", "."));
      const nb = nativeBudget(row);
      if (!isFinite(n) || n <= 0 || n === nb.value) { setEditing(null); return; }
      updateMut.mutate({ rowId: row.id, dailyBudget: n });
    }
  };
  /** Converted rows show budgets in the display currency, but Meta takes them in the account's own currency. */
  const nativeBudget = (row: CampaignRow) => {
    const x = row as CampaignRow & { native_currency?: string; native_budget?: number | null };
    return x.native_currency ? { value: x.native_budget ?? null, currency: x.native_currency } : { value: row.budget ?? null, currency: null as string | null };
  };
  const canEditName = level === "campaign" || level === "adset" || level === "ad";
  const canEditBudget = level === "campaign" || level === "adset";

  const canManualSale = false;
  const [manualSaleRow, setManualSaleRow] = useState<{ id: string; name: string } | null>(null);

  // Per-row name hide toggle (persisted)
  const hiddenKey = `campaigns-hidden-names:${workspaceId}`;
  const [hiddenNames, setHiddenNames] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try { return new Set(JSON.parse(localStorage.getItem(hiddenKey) || "[]")); } catch { return new Set(); }
  });
  useEffect(() => {
    try { localStorage.setItem(hiddenKey, JSON.stringify(Array.from(hiddenNames))); } catch {}
  }, [hiddenNames, hiddenKey]);
  const isHidden = (id: string) => hiddenNames.has(id);
  const toggleHidden = (id: string) => {
    setHiddenNames((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  



  const cols = visibleColumns
    .map((k) => COLUMN_CATALOG.find((c) => c.key === k))
    .filter(Boolean) as ColumnDef[];
  const [roiMode, setRoiMode] = useState<"percent" | "value">("percent");
  useEffect(() => {
    try {
      setRoiMode(localStorage.getItem(`campaigns-roi-mode:${workspaceId}`) === "value" ? "value" : "percent");
    } catch { /* Keep the default if storage is unavailable. */ }
  }, [workspaceId]);
  const changeRoiMode = (mode: "percent" | "value") => {
    setRoiMode(mode);
    try { localStorage.setItem(`campaigns-roi-mode:${workspaceId}`, mode); } catch {}
  };

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someSelected = !allSelected && rows.some((r) => selected.has(r.id));

  const metricsFor = (r: CampaignRow): Record<string, Cell> => {
    const profit = r.revenue - r.spend;
    return {
      budget: r.budget ?? null,
      sales: r.sales,
      spend: r.spend,
      revenue: r.revenue,
      cpa: safeDiv(r.spend, r.sales),
      profit: r.revenue || r.spend ? profit : null,
      roas: safeDiv(r.revenue, r.spend),
      margin: safeDiv(profit, r.revenue),
       roi: roiMode === "value" ? safeDiv(r.revenue, r.spend) : safeDiv(profit, r.spend),
      // Funil
      ic: r.ic,
      cpi: safeDiv(r.spend, r.ic),
      atc: r.add_to_cart,
      cpatc: safeDiv(r.spend, r.add_to_cart),
      leads: r.leads,
      cpl: safeDiv(r.spend, r.leads),
      regs: r.complete_registration,
      cpreg: safeDiv(r.spend, r.complete_registration),
      add_payment_info: r.add_payment_info,
      // Cliques / tráfego
      clicks: r.clicks,
      cpc: safeDiv(r.spend, r.clicks),
      ctr: safeDiv(r.clicks, r.impressions),
      inline_link_clicks: r.inline_link_clicks,
      outbound_clicks: r.outbound_clicks,
      unique_clicks: r.unique_clicks,
      impressions: r.impressions,
      cpm: r.impressions ? (r.spend / r.impressions) * 1000 : NA,
      reach: r.reach || NA,
      frequency: r.frequency || NA,
      // Landing page / conversão
      lpv: r.landing_page_views,
      cpv: safeDiv(r.spend, r.landing_page_views),
      icr: safeDiv(r.ic, r.landing_page_views),
      con: safeDiv(r.landing_page_views, r.clicks),
      conversion: safeDiv(r.sales, r.landing_page_views),
      conv_checkout: safeDiv(r.sales, r.ic),
      conv_clicks: safeDiv(r.sales, r.clicks),
      // Vídeo
      video_plays: r.video_plays,
      video_p25: r.video_p25,
      video_p50: r.video_p50,
      video_p75: r.video_p75,
      video_p95: r.video_p95,
      video_p100: r.video_p100,
      video_thruplay: r.video_thruplay,
      video_avg_time: r.video_avg_time_watched || NA,
      hook_rate: safeDiv(r.video_p25, r.impressions),
      play_rate_hook: safeDiv(r.video_plays, r.impressions),
      hold_rate: safeDiv(r.video_p75, r.impressions),
      retention: safeDiv(r.video_p25, r.video_plays),
      retention_body: safeDiv(r.video_p75, r.video_plays),
      retention_75: safeDiv(r.video_p75, r.video_plays),
      cta_rate: safeDiv(r.inline_link_clicks, r.video_p75),
      conv_body: safeDiv(r.sales, r.video_p75),
      // Pedidos por status
      sales_pending: r.sales_pending,
      cpp: safeDiv(r.spend, r.sales_pending),
      sales_total: r.sales_total,
      cpt: safeDiv(r.spend, r.sales_total),
      sales_refunded: r.sales_refunded,
      sales_rejected: r.sales_rejected,
      sales_incomplete: r.sales_incomplete,
      cpar: safeDiv(r.spend, r.sales_rejected),
      revenue_gross: r.revenue_gross,
      revenue_pending: r.revenue_pending,
      revenue_refunded: r.revenue_refunded,
      // Meta pixel
      purchases_meta: r.purchases_meta,
      arpu: safeDiv(r.revenue, r.sales),
      // Metadados
      cost_link_click: safeDiv(r.spend, r.inline_link_clicks),
      cost_outbound: safeDiv(r.spend, r.outbound_clicks),
      link_ctr: safeDiv(r.inline_link_clicks, r.impressions),
      unique_ctr: r.reach ? safeDiv(r.unique_clicks, r.reach) : NA,
      cost_unique_click: safeDiv(r.spend, r.unique_clicks),
      cpm_reach: r.reach ? (r.spend / r.reach) * 1000 : NA,
      cost_thruplay: safeDiv(r.spend, r.video_thruplay),
      cost_video_play: safeDiv(r.spend, r.video_plays),
      cost_purchase_meta: safeDiv(r.spend, r.purchases_meta),
      cost_payment_info: safeDiv(r.spend, r.add_payment_info),
      atc_rate: safeDiv(r.add_to_cart, r.landing_page_views),
      account_name: r.account_name ?? "—",
    };
  };

  const totalsMetrics: Record<string, Cell> = (() => {
    const profit = totals.revenue - totals.spend;
    return {
      budget: totals.budget || null,
      sales: totals.sales,
      spend: totals.spend,
      revenue: totals.revenue,
      cpa: safeDiv(totals.spend, totals.sales),
      profit,
      roas: safeDiv(totals.revenue, totals.spend),
      margin: safeDiv(profit, totals.revenue),
       roi: roiMode === "value" ? safeDiv(totals.revenue, totals.spend) : safeDiv(profit, totals.spend),
      ic: totals.ic,
      cpi: safeDiv(totals.spend, totals.ic),
      atc: totals.add_to_cart,
      cpatc: safeDiv(totals.spend, totals.add_to_cart),
      leads: totals.leads,
      cpl: safeDiv(totals.spend, totals.leads),
      regs: totals.complete_registration,
      cpreg: safeDiv(totals.spend, totals.complete_registration),
      add_payment_info: totals.add_payment_info,
      clicks: totals.clicks,
      cpc: safeDiv(totals.spend, totals.clicks),
      ctr: safeDiv(totals.clicks, totals.impressions),
      inline_link_clicks: totals.inline_link_clicks,
      outbound_clicks: totals.outbound_clicks,
      unique_clicks: totals.unique_clicks,
      impressions: totals.impressions,
      cpm: totals.impressions ? (totals.spend / totals.impressions) * 1000 : NA,
      reach: totals.reach || NA,
      frequency: NA,
      lpv: totals.landing_page_views,
      cpv: safeDiv(totals.spend, totals.landing_page_views),
      icr: safeDiv(totals.ic, totals.landing_page_views),
      con: safeDiv(totals.landing_page_views, totals.clicks),
      conversion: safeDiv(totals.sales, totals.landing_page_views),
      conv_checkout: safeDiv(totals.sales, totals.ic),
      conv_clicks: safeDiv(totals.sales, totals.clicks),
      video_plays: totals.video_plays,
      video_p25: totals.video_p25,
      video_p50: totals.video_p50,
      video_p75: totals.video_p75,
      video_p95: totals.video_p95,
      video_p100: totals.video_p100,
      video_thruplay: totals.video_thruplay,
      video_avg_time: NA,
      hook_rate: safeDiv(totals.video_p25, totals.impressions),
      play_rate_hook: safeDiv(totals.video_plays, totals.impressions),
      hold_rate: safeDiv(totals.video_p75, totals.impressions),
      retention: safeDiv(totals.video_p25, totals.video_plays),
      retention_body: safeDiv(totals.video_p75, totals.video_plays),
      retention_75: safeDiv(totals.video_p75, totals.video_plays),
      cta_rate: safeDiv(totals.inline_link_clicks, totals.video_p75),
      conv_body: safeDiv(totals.sales, totals.video_p75),
      sales_pending: totals.sales_pending,
      cpp: safeDiv(totals.spend, totals.sales_pending),
      sales_total: totals.sales_total,
      cpt: safeDiv(totals.spend, totals.sales_total),
      sales_refunded: totals.sales_refunded,
      sales_rejected: totals.sales_rejected,
      sales_incomplete: totals.sales_incomplete,
      cpar: safeDiv(totals.spend, totals.sales_rejected),
      revenue_gross: totals.revenue_gross,
      revenue_pending: totals.revenue_pending,
      revenue_refunded: totals.revenue_refunded,
      purchases_meta: totals.purchases_meta,
      arpu: safeDiv(totals.revenue, totals.sales),
      cost_link_click: safeDiv(totals.spend, totals.inline_link_clicks),
      cost_outbound: safeDiv(totals.spend, totals.outbound_clicks),
      link_ctr: safeDiv(totals.inline_link_clicks, totals.impressions),
      unique_ctr: totals.reach ? safeDiv(totals.unique_clicks, totals.reach) : NA,
      cost_unique_click: safeDiv(totals.spend, totals.unique_clicks),
      cpm_reach: totals.reach ? (totals.spend / totals.reach) * 1000 : NA,
      cost_thruplay: safeDiv(totals.spend, totals.video_thruplay),
      cost_video_play: safeDiv(totals.spend, totals.video_plays),
      cost_purchase_meta: safeDiv(totals.spend, totals.purchases_meta),
      cost_payment_info: safeDiv(totals.spend, totals.add_payment_info),
      atc_rate: safeDiv(totals.add_to_cart, totals.landing_page_views),
      account_name: "—",
    };
  })();

  const cellClass = (col: ColumnDef, val: Cell) => {
    if (val === NA) return "text-metric-na";
    if (typeof val !== "number") return "";
    if (col.key === "roas") {
      if (val >= 1) return "text-metric-positive";
      return "text-metric-negative";
    }
    if (col.positive && val > 0) return "text-metric-positive";
    if (col.negative && val < 0) return "text-metric-negative";
    return "";
  };
  const formatMetric = (col: ColumnDef, val: Cell) =>
    formatCell(val, col.key === "roi" && roiMode === "value" ? "ratio" : col.kind, currency);

  const DEFAULT_NAME_W = 320;
  const DEFAULT_COL_W = 140;
  const CONTROLS_W = 84;
  const MIN_W = 60;
  const NAME_MIN_W = 72;
  const storageKey = `campaigns-col-widths:${level}`;
  const [widths, setWidths] = useState<Record<string, number>>(() => {
    if (typeof window === "undefined") return {};
    try { return JSON.parse(localStorage.getItem(storageKey) || "{}"); } catch { return {}; }
  });
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(widths)); } catch {}
  }, [widths, storageKey]);
  const resizing = useRef<{ key: string; startX: number; startW: number } | null>(null);
  const onResizeDown = useCallback((key: string, currentW: number) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    resizing.current = { key, startX: e.clientX, startW: currentW };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const onMove = (ev: MouseEvent) => {
      const activeResize = resizing.current;
      if (!activeResize) return;
      const dx = ev.clientX - activeResize.startX;
      const min = activeResize.key === "__name" ? NAME_MIN_W : MIN_W;
      const next = Math.max(min, activeResize.startW + dx);
      setWidths((w) => ({ ...w, [activeResize.key]: next }));
    };
    const onUp = () => {
      resizing.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, []);
  const nameW = widths["__name"] ?? DEFAULT_NAME_W;
  const widthFor = (k: string) => widths[k] ?? DEFAULT_COL_W;
  const actionsW = canActions ? 48 : 0;
  const tableW = CONTROLS_W + nameW + cols.reduce((total, col) => total + widthFor(col.key), 0) + actionsW;

  // Sort state: click header to cycle asc -> desc -> none
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const cycleSort = (key: string) => {
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, dir: "desc" };
      if (prev.dir === "desc") return { key, dir: "asc" };
      return null;
    });
  };
  const sortedRows = (() => {
    if (!sort) return rows;
    const key = sort.key;
    const dir = sort.dir === "asc" ? 1 : -1;
    const rank = (r: CampaignRow) => {
      const v = metricsFor(r)[key];
      if (v === NA || v === null || v === undefined) return { n: Number.POSITIVE_INFINITY, s: "" as string, isNum: true };
      if (typeof v === "number") return { n: v, s: "", isNum: true };
      return { n: 0, s: String(v).toLowerCase(), isNum: false };
    };
    return [...rows].sort((a, b) => {
      const ra = rank(a); const rb = rank(b);
      // Push NA/null to bottom regardless of dir
      const aNA = ra.isNum && !isFinite(ra.n);
      const bNA = rb.isNum && !isFinite(rb.n);
      if (aNA && !bNA) return 1;
      if (!aNA && bNA) return -1;
      if (ra.isNum && rb.isNum) return (ra.n - rb.n) * dir;
      return ra.s.localeCompare(rb.s) * dir;
    });
  })();


  const selectedIds = rows.filter((r) => selected.has(r.id)).map((r) => r.id);
  const anyVisibleInSelection = selectedIds.some((id) => !isHidden(id));
  const bulkToggleNames = () => {
    setHiddenNames((prev) => {
      const next = new Set(prev);
      if (anyVisibleInSelection) selectedIds.forEach((id) => next.add(id));
      else selectedIds.forEach((id) => next.delete(id));
      return next;
    });
  };
  const bulkSetStatus = (active: boolean) => {
    if (!canToggle) return;
    selectedIds.forEach((id) => toggleMut.mutate({ rowId: id, active }));
  };

  return (
    <div className="rounded-lg border border-border bg-card/40">
      {visibleColumns.includes("roi") && (
        <div className="flex items-center justify-end gap-2 border-b border-border px-3 py-2 text-xs">
          <span className="text-muted-foreground">ROI</span>
          <div role="group" aria-label="Exibição do ROI" className="inline-flex rounded-md border border-border p-0.5">
            <Button size="sm" variant={roiMode === "percent" ? "secondary" : "ghost"} className="h-7 min-w-10 px-2" aria-pressed={roiMode === "percent"} onClick={() => changeRoiMode("percent")}>%</Button>
            <Button size="sm" variant={roiMode === "value" ? "secondary" : "ghost"} className="h-7 px-2" aria-pressed={roiMode === "value"} onClick={() => changeRoiMode("value")}>Valor</Button>
          </div>
        </div>
      )}
      {selected.size > 0 && (
        <div className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-border bg-primary/10 px-3 py-2 text-sm backdrop-blur">
          <span className="font-medium">
            {selected.size} {selected.size === 1 ? "selecionado" : "selecionados"}
          </span>
          <div className="mx-2 h-4 w-px bg-border" />
          <button
            onClick={bulkToggleNames}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs hover:bg-accent"
          >
            {anyVisibleInSelection ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {anyVisibleInSelection ? "Ocultar nomes" : "Mostrar nomes"}
          </button>
          {canToggle && (
            <>
              <button
                onClick={() => bulkSetStatus(true)}
                disabled={toggleMut.isPending}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs hover:bg-accent disabled:opacity-50"
              >
                Ativar
              </button>
              <button
                onClick={() => bulkSetStatus(false)}
                disabled={toggleMut.isPending}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs hover:bg-accent disabled:opacity-50"
              >
                Pausar
              </button>
            </>
          )}
          <div className="ml-auto">
            <button
              onClick={() => onToggleAll(false)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
              Limpar seleção
            </button>
          </div>
        </div>
      )}
      <div className="relative max-w-full overflow-x-auto overscroll-x-contain scrollbar-x-always touch-auto">


        <table
          className="isolate border-collapse text-sm tabular"
          style={{ tableLayout: "fixed", width: tableW, minWidth: tableW }}
        >
          <colgroup>
            <col style={{ width: CONTROLS_W }} />
            <col style={{ width: nameW }} />
            {cols.map((c) => (
              <col key={c.key} style={{ width: widthFor(c.key) }} />
            ))}
            {canActions && <col style={{ width: 48 }} />}
          </colgroup>
          <thead className="sticky top-0 z-20 bg-card/95 backdrop-blur">
            <tr className="border-b border-border">
              <th className="sticky left-0 z-50 overflow-hidden bg-card px-3 py-2.5 text-left font-medium">
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <Checkbox
                    checked={allSelected ? true : someSelected ? "indeterminate" : false}
                    onCheckedChange={(v) => onToggleAll(!!v)}
                  />
                  <span className="text-muted-foreground">Status</span>
                </div>
              </th>
              <th
                className="sticky z-40 overflow-hidden border-r border-border bg-card px-3 py-2.5 text-left font-medium"
                style={{ left: CONTROLS_W, width: nameW, minWidth: nameW, maxWidth: nameW }}
              >
                <span className="block truncate text-muted-foreground">Nome</span>
                <ResizeHandle onMouseDown={onResizeDown("__name", nameW)} />
              </th>
              {cols.map((c) => {
                const isSorted = sort?.key === c.key;
                return (
                  <th key={c.key} className="relative overflow-hidden whitespace-nowrap px-3 py-2.5 text-right font-medium text-muted-foreground">
                    <button
                      type="button"
                      onClick={() => cycleSort(c.key)}
                      className={cn(
                        "flex w-full items-center justify-end gap-1 truncate hover:text-foreground transition-colors",
                        isSorted && "text-foreground",
                      )}
                      title="Ordenar"
                    >
                       <span className="truncate" title={c.key === "roi" && roiMode === "value" ? "ROI (x)" : c.label}>{c.key === "roi" && roiMode === "value" ? "ROI (x)" : c.shortLabel ?? c.label}</span>
                      {isSorted ? (
                        sort!.dir === "desc" ? <ArrowDown className="h-3 w-3 shrink-0" /> : <ArrowUp className="h-3 w-3 shrink-0" />
                      ) : (
                        <ChevronsUpDown className="h-3 w-3 shrink-0 opacity-40" />
                      )}
                    </button>
                    <ResizeHandle onMouseDown={onResizeDown(c.key, widthFor(c.key))} />
                  </th>
                );
              })}
              {canActions && <th className="w-12 px-2 py-2.5" />}
            </tr>
          </thead>

          <tbody>
            {loading && (
              <tr>
                <td colSpan={cols.length + 2 + (canActions ? 1 : 0)} className="px-3 py-10 text-center text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Carregando os itens selecionados…</span>
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={cols.length + 2 + (canActions ? 1 : 0)} className="px-3 py-10 text-center text-sm text-muted-foreground">
                  Nenhum dado no período.
                </td>
              </tr>
            )}
            {sortedRows.map((r) => {
              const m = metricsFor(r);
              const active = r.status === "ACTIVE";
              return (
                <tr key={r.id} className={cn(
                  "group border-b border-border/50 hover:bg-accent/40",
                  selected.has(r.id) && "bg-primary/5",
                )}>
                  <td className="sticky left-0 z-50 overflow-hidden bg-card px-3 py-2 group-hover:bg-accent">
                    <div className="flex items-center gap-3">
                      <Checkbox checked={selected.has(r.id)} onCheckedChange={() => onToggleSelected(r.id)} />
                      <Switch
                        checked={active}
                        disabled={!canToggle || toggleMut.isPending}
                        onCheckedChange={(v) => toggleMut.mutate({ rowId: r.id, active: !!v })}
                        aria-label="Ativar/pausar"
                      />
                    </div>
                  </td>
                  <td
                    className="sticky z-40 overflow-hidden border-r border-border/60 bg-card px-3 py-2 group-hover:bg-accent"
                    style={{ left: CONTROLS_W, width: nameW, minWidth: nameW, maxWidth: nameW }}
                  >
                      <div className="min-w-0 overflow-hidden">
                        {editing?.rowId === r.id && editing.field === "name" ? (
                          <div className="flex items-center gap-1">
                            <Input
                              autoFocus
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitEdit(r);
                                if (e.key === "Escape") setEditing(null);
                              }}
                              className="h-7 text-sm"
                            />
                            <button className="text-muted-foreground hover:text-foreground" onClick={() => commitEdit(r)} disabled={updateMut.isPending} aria-label="Salvar">
                              {updateMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                            </button>
                            <button className="text-muted-foreground hover:text-foreground" onClick={() => setEditing(null)} aria-label="Cancelar">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
                            <div data-sensitive className={cn("min-w-0 flex-1 truncate font-medium", isHidden(r.id) && "blur-sm select-none")}>
                              {r.name}
                            </div>
                            <button
                              className="text-muted-foreground hover:text-foreground transition-colors shrink-0"
                              onClick={() => toggleHidden(r.id)}
                              aria-label={isHidden(r.id) ? "Mostrar nome" : "Ocultar nome"}
                              title={isHidden(r.id) ? "Mostrar nome" : "Ocultar nome"}
                            >
                              {isHidden(r.id)
                                ? <EyeOff className="h-3.5 w-3.5" />
                                : <Eye className="h-3.5 w-3.5" />}
                            </button>
                            {canEditName && (
                              <button
                                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-opacity"
                                onClick={() => startEdit(r.id, "name", r.name)}
                                aria-label="Editar nome"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                            {canManualSale && (
                              <button
                                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-primary transition-opacity"
                                onClick={() => setManualSaleRow({ id: r.id, name: r.name })}
                                aria-label="Gerenciar vendas manuais"
                                title="Gerenciar vendas manuais (admin)"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}

                        <div data-sensitive className="truncate text-xs text-muted-foreground">
                          {r.account_name ? `${r.account_name} · ` : ""}{r.status ?? "—"}
                        </div>
                      </div>
                  </td>
                  {cols.map((c) => {
                    const val = m[c.key];
                    const isBudgetCell = c.key === "budget" && canEditBudget;
                    const isEditingBudget = isBudgetCell && editing?.rowId === r.id && editing.field === "budget";
                    return (
                      <td key={c.key} className={cn("whitespace-nowrap px-3 py-2 text-right", cellClass(c, val))}>
                        {isEditingBudget ? (
                          <div className="flex items-center justify-end gap-1">
                            <Input
                              autoFocus
                              inputMode="decimal"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitEdit(r);
                                if (e.key === "Escape") setEditing(null);
                              }}
                              className="h-7 w-24 text-right text-sm"
                            />
                            {nativeBudget(r).currency && <span className="text-[10px] text-muted-foreground">{nativeBudget(r).currency}</span>}
                            <button className="text-muted-foreground hover:text-foreground" onClick={() => commitEdit(r)} disabled={updateMut.isPending} aria-label="Salvar">
                              {updateMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                            </button>
                            <button className="text-muted-foreground hover:text-foreground" onClick={() => setEditing(null)} aria-label="Cancelar">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                             <span data-sensitive>{formatMetric(c, val)}</span>
                            {isBudgetCell && typeof val === "number" && (
                              <button
                                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-opacity"
                                onClick={() => startEdit(r.id, "budget", String(nativeBudget(r).value ?? val))}
                                aria-label="Editar orçamento"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                  {canActions && (
                    <td className="px-2 py-2 text-center">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                            aria-label="Ações"
                            disabled={archiveMut.isPending || dupMut.isPending}
                          >
                            {(archiveMut.isPending || dupMut.isPending) ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => void copyId(r.id)}>
                            <ClipboardCopy className="mr-2 h-4 w-4" /> Copiar ID
                          </DropdownMenuItem>
                          {level === "campaign" && (
                            <DropdownMenuItem onClick={() => dupMut.mutate(r.id)}>
                              <Copy className="mr-2 h-4 w-4" /> Duplicar
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => setConfirmDelete({ id: r.id, name: r.name })}
                          >
                            <Trash2 className="mr-2 h-4 w-4" /> Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="sticky bottom-0 z-20 bg-card/95 backdrop-blur">
              <tr className="border-t border-border">
                <td colSpan={2} className="z-30 bg-card px-3 py-2.5 font-medium border-r border-border md:sticky md:left-0">Total</td>
                {cols.map((c) => {
                  const val = totalsMetrics[c.key];
                  return (
                    <td data-sensitive key={c.key} className={cn("whitespace-nowrap px-3 py-2.5 text-right font-medium", cellClass(c, val))}>
                       {formatMetric(c, val)}
                    </td>
                  );
                 })}
                 {canActions && <td className="w-12" />}
               </tr>
             </tfoot>
          )}
        </table>
      </div>

      <AlertDialog open={!!confirmDelete} onOpenChange={(v) => { if (!v) setConfirmDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {level === "campaign" ? "campanha" : level === "adset" ? "conjunto" : "anúncio"}?</AlertDialogTitle>
            <AlertDialogDescription>
              "{confirmDelete?.name}" será arquivado na Meta. Isso não apaga o histórico, mas a campanha para de veicular e some das listas ativas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => confirmDelete && archiveMut.mutate(confirmDelete.id)}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ResizeHandle({ onMouseDown }: { onMouseDown: (e: React.MouseEvent) => void }) {
  return (
    <span
      onMouseDown={onMouseDown}
      onClick={(e) => e.stopPropagation()}
      role="separator"
      aria-orientation="vertical"
      title="Arraste para redimensionar"
      className="group/resize absolute -right-1.5 top-0 z-40 hidden h-full w-3 cursor-col-resize select-none md:block"
      style={{ touchAction: "none" }}
    >
      <span className="absolute bottom-0 left-1/2 top-0 w-px -translate-x-1/2 bg-border transition-colors group-hover/resize:bg-primary group-active/resize:bg-primary" />
    </span>
  );
}
